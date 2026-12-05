import env from '../config/env.js';
import IntegrationSetting from '../models/IntegrationSetting.js';
import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import { normalizePhone } from '../utils/phone.js';
import { graphFetchWithRetry } from './whatsappService.js';
import { getNextAutoAssignee } from './leadAssignmentService.js';

export async function getMetaConfig() {
  return IntegrationSetting.findOne({ provider: 'meta' });
}

export async function discoverMetaAssets(accessToken) {
  const base = `https://graph.facebook.com/${env.metaGraphVersion}`;
  const headers = { Authorization: `Bearer ${accessToken}` };

  const [businessesRes, pagesRes, adAccountsRes] = await Promise.all([
    graphFetchWithRetry(`${base}/me/businesses?fields=id,name`, { headers }).catch(() => ({ data: [] })),
    graphFetchWithRetry(`${base}/me/accounts?fields=id,name`, { headers }).catch(() => ({ data: [] })),
    graphFetchWithRetry(`${base}/me/adaccounts?fields=id,name,account_status`, { headers }).catch(() => ({ data: [] })),
  ]);

  return {
    businesses: businessesRes.data || [],
    pages: pagesRes.data || [],
    adAccounts: adAccountsRes.data || [],
  };
}

export async function syncMetaCampaigns() {
  const cfg = await getMetaConfig();
  if (!cfg?.metaAccessToken || !cfg?.adAccountId) {
    throw new Error('Meta Access Token and Ad Account ID must be configured first.');
  }

  const base = `https://graph.facebook.com/${env.metaGraphVersion}`;
  const headers = { Authorization: `Bearer ${cfg.metaAccessToken}` };
  const actId = cfg.adAccountId.startsWith('act_') ? cfg.adAccountId : `act_${cfg.adAccountId}`;

  const [campaignsRes, adSetsRes, adsRes, insightsRes] = await Promise.all([
    graphFetchWithRetry(`${base}/${actId}/campaigns?fields=id,name,status,objective&limit=100`, { headers }),
    graphFetchWithRetry(`${base}/${actId}/adsets?fields=id,name,status,campaign_id&limit=200`, { headers }).catch(() => ({ data: [] })),
    graphFetchWithRetry(`${base}/${actId}/ads?fields=id,name,status,adset_id,campaign_id&limit=200`, { headers }).catch(() => ({ data: [] })),
    graphFetchWithRetry(
      `${base}/${actId}/insights?level=campaign&date_preset=maximum&fields=campaign_id,spend,impressions,reach,clicks,actions&limit=100`,
      { headers }
    ).catch(() => ({ data: [] })),
  ]);

  const insightsMap = new Map();
  for (const row of insightsRes.data || []) {
    const leadAction = (row.actions || []).find((a) =>
      ['lead', 'onsite_conversion.lead_grouped'].includes(a.action_type)
    );
    const leadsCount = Number(leadAction?.value || 0);
    const spend = Number(row.spend || 0);
    insightsMap.set(row.campaign_id, {
      spend,
      impressions: Number(row.impressions || 0),
      reach: Number(row.reach || 0),
      clicks: Number(row.clicks || 0),
      leads: leadsCount,
      cpl: leadsCount > 0 ? Number((spend / leadsCount).toFixed(2)) : 0,
    });
  }

  const synced = [];
  for (const c of campaignsRes.data || []) {
    const adSets = (adSetsRes.data || [])
      .filter((s) => s.campaign_id === c.id)
      .map((s) => ({ metaAdSetId: s.id, name: s.name, status: s.status }));

    const ads = (adsRes.data || [])
      .filter((a) => a.campaign_id === c.id)
      .map((a) => ({
        metaAdId: a.id,
        metaAdSetId: a.adset_id,
        name: a.name,
        status: a.status,
      }));

    const doc = await Campaign.findOneAndUpdate(
      { metaCampaignId: c.id },
      {
        metaCampaignId: c.id,
        adAccountId: actId,
        name: c.name,
        status: c.status,
        objective: c.objective || '',
        insights: insightsMap.get(c.id) || {
          spend: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          leads: 0,
          cpl: 0,
        },
        adSets,
        ads,
        lastSyncedAt: new Date(),
      },
      { upsert: true, new: true }
    );
    synced.push(doc);
  }

  return synced;
}

export async function processLeadgenWebhookValue(value) {
  const leadgenId = value.leadgen_id;
  if (!leadgenId) return;

  const existingByMetaId = await Lead.findOne({ metaLeadId: leadgenId }).select('_id');
  if (existingByMetaId) return;

  const cfg = await getMetaConfig();
  if (!cfg?.metaAccessToken) return;

  const url = `https://graph.facebook.com/${env.metaGraphVersion}/${leadgenId}?fields=field_data,created_time,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id`;
  const data = await graphFetchWithRetry(url, {
    headers: { Authorization: `Bearer ${cfg.metaAccessToken}` },
  });

  const fieldMap = {};
  for (const f of data.field_data || []) {
    fieldMap[f.name] = Array.isArray(f.values) ? f.values[0] : '';
  }

  const name = fieldMap.full_name || fieldMap.name || 'Meta Instant Lead';
  const rawPhone = fieldMap.phone_number || fieldMap.phone || '';
  const normPhone = normalizePhone(rawPhone);
  if (!normPhone) return;

  const existingPhone = await Lead.findOne({ normalizedPhone: normPhone });
  if (existingPhone) {
    existingPhone.history.push({
      action: 'Meta Instant Form Resubmission',
      details: `Campaign: ${data.campaign_name || value.campaign_id || 'Meta'}`,
    });
    await existingPhone.save();
    return;
  }

  const autoAssignee = await getNextAutoAssignee();

  await Lead.create({
    name,
    phone: rawPhone,
    normalizedPhone: normPhone,
    email: fieldMap.email || '',
    city: fieldMap.city || '',
    leadSource: 'Meta Ads',
    assignedTo: autoAssignee,
    metaLeadId: leadgenId,
    metaCampaignId: data.campaign_id || '',
    campaignName: data.campaign_name || '',
    metaAdSetId: data.adset_id || '',
    adSetName: data.adset_name || '',
    metaAdId: data.ad_id || '',
    adName: data.ad_name || '',
    metaFormId: data.form_id || value.form_id || '',
    history: [
      {
        action: 'Lead Synced from Meta Ads',
        details: `Campaign: ${data.campaign_name || 'N/A'}`,
      },
    ],
  });
}


async function getPageLeadgenContext() {
  const cfg = await getMetaConfig();
  if (!cfg?.metaAccessToken || !cfg?.facebookPageId) {
    throw new Error('Meta Access Token and Facebook Page must be connected first.');
  }

  const base = `https://graph.facebook.com/${env.metaGraphVersion}`;
  const accountsRes = await graphFetchWithRetry(
    `${base}/me/accounts?fields=id,name,access_token`,
    { headers: { Authorization: `Bearer ${cfg.metaAccessToken}` } }
  );
  const pageObj = (accountsRes.data || []).find((p) => p.id === cfg.facebookPageId);
  const pageToken = pageObj?.access_token || cfg.metaAccessToken;
  return { base, pageId: cfg.facebookPageId, headers: { Authorization: `Bearer ${pageToken}` } };
}

export async function listMetaLeadForms() {
  const { base, pageId, headers } = await getPageLeadgenContext();
  const formsRes = await graphFetchWithRetry(
    `${base}/${pageId}/leadgen_forms?fields=id,name,status,leads_count&limit=100`,
    { headers }
  );
  return formsRes.data || [];
}

export async function syncMetaLeads(formIds = null) {
  const { base, pageId, headers } = await getPageLeadgenContext();

  const formsRes = await graphFetchWithRetry(
    `${base}/${pageId}/leadgen_forms?fields=id,name,status&limit=100`,
    { headers }
  );

  let forms = formsRes.data || [];
  if (Array.isArray(formIds) && formIds.length > 0) {
    const allowed = new Set(formIds);
    forms = forms.filter((f) => allowed.has(f.id));
  }
  let imported = 0;
  let skippedDuplicates = 0;
  let totalFetched = 0;

  for (const form of forms) {
    let nextUrl = `${base}/${form.id}/leads?fields=id,created_time,field_data,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id&limit=100`;
    while (nextUrl) {
      const leadsRes = await graphFetchWithRetry(nextUrl, { headers });
      nextUrl = leadsRes.paging?.next || null;

      for (const item of leadsRes.data || []) {
      totalFetched += 1;
      const existingByMeta = await Lead.findOne({ metaLeadId: item.id }).select('_id');
      if (existingByMeta) {
        skippedDuplicates += 1;
        continue;
      }

      const fieldMap = {};
      for (const f of item.field_data || []) {
        fieldMap[f.name] = Array.isArray(f.values) ? f.values[0] : '';
      }

      const name =
        fieldMap.full_name ||
        fieldMap.name ||
        [fieldMap.first_name, fieldMap.last_name].filter(Boolean).join(' ') ||
        'Meta Instant Lead';
      const rawPhone = fieldMap.phone_number || fieldMap.phone || fieldMap.mobile || '';
      const normPhone = normalizePhone(rawPhone);

      if (!normPhone) {
        skippedDuplicates += 1;
        continue;
      }

      const existingPhone = await Lead.findOne({ normalizedPhone: normPhone }).select('_id');
      if (existingPhone) {
        skippedDuplicates += 1;
        continue;
      }

      const autoAssignee = await getNextAutoAssignee();

      await Lead.create({
        name,
        phone: rawPhone,
        normalizedPhone: normPhone,
        email: fieldMap.email || '',
        city: fieldMap.city || '',
        leadSource: 'Meta Ads',
        assignedTo: autoAssignee,
        metaLeadId: item.id,
        metaCampaignId: item.campaign_id || '',
        campaignName: item.campaign_name || form.name || '',
        metaAdSetId: item.adset_id || '',
        adSetName: item.adset_name || '',
        metaAdId: item.ad_id || '',
        adName: item.ad_name || '',
        metaFormId: item.form_id || form.id,
        createdAt: item.created_time ? new Date(item.created_time) : new Date(),
        history: [
          {
            action: 'Lead Synced from Meta Ads',
            details: `Form: ${form.name || form.id}`,
          },
        ],
      });
      imported += 1;
      }
    }
  }

  return { formsCount: forms.length, totalFetched, imported, skippedDuplicates };
}

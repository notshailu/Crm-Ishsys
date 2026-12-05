import Campaign from '../models/Campaign.js';
import IntegrationSetting from '../models/IntegrationSetting.js';
import { discoverMetaAssets, listMetaLeadForms, syncMetaCampaigns, syncMetaLeads } from '../services/metaAdsService.js';
import { recordAudit } from '../services/auditService.js';

export async function getMetaStatus(req, res, next) {
  try {
    const meta = await IntegrationSetting.findOne({ provider: 'meta' });
    res.json({
      connected: Boolean(meta?.metaAccessToken),
      metaBusinessId: meta?.metaBusinessId || '',
      metaBusinessName: meta?.metaBusinessName || '',
      facebookPageId: meta?.facebookPageId || '',
      facebookPageName: meta?.facebookPageName || '',
      adAccountId: meta?.adAccountId || '',
      adAccountName: meta?.adAccountName || '',
      tokenExpiresAt: meta?.tokenExpiresAt || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function connectMetaAccount(req, res, next) {
  try {
    const {
      metaAccessToken,
      metaBusinessId,
      metaBusinessName,
      facebookPageId,
      facebookPageName,
      adAccountId,
      adAccountName,
      tokenExpiresAt,
    } = req.body;

    const existing = await IntegrationSetting.findOne({ provider: 'meta' });
    const tokenToUse = metaAccessToken || existing?.metaAccessToken || '';

    let assets = null;
    if (metaAccessToken && req.body.discoverOnly) {
      assets = await discoverMetaAssets(metaAccessToken);
      return res.json({ assets });
    }

    const updated = await IntegrationSetting.findOneAndUpdate(
      { provider: 'meta' },
      {
        provider: 'meta',
        metaAccessToken: tokenToUse,
        metaBusinessId: metaBusinessId ?? existing?.metaBusinessId ?? '',
        metaBusinessName: metaBusinessName ?? existing?.metaBusinessName ?? '',
        facebookPageId: facebookPageId ?? existing?.facebookPageId ?? '',
        facebookPageName: facebookPageName ?? existing?.facebookPageName ?? '',
        adAccountId: adAccountId ?? existing?.adAccountId ?? '',
        adAccountName: adAccountName ?? existing?.adAccountName ?? '',
        tokenExpiresAt: tokenExpiresAt || existing?.tokenExpiresAt || null,
        updatedBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    await recordAudit({
      actor: req.user._id,
      action: 'META_CONNECT',
      entityType: 'IntegrationSetting',
      entityId: updated._id,
      description: 'Updated Meta Business / Page / Ad Account connection',
      ipAddress: req.ip,
    });

    res.json({
      connected: Boolean(updated.metaAccessToken),
      adAccountId: updated.adAccountId,
      facebookPageId: updated.facebookPageId,
      metaBusinessId: updated.metaBusinessId,
    });
  } catch (err) {
    next(err);
  }
}

export async function syncCampaigns(req, res, next) {
  try {
    const campaigns = await syncMetaCampaigns();
    await recordAudit({
      actor: req.user._id,
      action: 'META_SYNC_CAMPAIGNS',
      entityType: 'Campaign',
      description: `Synced ${campaigns.length} Meta campaigns`,
      ipAddress: req.ip,
    });
    res.json({ campaigns, count: campaigns.length });
  } catch (err) {
    next(err);
  }
}

export async function listCampaigns(req, res, next) {
  try {
    const campaigns = await Campaign.find().sort({ 'insights.spend': -1, updatedAt: -1 });
    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
}


export async function getLeadForms(req, res, next) {
  try {
    const forms = await listMetaLeadForms();
    res.json({ forms });
  } catch (err) {
    next(err);
  }
}

export async function syncLeads(req, res, next) {
  try {
    const formIds = Array.isArray(req.body?.formIds) ? req.body.formIds : null;
    const result = await syncMetaLeads(formIds);
    await recordAudit({
      actor: req.user._id,
      action: 'META_SYNC_LEADS',
      entityType: 'Lead',
      description: `Synced Meta leads: ${result.imported} imported, ${result.skippedDuplicates} skipped`,
      ipAddress: req.ip,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

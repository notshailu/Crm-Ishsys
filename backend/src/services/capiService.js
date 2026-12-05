import crypto from 'crypto';
import env from '../config/env.js';
import IntegrationSetting from '../models/IntegrationSetting.js';
import Lead from '../models/Lead.js';
import { graphFetchWithRetry } from './whatsappService.js';
import { recordAudit } from './auditService.js';

function sha256(val) {
  if (!val) return undefined;
  return crypto.createHash('sha256').update(String(val).trim().toLowerCase()).digest('hex');
}

const EVENT_KEY_MAP = {
  QualifiedLead: 'qualified',
  DemoCompleted: 'demoCompleted',
  Purchase: 'purchase',
};

export async function getCapiConfig() {
  const saved = await IntegrationSetting.findOne({ provider: 'capi' });
  return {
    pixelId: saved?.pixelId || env.metaPixelId,
    accessToken: saved?.capiAccessToken || env.metaCapiAccessToken,
    enabled: saved ? Boolean(saved.capiEnabled) : Boolean(env.metaPixelId && env.metaCapiAccessToken),
  };
}

export async function sendConversionEvent({ lead, eventName, value = 0, currency = 'INR' }) {
  try {
    if (!lead || !lead.consentGiven) return { skipped: true, reason: 'No consent' };

    const key = EVENT_KEY_MAP[eventName];
    if (!key) return { skipped: true, reason: 'Unsupported event' };
    if (lead.capiEventsSent?.[key]) return { skipped: true, reason: 'Already sent (deduplicated)' };

    if (eventName === 'Purchase' && (!value || Number(value) <= 0)) {
      return { skipped: true, reason: 'Unverified or zero purchase value' };
    }

    const cfg = await getCapiConfig();
    if (!cfg.enabled || !cfg.pixelId || !cfg.accessToken) {
      return { skipped: true, reason: 'CAPI not configured or disabled' };
    }

    const userData = {};
    if (lead.email) userData.em = [sha256(lead.email)];
    if (lead.normalizedPhone) userData.ph = [sha256(lead.normalizedPhone)];
    if (lead.name) userData.fn = [sha256(lead.name.split(' ')[0])];
    if (lead.city) userData.ct = [sha256(lead.city)];

    const payload = {
      data: [
        {
          event_name: eventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: `${eventName}_${lead._id}`,
          action_source: 'system_generated',
          user_data: userData,
          ...(eventName === 'Purchase'
            ? { custom_data: { currency, value: Number(value) } }
            : {}),
        },
      ],
    };

    const url = `https://graph.facebook.com/${env.metaGraphVersion}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.accessToken)}`;
    const response = await graphFetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await Lead.updateOne(
      { _id: lead._id },
      { $set: { [`capiEventsSent.${key}`]: new Date() } }
    );

    await recordAudit({
      action: 'META_CAPI_EVENT',
      entityType: 'Lead',
      entityId: lead._id,
      description: `Sent CAPI event ${eventName} for ${lead.name}`,
      metadata: { eventId: `${eventName}_${lead._id}`, value },
    });

    return { sent: true, response };
  } catch (err) {
    console.error(`Meta CAPI error (${eventName}):`, err.message);
    return { sent: false, error: err.message };
  }
}

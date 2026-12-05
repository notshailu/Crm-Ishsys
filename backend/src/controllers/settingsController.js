import IntegrationSetting from '../models/IntegrationSetting.js';
import ActivityLog from '../models/ActivityLog.js';
import { recordAudit } from '../services/auditService.js';

export async function getIntegrationSettings(req, res, next) {
  try {
    const [wa, capi, meta] = await Promise.all([
      IntegrationSetting.findOne({ provider: 'whatsapp' }),
      IntegrationSetting.findOne({ provider: 'capi' }),
      IntegrationSetting.findOne({ provider: 'meta' }),
    ]);

    res.json({
      whatsapp: {
        whatsappBusinessAccountId: wa?.whatsappBusinessAccountId || '',
        whatsappPhoneNumberId: wa?.whatsappPhoneNumberId || '',
        webhookVerifyToken: wa?.webhookVerifyToken || '',
        hasAccessToken: Boolean(wa?.whatsappAccessToken),
      },
      capi: {
        pixelId: capi?.pixelId || '',
        capiEnabled: Boolean(capi?.capiEnabled),
        hasAccessToken: Boolean(capi?.capiAccessToken),
      },
      meta: {
        connected: Boolean(meta?.metaAccessToken),
        adAccountId: meta?.adAccountId || '',
        facebookPageId: meta?.facebookPageId || '',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWhatsAppSettings(req, res, next) {
  try {
    const {
      whatsappBusinessAccountId,
      whatsappPhoneNumberId,
      whatsappAccessToken,
      webhookVerifyToken,
    } = req.body;

    const existing = await IntegrationSetting.findOne({ provider: 'whatsapp' });
    const updated = await IntegrationSetting.findOneAndUpdate(
      { provider: 'whatsapp' },
      {
        provider: 'whatsapp',
        whatsappBusinessAccountId: whatsappBusinessAccountId ?? existing?.whatsappBusinessAccountId ?? '',
        whatsappPhoneNumberId: whatsappPhoneNumberId ?? existing?.whatsappPhoneNumberId ?? '',
        webhookVerifyToken: webhookVerifyToken ?? existing?.webhookVerifyToken ?? '',
        whatsappAccessToken: whatsappAccessToken || existing?.whatsappAccessToken || '',
        updatedBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    await recordAudit({
      actor: req.user._id,
      action: 'SETTINGS_WHATSAPP_UPDATE',
      entityType: 'IntegrationSetting',
      entityId: updated._id,
      description: 'Updated WhatsApp Cloud API settings',
      ipAddress: req.ip,
    });

    res.json({ message: 'WhatsApp settings saved' });
  } catch (err) {
    next(err);
  }
}

export async function updateCapiSettings(req, res, next) {
  try {
    const { pixelId, capiAccessToken, capiEnabled } = req.body;
    const existing = await IntegrationSetting.findOne({ provider: 'capi' });

    const updated = await IntegrationSetting.findOneAndUpdate(
      { provider: 'capi' },
      {
        provider: 'capi',
        pixelId: pixelId ?? existing?.pixelId ?? '',
        capiEnabled: capiEnabled !== undefined ? Boolean(capiEnabled) : Boolean(existing?.capiEnabled),
        capiAccessToken: capiAccessToken || existing?.capiAccessToken || '',
        updatedBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    await recordAudit({
      actor: req.user._id,
      action: 'SETTINGS_CAPI_UPDATE',
      entityType: 'IntegrationSetting',
      entityId: updated._id,
      description: 'Updated Meta Conversions API settings',
      ipAddress: req.ip,
    });

    res.json({ message: 'Conversions API settings saved' });
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const logs = await ActivityLog.find()
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
}

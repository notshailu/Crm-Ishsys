import crypto from 'crypto';
import env from '../config/env.js';
import IntegrationSetting from '../models/IntegrationSetting.js';
import Lead from '../models/Lead.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { normalizePhone } from '../utils/phone.js';
import { getNextAutoAssignee } from './leadAssignmentService.js';

export async function getWhatsAppConfig() {
  const saved = await IntegrationSetting.findOne({ provider: 'whatsapp' });
  return {
    accessToken: saved?.whatsappAccessToken || env.whatsappAccessToken,
    phoneNumberId: saved?.whatsappPhoneNumberId || env.whatsappPhoneNumberId,
    wabaId: saved?.whatsappBusinessAccountId || env.whatsappBusinessAccountId,
    verifyToken: saved?.webhookVerifyToken || env.metaVerifyToken,
  };
}

export async function graphFetchWithRetry(url, options = {}, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, options);
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;

      if (res.status >= 500 || res.status === 429) {
        lastErr = new Error(data?.error?.message || `Meta API HTTP ${res.status}`);
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      throw new Error(data?.error?.message || `Meta API error (${res.status})`);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export function verifyMetaSignature(req) {
  const secret = env.metaAppSecret;
  if (!secret) return true; // Skip if app secret not configured yet
  const signature = req.headers['x-hub-signature-256'];
  if (!signature || !req.rawBody) return false;
  const expected = `sha256=${crypto
    .createHmac('sha256', secret)
    .update(req.rawBody)
    .digest('hex')}`;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export async function sendWhatsAppMessage({ to, type = 'text', text, templateName, languageCode = 'en_US' }) {
  const cfg = await getWhatsAppConfig();
  if (!cfg.accessToken || !cfg.phoneNumberId) {
    throw new Error('WhatsApp Cloud API credentials are not configured.');
  }

  const payload =
    type === 'template'
      ? {
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: templateName,
            language: { code: languageCode },
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: { body: text },
        };

  const url = `https://graph.facebook.com/${env.metaGraphVersion}/${cfg.phoneNumberId}/messages`;
  return graphFetchWithRetry(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchWhatsAppTemplates() {
  const cfg = await getWhatsAppConfig();
  if (!cfg.accessToken || !cfg.wabaId) {
    return [];
  }
  const url = `https://graph.facebook.com/${env.metaGraphVersion}/${cfg.wabaId}/message_templates?limit=50`;
  const data = await graphFetchWithRetry(url, {
    headers: { Authorization: `Bearer ${cfg.accessToken}` },
  });
  return (data.data || []).filter((t) => t.status === 'APPROVED');
}

export async function processWhatsAppWebhookValue(value) {
  const contacts = value.contacts || [];
  const contactName = contacts[0]?.profile?.name || '';

  // 1. Process incoming messages
  for (const msg of value.messages || []) {
    if (msg.id) {
      const duplicate = await Message.findOne({ waMessageId: msg.id }).select('_id');
      if (duplicate) continue;
    }

    const rawPhone = msg.from;
    const normPhone = normalizePhone(rawPhone);
    if (!normPhone) continue;

    let lead = await Lead.findOne({ normalizedPhone: normPhone });
    const referral = msg.referral || null;

    if (!lead) {
      const autoAssignee = await getNextAutoAssignee();
      lead = await Lead.create({
        name: contactName || `WhatsApp ${rawPhone}`,
        phone: rawPhone,
        normalizedPhone: normPhone,
        leadSource: referral ? 'Meta Ads' : 'WhatsApp',
        assignedTo: autoAssignee,
        referralData: referral,
        notesSummary: referral?.headline ? `CTWA Ad: ${referral.headline}` : '',
        history: [
          {
            action: 'Lead Created via WhatsApp',
            details: referral ? 'Click-to-WhatsApp Ad Referral' : 'Inbound WhatsApp message',
          },
        ],
      });
    } else if (referral && !lead.referralData) {
      lead.referralData = referral;
      await lead.save();
    }

    let conversation = await Conversation.findOne({ normalizedPhone: normPhone });
    const bodyText =
      msg.text?.body ||
      msg.button?.text ||
      msg.interactive?.button_reply?.title ||
      `[${msg.type || 'message'}]`;

    if (!conversation) {
      conversation = await Conversation.create({
        lead: lead._id,
        customerName: lead.name,
        phone: rawPhone,
        normalizedPhone: normPhone,
        assignedTo: lead.assignedTo || null,
        lastMessageAt: new Date(),
        lastMessagePreview: bodyText.slice(0, 120),
        unreadCount: 1,
        referral,
      });
    } else {
      conversation.lead = lead._id;
      conversation.customerName = lead.name;
      conversation.lastMessageAt = new Date();
      conversation.lastMessagePreview = bodyText.slice(0, 120);
      conversation.unreadCount += 1;
      if (referral) conversation.referral = referral;
      await conversation.save();
    }

    await Message.create({
      conversation: conversation._id,
      waMessageId: msg.id || undefined,
      direction: 'inbound',
      type: ['text', 'template', 'image', 'document', 'interactive'].includes(msg.type)
        ? msg.type
        : 'other',
      body: bodyText,
      status: 'received',
      timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date(),
    });
  }

  // 2. Process delivery/read statuses
  for (const st of value.statuses || []) {
    if (!st.id || !st.status) continue;
    if (['sent', 'delivered', 'read', 'failed'].includes(st.status)) {
      await Message.updateOne({ waMessageId: st.id }, { $set: { status: st.status } });
    }
  }
}

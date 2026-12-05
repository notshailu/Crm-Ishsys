import { Router } from 'express';
import {
  getWhatsAppConfig,
  processWhatsAppWebhookValue,
  verifyMetaSignature,
} from '../services/whatsappService.js';

const router = Router();

// Meta & WhatsApp Webhook Verification
router.get('/meta', async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const cfg = await getWhatsAppConfig();
  if (mode === 'subscribe' && cfg.verifyToken && token === cfg.verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// Unified Meta Webhook Receiver (WhatsApp + Leadgen)
router.post('/meta', async (req, res) => {
  if (!verifyMetaSignature(req)) {
    return res.sendStatus(403);
  }

  // Acknowledge immediately per Meta webhook best practices
  res.sendStatus(200);

  try {
    const body = req.body;
    if (!body?.entry) return;

    for (const entry of body.entry) {
      for (const change of entry.changes || []) {
        if (change.field === 'messages' && change.value) {
          await processWhatsAppWebhookValue(change.value);
        }
        // Leadgen Instant Forms will be processed here in Phase 6
        if (change.field === 'leadgen' && change.value) {
          const { processLeadgenWebhookValue } = await import('../services/metaAdsService.js');
          await processLeadgenWebhookValue(change.value);
        }
      }
    }
  } catch (err) {
    console.error('Meta webhook processing error:', err.message);
  }
});

export default router;

import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import {
  fetchWhatsAppTemplates,
  sendWhatsAppMessage,
} from '../services/whatsappService.js';
import { recordAudit } from '../services/auditService.js';
import { isSuperAdmin } from '../middleware/auth.js';

export async function listConversations(req, res, next) {
  try {
    const scope = isSuperAdmin(req.user) ? {} : { assignedTo: req.user._id };
    const conversations = await Conversation.find(scope)
      .populate('lead', 'name phone status campaignName')
      .populate('assignedTo', 'name email')
      .sort({ lastMessageAt: -1 });
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function getConversationMessages(req, res, next) {
  try {
    const conv = await Conversation.findById(req.params.id)
      .populate('lead', 'name phone email status campaignName')
      .populate('assignedTo', 'name email');
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    if (
      !isSuperAdmin(req.user) &&
      String(conv.assignedTo?._id || '') !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    conv.unreadCount = 0;
    await conv.save();

    const messages = await Message.find({ conversation: conv._id })
      .populate('sentBy', 'name')
      .sort({ timestamp: 1 });

    res.json({ conversation: conv, messages });
  } catch (err) {
    next(err);
  }
}

export async function sendConversationMessage(req, res, next) {
  try {
    const { type = 'text', text, templateName, languageCode } = req.body;
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    if (
      !isSuperAdmin(req.user) &&
      String(conv.assignedTo || '') !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const apiRes = await sendWhatsAppMessage({
      to: conv.normalizedPhone,
      type,
      text,
      templateName,
      languageCode,
    });

    const waMessageId = apiRes?.messages?.[0]?.id;
    const preview = type === 'template' ? `[Template: ${templateName}]` : text;

    const msg = await Message.create({
      conversation: conv._id,
      waMessageId,
      direction: 'outbound',
      type,
      body: preview,
      templateName: templateName || '',
      status: 'sent',
      sentBy: req.user._id,
      timestamp: new Date(),
    });

    conv.lastMessageAt = new Date();
    conv.lastMessagePreview = preview.slice(0, 120);
    await conv.save();

    await recordAudit({
      actor: req.user._id,
      action: 'WHATSAPP_SEND',
      entityType: 'Conversation',
      entityId: conv._id,
      description: `Sent ${type} message to ${conv.phone}`,
      ipAddress: req.ip,
    });

    const populated = await Message.findById(msg._id).populate('sentBy', 'name');
    res.status(201).json({ message: populated });
  } catch (err) {
    next(err);
  }
}

export async function assignConversation(req, res, next) {
  try {
    const { assignedTo } = req.body;
    const conv = await Conversation.findByIdAndUpdate(
      req.params.id,
      { assignedTo: assignedTo || null },
      { new: true }
    )
      .populate('lead', 'name phone status')
      .populate('assignedTo', 'name email');

    if (!conv) return res.status(404).json({ message: 'Conversation not found' });
    res.json({ conversation: conv });
  } catch (err) {
    next(err);
  }
}

export async function listTemplates(req, res, next) {
  try {
    const templates = await fetchWhatsAppTemplates();
    res.json({ templates });
  } catch (err) {
    next(err);
  }
}

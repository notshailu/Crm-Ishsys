import Client from '../models/Client.js';
import Deal from '../models/Deal.js';
import Payment from '../models/Payment.js';
import Invoice from '../models/Invoice.js';
import { isSuperAdmin } from '../middleware/auth.js';
import { normalizePhone } from '../utils/phone.js';
import { recordAudit } from '../services/auditService.js';

export async function listClients(req, res, next) {
  try {
    const { search, page = 1, limit = 25 } = req.query;
    const canViewAll = isSuperAdmin(req.user) || req.user.role === 'finance_manager';
    const filter = canViewAll ? {} : { accountManager: req.user._id };

    if (search) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [
        { name: rx },
        { companyName: rx },
        { phone: rx },
        { email: rx },
        { city: rx },
      ];
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));

    const [clients, total] = await Promise.all([
      Client.find(filter)
        .populate('accountManager', 'name email')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      Client.countDocuments(filter),
    ]);

    res.json({
      clients,
      pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getClient(req, res, next) {
  try {
    const client = await Client.findById(req.params.id).populate('accountManager', 'name email');
    if (!client) return res.status(404).json({ message: 'Client not found' });

    const canViewAll = isSuperAdmin(req.user) || req.user.role === 'finance_manager';
    if (!canViewAll && String(client.accountManager?._id || '') !== String(req.user._id)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const [deals, payments, invoices] = await Promise.all([
      client.lead ? Deal.find({ lead: client.lead }).populate('executive', 'name').sort({ closedAt: -1 }) : [],
      client.lead ? Payment.find({ lead: client.lead }).populate('recordedBy', 'name').sort({ paidAt: -1 }) : [],
      Invoice.find({ client: client._id }).sort({ issueDate: -1 }),
    ]);

    res.json({ client, deals, payments, invoices });
  } catch (err) {
    next(err);
  }
}

export async function createClient(req, res, next) {
  try {
    const { name, companyName, phone, email, city, gstNumber, address, accountManager } = req.body;
    const norm = normalizePhone(phone);
    if (!norm) return res.status(400).json({ message: 'Valid phone number is required' });

    const existing = await Client.findOne({ normalizedPhone: norm });
    if (existing) {
      return res.status(409).json({ message: `Client already exists for ${phone} (${existing.name})` });
    }

    const client = await Client.create({
      name,
      companyName: companyName || '',
      phone,
      normalizedPhone: norm,
      email: email || '',
      city: city || '',
      gstNumber: gstNumber || '',
      address: address || '',
      accountManager: isSuperAdmin(req.user) ? accountManager || req.user._id : req.user._id,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'CLIENT_CREATE',
      entityType: 'Client',
      entityId: client._id,
      description: `Created client ${client.name}`,
      ipAddress: req.ip,
    });

    res.status(201).json({ client });
  } catch (err) {
    next(err);
  }
}

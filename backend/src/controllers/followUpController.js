import FollowUp from '../models/FollowUp.js';
import Lead from '../models/Lead.js';
import { recordAudit } from '../services/auditService.js';
import { isSuperAdmin } from '../middleware/auth.js';

export async function listFollowUps(req, res, next) {
  try {
    const scope = isSuperAdmin(req.user) ? {} : { executive: req.user._id };
    const { bucket = 'all', status } = req.query;

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    if (bucket === 'overdue') {
      scope.status = 'Pending';
      scope.dueAt = { $lt: now };
    } else if (bucket === 'today') {
      scope.status = 'Pending';
      scope.dueAt = { $gte: startOfToday, $lte: endOfToday };
    } else if (bucket === 'upcoming') {
      scope.status = 'Pending';
      scope.dueAt = { $gt: endOfToday };
    } else if (status && status !== 'all') {
      scope.status = status;
    }

    const followUps = await FollowUp.find(scope)
      .populate('lead', 'name phone status city')
      .populate('executive', 'name email')
      .sort({ dueAt: 1 });

    res.json({ followUps });
  } catch (err) {
    next(err);
  }
}

export async function createFollowUp(req, res, next) {
  try {
    const { leadId, dueAt, note, executiveId } = req.body;
    const lead = await Lead.findById(leadId);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });

    const execId = isSuperAdmin(req.user) ? executiveId || lead.assignedTo || req.user._id : req.user._id;

    const followUp = await FollowUp.create({
      lead: lead._id,
      executive: execId,
      dueAt: new Date(dueAt),
      note,
    });

    lead.nextFollowUp = new Date(dueAt);
    lead.history.push({
      action: 'Follow-up Scheduled',
      details: `${new Date(dueAt).toLocaleString()} — ${note}`,
      actor: req.user._id,
    });
    await lead.save();

    await recordAudit({
      actor: req.user._id,
      action: 'FOLLOWUP_CREATE',
      entityType: 'FollowUp',
      entityId: followUp._id,
      description: `Scheduled follow-up for ${lead.name}`,
      ipAddress: req.ip,
    });

    const populated = await FollowUp.findById(followUp._id)
      .populate('lead', 'name phone status city')
      .populate('executive', 'name email');

    res.status(201).json({ followUp: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateFollowUp(req, res, next) {
  try {
    const followUp = await FollowUp.findById(req.params.id);
    if (!followUp) return res.status(404).json({ message: 'Follow-up not found' });

    if (
      !isSuperAdmin(req.user) &&
      String(followUp.executive) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const { status, dueAt, note } = req.body;
    if (status) {
      followUp.status = status;
      followUp.completedAt = status === 'Completed' ? new Date() : null;
    }
    if (dueAt) followUp.dueAt = new Date(dueAt);
    if (note !== undefined) followUp.note = note;

    await followUp.save();

    const populated = await FollowUp.findById(followUp._id)
      .populate('lead', 'name phone status city')
      .populate('executive', 'name email');

    res.json({ followUp: populated });
  } catch (err) {
    next(err);
  }
}

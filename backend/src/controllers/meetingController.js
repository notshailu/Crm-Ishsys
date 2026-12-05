import Meeting, { MEETING_STATUSES } from '../models/Meeting.js';
import Lead from '../models/Lead.js';
import { recordAudit } from '../services/auditService.js';
import { isSuperAdmin } from '../middleware/auth.js';

export async function listMeetings(req, res, next) {
  try {
    const scope = isSuperAdmin(req.user) ? {} : { executive: req.user._id };
    const { status } = req.query;
    if (status && status !== 'all') scope.status = status;

    const meetings = await Meeting.find(scope)
      .populate('lead', 'name phone email status')
      .populate('executive', 'name email')
      .sort({ scheduledAt: 1 });

    res.json({ meetings });
  } catch (err) {
    next(err);
  }
}

export async function createMeeting(req, res, next) {
  try {
    const { leadId, title, scheduledAt, meetingLink, notes, executiveId } = req.body;
    const lead = await Lead.findById(leadId);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });

    const execId = isSuperAdmin(req.user) ? executiveId || lead.assignedTo || req.user._id : req.user._id;

    const meeting = await Meeting.create({
      lead: lead._id,
      executive: execId,
      title,
      scheduledAt: new Date(scheduledAt),
      meetingLink: meetingLink || '',
      notes: notes || '',
    });

    if (['New Lead', 'Contacted', 'Connected', 'Interested'].includes(lead.status)) {
      lead.status = 'Demo Scheduled';
    }
    lead.history.push({
      action: 'Meeting Scheduled',
      details: `${title} on ${new Date(scheduledAt).toLocaleString()}`,
      actor: req.user._id,
    });
    await lead.save();

    await recordAudit({
      actor: req.user._id,
      action: 'MEETING_CREATE',
      entityType: 'Meeting',
      entityId: meeting._id,
      description: `Scheduled meeting "${title}" with ${lead.name}`,
      ipAddress: req.ip,
    });

    const populated = await Meeting.findById(meeting._id)
      .populate('lead', 'name phone email status')
      .populate('executive', 'name email');

    res.status(201).json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateMeeting(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    if (
      !isSuperAdmin(req.user) &&
      String(meeting.executive) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const { status, scheduledAt, meetingLink, notes } = req.body;
    if (status) {
      if (!MEETING_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid meeting status' });
      }
      meeting.status = status;

      if (status === 'Completed') {
        const lead = await Lead.findById(meeting.lead);
        if (lead && !['Won', 'Lost', 'Negotiation', 'Payment Pending'].includes(lead.status)) {
          lead.status = 'Demo Completed';
          lead.history.push({
            action: 'Demo Completed',
            details: `Meeting "${meeting.title}" marked Completed`,
            actor: req.user._id,
          });
          await lead.save();
        }
      }
    }

    if (scheduledAt) meeting.scheduledAt = new Date(scheduledAt);
    if (meetingLink !== undefined) meeting.meetingLink = meetingLink;
    if (notes !== undefined) meeting.notes = notes;

    await meeting.save();

    const populated = await Meeting.findById(meeting._id)
      .populate('lead', 'name phone email status')
      .populate('executive', 'name email');

    res.json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

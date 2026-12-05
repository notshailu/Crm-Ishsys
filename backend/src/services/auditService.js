import ActivityLog from '../models/ActivityLog.js';

export async function recordAudit({
  actor = null,
  action,
  entityType,
  entityId = null,
  description = '',
  metadata = {},
  ipAddress = '',
}) {
  try {
    await ActivityLog.create({
      actor,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      description,
      metadata,
      ipAddress,
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

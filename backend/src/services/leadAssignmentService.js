import User from '../models/User.js';
import Lead from '../models/Lead.js';

/**
 * Balanced round-robin auto-assignment across active Sales Executives & Interns.
 * Picks the active sales team member with the fewest assigned leads.
 */
export async function getNextAutoAssignee() {
  const candidates = await User.find({
    role: { $in: ['executive', 'intern'] },
    isActive: true,
  }).select('_id');

  if (candidates.length === 0) return null;

  const counts = await Lead.aggregate([
    { $match: { assignedTo: { $in: candidates.map((c) => c._id) } } },
    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  let best = candidates[0]._id;
  let minCount = countMap.get(String(best)) || 0;

  for (const c of candidates) {
    const cnt = countMap.get(String(c._id)) || 0;
    if (cnt < minCount) {
      minCount = cnt;
      best = c._id;
    }
  }

  return best;
}

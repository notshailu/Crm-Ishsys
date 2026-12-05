import User from '../models/User.js';
import Lead from '../models/Lead.js';
import Deal from '../models/Deal.js';
import { recordAudit } from '../services/auditService.js';

const ASSIGNABLE_ROLES = ['executive', 'intern', 'finance_manager', 'developer'];

export async function listExecutives(req, res, next) {
  try {
    const filter = { isActive: true };
    if (req.query.role) {
      filter.role = req.query.role;
    }
    const users = await User.find(filter)
      .select('name email role employeeType designation department baseSalary phone commissionRate isActive createdAt')
      .sort({ name: 1 });
    res.json({ users: users.map((u) => u.toSafeJSON()) });
  } catch (err) {
    next(err);
  }
}

export async function listTeamWithStats(req, res, next) {
  try {
    const [users, leadStats, dealStats] = await Promise.all([
      User.find().sort({ createdAt: -1 }),
      Lead.aggregate([
        { $match: { assignedTo: { $ne: null } } },
        {
          $group: {
            _id: '$assignedTo',
            totalLeads: { $sum: 1 },
            wonLeads: { $sum: { $cond: [{ $eq: ['$status', 'Won'] }, 1, 0] } },
          },
        },
      ]),
      Deal.aggregate([
        {
          $group: {
            _id: '$executive',
            dealsCount: { $sum: 1 },
            revenue: { $sum: '$dealAmount' },
            commission: { $sum: '$commissionAmount' },
          },
        },
      ]),
    ]);

    const leadMap = Object.fromEntries(leadStats.map((l) => [String(l._id), l]));
    const dealMap = Object.fromEntries(dealStats.map((d) => [String(d._id), d]));

    const team = users.map((u) => {
      const id = String(u._id);
      const l = leadMap[id] || {};
      const d = dealMap[id] || {};
      return {
        ...u.toSafeJSON(),
        stats: {
          totalLeads: l.totalLeads || 0,
          wonLeads: l.wonLeads || 0,
          dealsClosed: d.dealsCount || 0,
          revenueGenerated: d.revenue || 0,
          commissionEarned: d.commission || 0,
        },
      };
    });

    res.json({ team });
  } catch (err) {
    next(err);
  }
}

export async function createExecutive(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      phone,
      role,
      employeeType,
      designation,
      department,
      baseSalary,
      joiningDate,
      commissionRate,
    } = req.body;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const safeRole = ASSIGNABLE_ROLES.includes(role) ? role : 'executive';

    const user = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      role: safeRole,
      employeeType: employeeType || (safeRole === 'intern' ? 'intern' : 'full_time'),
      designation: designation || '',
      department: department || '',
      baseSalary: Number(baseSalary) || 0,
      joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
      commissionRate: Number(commissionRate ?? 5),
      isActive: true,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'USER_CREATE',
      entityType: 'User',
      entityId: user._id,
      description: `Created ${safeRole} account for ${user.email}`,
      ipAddress: req.ip,
    });

    res.status(201).json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
}

export async function updateExecutive(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const {
      name,
      phone,
      role,
      employeeType,
      designation,
      department,
      baseSalary,
      commissionRate,
      isActive,
      password,
    } = req.body;

    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (role !== undefined && ASSIGNABLE_ROLES.includes(role) && user.role !== 'super_admin' && user.role !== 'admin') {
      user.role = role;
    }
    if (employeeType !== undefined) user.employeeType = employeeType;
    if (designation !== undefined) user.designation = designation;
    if (department !== undefined) user.department = department;
    if (baseSalary !== undefined) user.baseSalary = Math.max(0, Number(baseSalary) || 0);
    if (commissionRate !== undefined) user.commissionRate = Number(commissionRate);
    if (isActive !== undefined) user.isActive = Boolean(isActive);
    if (password) user.password = password;

    await user.save();

    await recordAudit({
      actor: req.user._id,
      action: 'USER_UPDATE',
      entityType: 'User',
      entityId: user._id,
      description: `Updated user ${user.email}`,
      ipAddress: req.ip,
    });

    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
}


export async function deleteExecutive(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.role === 'super_admin' || user.role === 'admin' || String(user._id) === String(req.user._id)) {
      return res.status(403).json({ message: 'Super Admin account cannot be deleted' });
    }

    await Lead.updateMany({ assignedTo: user._id }, { $set: { assignedTo: null } });
    await User.findByIdAndDelete(user._id);

    await recordAudit({
      actor: req.user._id,
      action: 'USER_DELETE',
      entityType: 'User',
      entityId: req.params.id,
      description: `Deleted user ${user.email}`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Team member deleted and leads unassigned' });
  } catch (err) {
    next(err);
  }
}

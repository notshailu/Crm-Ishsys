import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import PayrollRecord from '../models/PayrollRecord.js';
import Expense from '../models/Expense.js';
import User from '../models/User.js';
import { isSuperAdmin } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';

function isHrPrivileged(user) {
  return isSuperAdmin(user);
}

export async function listAttendance(req, res, next) {
  try {
    const filter = isHrPrivileged(req.user) ? {} : { employee: req.user._id };
    if (req.query.month) {
      filter.date = new RegExp(`^${req.query.month}`);
    }
    const records = await Attendance.find(filter)
      .populate('employee', 'name email role employeeType')
      .sort({ date: -1 })
      .limit(200);
    res.json({ records });
  } catch (err) {
    next(err);
  }
}

export async function markAttendance(req, res, next) {
  try {
    const today = req.body.date || new Date().toISOString().slice(0, 10);
    const empId = isHrPrivileged(req.user) && req.body.employeeId ? req.body.employeeId : req.user._id;
    const action = req.body.action || 'checkin';

    let record = await Attendance.findOne({ employee: empId, date: today });
    if (!record) {
      record = new Attendance({
        employee: empId,
        date: today,
        status: req.body.status || 'Present',
        checkIn: action === 'checkin' ? new Date() : null,
        notes: req.body.notes || '',
      });
    } else {
      if (action === 'checkout') {
        record.checkOut = new Date();
      }
      if (req.body.status) record.status = req.body.status;
      if (req.body.notes !== undefined) record.notes = req.body.notes;
    }

    await record.save();
    const populated = await Attendance.findById(record._id).populate('employee', 'name email role');
    res.json({ record: populated });
  } catch (err) {
    next(err);
  }
}

export async function listLeaves(req, res, next) {
  try {
    const filter = isHrPrivileged(req.user) ? {} : { employee: req.user._id };
    const leaves = await LeaveRequest.find(filter)
      .populate('employee', 'name email role')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ leaves });
  } catch (err) {
    next(err);
  }
}

export async function applyLeave(req, res, next) {
  try {
    const { leaveType, startDate, endDate, reason } = req.body;
    const leave = await LeaveRequest.create({
      employee: req.user._id,
      leaveType: leaveType || 'Casual',
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      reason,
    });
    const populated = await LeaveRequest.findById(leave._id).populate('employee', 'name email role');
    res.status(201).json({ leave: populated });
  } catch (err) {
    next(err);
  }
}

export async function reviewLeave(req, res, next) {
  try {
    const { status } = req.body;
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be Approved or Rejected' });
    }
    const leave = await LeaveRequest.findByIdAndUpdate(
      req.params.id,
      { status, reviewedBy: req.user._id, reviewedAt: new Date() },
      { new: true }
    )
      .populate('employee', 'name email role')
      .populate('reviewedBy', 'name');
    if (!leave) return res.status(404).json({ message: 'Leave request not found' });
    res.json({ leave });
  } catch (err) {
    next(err);
  }
}

export async function listPayroll(req, res, next) {
  try {
    const filter = isHrPrivileged(req.user) ? {} : { employee: req.user._id };
    if (req.query.month) filter.month = req.query.month;

    const records = await PayrollRecord.find(filter)
      .populate('employee', 'name email role employeeType designation department baseSalary')
      .sort({ month: -1, createdAt: -1 })
      .limit(200);
    res.json({ records });
  } catch (err) {
    next(err);
  }
}

export async function upsertPayroll(req, res, next) {
  try {
    const { employeeId, month, baseSalary, incentives, salaryAdvance, deductions, notes } = req.body;
    const emp = await User.findById(employeeId);
    if (!emp) return res.status(404).json({ message: 'Employee not found' });

    const base = baseSalary !== undefined ? Number(baseSalary) : emp.baseSalary || 0;
    const inc = Math.max(0, Number(incentives) || 0);
    const adv = Math.max(0, Number(salaryAdvance) || 0);
    const ded = Math.max(0, Number(deductions) || 0);
    const netPayable = Math.max(0, base + inc - adv - ded);

    const record = await PayrollRecord.findOneAndUpdate(
      { employee: emp._id, month },
      {
        employee: emp._id,
        month,
        baseSalary: base,
        incentives: inc,
        salaryAdvance: adv,
        deductions: ded,
        netPayable,
        notes: notes || '',
        processedBy: req.user._id,
      },
      { upsert: true, new: true }
    ).populate('employee', 'name email role employeeType designation department');

    await recordAudit({
      actor: req.user._id,
      action: 'PAYROLL_UPSERT',
      entityType: 'PayrollRecord',
      entityId: record._id,
      description: `Processed payroll for ${emp.name} (${month}) — ₹${netPayable}`,
      ipAddress: req.ip,
    });

    res.json({ record });
  } catch (err) {
    next(err);
  }
}

export async function markPayrollPaid(req, res, next) {
  try {
    const record = await PayrollRecord.findById(req.params.id).populate('employee', 'name');
    if (!record) return res.status(404).json({ message: 'Payroll record not found' });

    if (record.paymentStatus !== 'Paid') {
      record.paymentStatus = 'Paid';
      record.paidAt = new Date();
      record.paymentMethod = req.body.paymentMethod || 'Bank Transfer';
      record.referenceId = req.body.referenceId || '';
      await record.save();

      // Record salary payout as an Expense entry for Finance/Budget tracking
      await Expense.create({
        title: `Salary Payout — ${record.employee?.name || 'Employee'} (${record.month})`,
        category: 'Salaries',
        amount: record.netPayable,
        date: new Date(),
        paymentMethod: record.paymentMethod,
        vendor: record.employee?.name || '',
        recordedBy: req.user._id,
      });

      await recordAudit({
        actor: req.user._id,
        action: 'PAYROLL_PAID',
        entityType: 'PayrollRecord',
        entityId: record._id,
        description: `Paid salary ₹${record.netPayable} to ${record.employee?.name}`,
        ipAddress: req.ip,
      });
    }

    res.json({ record });
  } catch (err) {
    next(err);
  }
}

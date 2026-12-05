import { Router } from 'express';
import { body } from 'express-validator';
import {
  applyLeave,
  listAttendance,
  listLeaves,
  listPayroll,
  markAttendance,
  markPayrollPaid,
  reviewLeave,
  upsertPayroll,
} from '../controllers/hrController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect);

router.get('/attendance', listAttendance);
router.post('/attendance', markAttendance);

router.get('/leaves', listLeaves);
router.post(
  '/leaves',
  [
    body('startDate').notEmpty().withMessage('Start date is required'),
    body('endDate').notEmpty().withMessage('End date is required'),
    body('reason').trim().notEmpty().withMessage('Reason is required'),
  ],
  validateRequest,
  applyLeave
);
router.patch('/leaves/:id', authorize('super_admin'), reviewLeave);

router.get('/payroll', listPayroll);
router.post(
  '/payroll',
  authorize('super_admin'),
  [
    body('employeeId').notEmpty().withMessage('Employee is required'),
    body('month').notEmpty().withMessage('Month is required'),
  ],
  validateRequest,
  upsertPayroll
);
router.post('/payroll/:id/pay', authorize('super_admin'), markPayrollPaid);

export default router;

import { Router } from 'express';
import { body } from 'express-validator';
import {
  createExpense,
  createInvoice,
  createOwnerLedgerEntry,
  deleteExpense,
  getFinanceSummary,
  getMonthlySheet,
  getOwnerLedger,
  listAllPayments,
  listExpenses,
  listInvoices,
  updateInvoiceStatus,
  updateOwnerLedgerEntry,
  upsertMonthlySheet,
} from '../controllers/financeController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/summary', getFinanceSummary);
router.get('/monthly-sheet', getMonthlySheet);
router.put('/monthly-sheet', upsertMonthlySheet);
router.get('/owner-ledger', getOwnerLedger);
router.patch('/owner-ledger/entry', updateOwnerLedgerEntry);
router.post(
  '/owner-ledger/entry',
  [
    body('projectName').trim().notEmpty().withMessage('Project name is required'),
    body('clientName').trim().notEmpty().withMessage('Client name is required'),
    body('clientPhone').trim().notEmpty().withMessage('Client phone is required'),
    body('totalValue').isFloat({ min: 0 }).withMessage('Valid project value is required'),
  ],
  validateRequest,
  createOwnerLedgerEntry
);
router.get('/expenses', listExpenses);
router.post(
  '/expenses',
  [
    body('title').trim().notEmpty().withMessage('Title is required'),
    body('category').notEmpty().withMessage('Category is required'),
    body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than 0'),
  ],
  validateRequest,
  createExpense
);
router.delete('/expenses/:id', authorize('super_admin'), deleteExpense);

router.get('/invoices', listInvoices);
router.post(
  '/invoices',
  [body('clientId').notEmpty().withMessage('Client is required')],
  validateRequest,
  createInvoice
);
router.patch('/invoices/:id', updateInvoiceStatus);

router.get('/payments', listAllPayments);

export default router;

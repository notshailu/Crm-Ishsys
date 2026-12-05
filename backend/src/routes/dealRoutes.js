import { Router } from 'express';
import { body } from 'express-validator';
import { addDealPayment, createDeal, listDeals } from '../controllers/dealController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/', listDeals);
router.post(
  '/',
  [
    body('leadId').notEmpty().withMessage('Lead is required'),
    body('packageName').trim().notEmpty().withMessage('Software package is required'),
    body('dealAmount').isFloat({ min: 0 }).withMessage('Valid deal amount is required'),
  ],
  validateRequest,
  createDeal
);
router.post('/:id/payments', addDealPayment);

export default router;

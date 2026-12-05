import { Router } from 'express';
import { body } from 'express-validator';
import { deleteBudget, listBudgets, upsertBudget } from '../controllers/budgetController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/', listBudgets);
router.post(
  '/',
  [
    body('month').notEmpty().withMessage('Month is required'),
    body('category').notEmpty().withMessage('Category is required'),
    body('plannedAmount').isFloat({ min: 0 }).withMessage('Valid planned amount is required'),
  ],
  validateRequest,
  upsertBudget
);
router.delete('/:id', authorize('super_admin'), deleteBudget);

export default router;

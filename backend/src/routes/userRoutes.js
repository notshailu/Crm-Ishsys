import { Router } from 'express';
import { body } from 'express-validator';
import {
  createExecutive,
  deleteExecutive,
  listExecutives,
  listTeamWithStats,
  updateExecutive,
} from '../controllers/userController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.use(protect);
router.get('/executives', listExecutives);
router.get('/team', authorize('admin'), listTeamWithStats);

router.post(
  '/',
  authorize('admin'),
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  validateRequest,
  createExecutive
);

router.patch('/:id', authorize('admin'), updateExecutive);
router.delete('/:id', authorize('admin'), deleteExecutive);

export default router;

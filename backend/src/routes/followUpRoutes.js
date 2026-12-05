import { Router } from 'express';
import { body } from 'express-validator';
import { createFollowUp, listFollowUps, updateFollowUp } from '../controllers/followUpController.js';
import { protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect);

router.get('/', listFollowUps);
router.post(
  '/',
  [
    body('leadId').notEmpty().withMessage('Lead is required'),
    body('dueAt').notEmpty().withMessage('Due date is required'),
    body('note').trim().notEmpty().withMessage('Note is required'),
  ],
  validateRequest,
  createFollowUp
);
router.patch('/:id', updateFollowUp);

export default router;

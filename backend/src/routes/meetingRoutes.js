import { Router } from 'express';
import { body } from 'express-validator';
import { createMeeting, listMeetings, updateMeeting } from '../controllers/meetingController.js';
import { protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect);

router.get('/', listMeetings);
router.post(
  '/',
  [
    body('leadId').notEmpty().withMessage('Lead is required'),
    body('title').trim().notEmpty().withMessage('Meeting title is required'),
    body('scheduledAt').notEmpty().withMessage('Scheduled time is required'),
  ],
  validateRequest,
  createMeeting
);
router.patch('/:id', updateMeeting);

export default router;

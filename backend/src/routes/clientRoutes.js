import { Router } from 'express';
import { body } from 'express-validator';
import { createClient, getClient, listClients } from '../controllers/clientController.js';
import { authorize, protect } from '../middleware/auth.js';
import { searchLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/', searchLimiter, listClients);
router.get('/:id', getClient);
router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('Client name is required'),
    body('phone').trim().notEmpty().withMessage('Phone is required'),
  ],
  validateRequest,
  createClient
);

export default router;

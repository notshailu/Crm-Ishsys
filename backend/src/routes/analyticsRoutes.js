import { Router } from 'express';
import { getBusinessAnalytics, getCampaignAnalytics } from '../controllers/analyticsController.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();
router.use(protect, authorize('super_admin'));
router.get('/campaigns', getCampaignAnalytics);
router.get('/business', getBusinessAnalytics);

export default router;

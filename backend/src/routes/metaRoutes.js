import { Router } from 'express';
import {
  connectMetaAccount,
  getLeadForms,
  getMetaStatus,
  listCampaigns,
  syncCampaigns,
  syncLeads,
} from '../controllers/metaController.js';
import { authorize, protect } from '../middleware/auth.js';
import { heavySyncLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/status', getMetaStatus);
router.post('/connect', authorize('admin'), connectMetaAccount);
router.get('/forms', authorize('admin'), getLeadForms);
router.post('/sync', authorize('admin'), heavySyncLimiter, syncCampaigns);
router.post('/sync-leads', authorize('admin'), heavySyncLimiter, syncLeads);
router.get('/campaigns', listCampaigns);

export default router;

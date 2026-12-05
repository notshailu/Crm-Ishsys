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

const router = Router();
router.use(protect, authorize('super_admin'));

router.get('/status', getMetaStatus);
router.post('/connect', authorize('admin'), connectMetaAccount);
router.get('/forms', authorize('admin'), getLeadForms);
router.post('/sync', authorize('admin'), syncCampaigns);
router.post('/sync-leads', authorize('admin'), syncLeads);
router.get('/campaigns', listCampaigns);

export default router;

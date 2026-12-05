import { Router } from 'express';
import {
  getAuditLogs,
  getIntegrationSettings,
  updateCapiSettings,
  updateWhatsAppSettings,
} from '../controllers/settingsController.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();
router.use(protect, authorize('admin'));

router.get('/', getIntegrationSettings);
router.put('/whatsapp', updateWhatsAppSettings);
router.put('/capi', updateCapiSettings);
router.get('/audit-logs', getAuditLogs);

export default router;

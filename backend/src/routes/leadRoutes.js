import { Router } from 'express';
import { body } from 'express-validator';
import multer from 'multer';
import {
  addLeadNote,
  assignLeadsByRange,
  bulkAssignLeads,
  createLead,
  deleteLead,
  getLead,
  getLeadCategoryCounts,
  getRangeStats,
  importLeadsCsv,
  listLeads,
  updateLead,
} from '../controllers/leadController.js';
import { authorize, protect } from '../middleware/auth.js';
import { searchLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(protect);

router.get('/', searchLimiter, listLeads);
router.get('/counts', getLeadCategoryCounts);
router.get('/range-stats', getRangeStats);
router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('Customer name is required'),
    body('phone').trim().notEmpty().withMessage('Phone number is required'),
  ],
  validateRequest,
  createLead
);

router.post('/bulk-assign', authorize('admin'), bulkAssignLeads);
router.post('/assign-range', authorize('admin'), assignLeadsByRange);
router.post('/import-csv', upload.single('file'), importLeadsCsv);

router.get('/:id', getLead);
router.patch('/:id', updateLead);
router.post(
  '/:id/notes',
  [body('text').trim().notEmpty().withMessage('Note text is required')],
  validateRequest,
  addLeadNote
);
router.delete('/:id', authorize('admin'), deleteLead);

export default router;

import { Router } from 'express';
import {
  assignConversation,
  getConversationMessages,
  listConversations,
  listTemplates,
  sendConversationMessage,
} from '../controllers/whatsappController.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.get('/conversations', listConversations);
router.get('/conversations/:id/messages', getConversationMessages);
router.post('/conversations/:id/messages', sendConversationMessage);
router.patch('/conversations/:id/assign', authorize('admin'), assignConversation);
router.get('/templates', listTemplates);

export default router;

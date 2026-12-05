import { Router } from 'express';
import { body } from 'express-validator';
import {
  createProject,
  createProjectTask,
  getProjectDetail,
  listProjects,
  updateProject,
  updateProjectTask,
} from '../controllers/projectController.js';
import { authorize, protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();
router.use(protect, authorize('super_admin', 'developer', 'intern', 'executive'));

router.get('/', listProjects);
router.post(
  '/',
  authorize('super_admin', 'executive'),
  [body('name').trim().notEmpty().withMessage('Project name is required')],
  validateRequest,
  createProject
);

router.get('/:id', getProjectDetail);
router.patch('/:id', updateProject);
router.post(
  '/:id/tasks',
  [body('title').trim().notEmpty().withMessage('Task title is required')],
  validateRequest,
  createProjectTask
);
router.patch('/:id/tasks/:taskId', updateProjectTask);

export default router;

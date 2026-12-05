import Project from '../models/Project.js';
import ProjectTask from '../models/ProjectTask.js';
import { isSuperAdmin } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';

function sanitizeProjectForRole(proj, user) {
  const obj = proj.toObject ? proj.toObject() : proj;
  if (!isSuperAdmin(user)) {
    delete obj.projectValue;
    delete obj.paymentStatus;
  }
  return obj;
}

export async function listProjects(req, res, next) {
  try {
    const canViewAll = isSuperAdmin(req.user) || req.user.role === 'executive';
    let filter = {};
    if (!canViewAll) {
      const taskProjectIds = await ProjectTask.distinct('project', { assignedTo: req.user._id });
      filter = {
        $or: [{ assignedDevelopers: req.user._id }, { _id: { $in: taskProjectIds } }],
      };
    }

    const projects = await Project.find(filter)
      .populate('client', 'name companyName')
      .populate('assignedDevelopers', 'name role')
      .sort({ createdAt: -1 });

    res.json({
      projects: projects.map((p) => sanitizeProjectForRole(p, req.user)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getProjectDetail(req, res, next) {
  try {
    const project = await Project.findById(req.params.id)
      .populate('client', 'name companyName phone')
      .populate('assignedDevelopers', 'name email role')
      .populate('updates.author', 'name role');
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const tasks = await ProjectTask.find({ project: project._id })
      .populate('assignedTo', 'name role')
      .sort({ createdAt: -1 });

    res.json({
      project: sanitizeProjectForRole(project, req.user),
      tasks,
    });
  } catch (err) {
    next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    const {
      name,
      clientId,
      dealId,
      projectValue,
      paymentStatus,
      assignedDevelopers,
      deadline,
      milestones,
    } = req.body;

    const project = await Project.create({
      name,
      client: clientId || null,
      deal: dealId || null,
      projectValue: Number(projectValue) || 0,
      paymentStatus: paymentStatus || 'Pending',
      assignedDevelopers: Array.isArray(assignedDevelopers) ? assignedDevelopers : [],
      deadline: deadline ? new Date(deadline) : null,
      milestones: Array.isArray(milestones) ? milestones : [],
      createdBy: req.user._id,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'PROJECT_CREATE',
      entityType: 'Project',
      entityId: project._id,
      description: `Created project "${project.name}"`,
      ipAddress: req.ip,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName')
      .populate('assignedDevelopers', 'name role');

    res.status(201).json({ project: sanitizeProjectForRole(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const { deliveryStatus, progressPct, paymentStatus, updateText, milestoneTitle } = req.body;
    if (deliveryStatus) project.deliveryStatus = deliveryStatus;
    if (progressPct !== undefined) project.progressPct = Math.min(100, Math.max(0, Number(progressPct)));
    if (isSuperAdmin(req.user) && paymentStatus) project.paymentStatus = paymentStatus;
    if (updateText) {
      project.updates.push({ text: updateText, author: req.user._id });
    }
    if (milestoneTitle) {
      project.milestones.push({ title: milestoneTitle, completed: false });
    }

    await project.save();
    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName phone')
      .populate('assignedDevelopers', 'name email role')
      .populate('updates.author', 'name role');

    res.json({ project: sanitizeProjectForRole(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

export async function createProjectTask(req, res, next) {
  try {
    const { title, description, milestone, assignedTo, priority, dueDate } = req.body;
    const task = await ProjectTask.create({
      project: req.params.id,
      title,
      description: description || '',
      milestone: milestone || '',
      assignedTo: assignedTo || null,
      priority: priority || 'Medium',
      dueDate: dueDate ? new Date(dueDate) : null,
    });
    const populated = await ProjectTask.findById(task._id).populate('assignedTo', 'name role');
    res.status(201).json({ task: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateProjectTask(req, res, next) {
  try {
    const task = await ProjectTask.findById(req.params.taskId);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    if (req.body.status) task.status = req.body.status;
    if (req.body.priority) task.priority = req.body.priority;
    if (req.body.assignedTo !== undefined) task.assignedTo = req.body.assignedTo || null;
    await task.save();

    const populated = await ProjectTask.findById(task._id).populate('assignedTo', 'name role');
    res.json({ task: populated });
  } catch (err) {
    next(err);
  }
}

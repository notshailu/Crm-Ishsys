import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import { recordAudit } from '../services/auditService.js';

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export async function getSetupStatus(req, res, next) {
  try {
    const userCount = await User.countDocuments();
    res.json({ needsSetup: userCount === 0 });
  } catch (err) {
    next(err);
  }
}

export async function setupInitialAdmin(req, res, next) {
  try {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      return res.status(403).json({ message: 'Initial admin already configured' });
    }

    const { name, email, password, phone } = req.body;
    const admin = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      role: 'admin',
      isActive: true,
    });

    const token = signToken(admin);
    await recordAudit({
      actor: admin._id,
      action: 'AUTH_SETUP_ADMIN',
      entityType: 'User',
      entityId: admin._id,
      description: `Initial admin account created for ${admin.email}`,
      ipAddress: req.ip,
    });

    res.status(201).json({
      token,
      user: admin.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Contact administrator.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    await recordAudit({
      actor: user._id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user._id,
      description: `${user.email} signed in`,
      ipAddress: req.ip,
    });

    res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({ user: req.user.toSafeJSON() });
}

export async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    if (name) req.user.name = name;
    if (phone !== undefined) req.user.phone = phone;
    await req.user.save();

    await recordAudit({
      actor: req.user._id,
      action: 'AUTH_PROFILE_UPDATE',
      entityType: 'User',
      entityId: req.user._id,
      description: 'Updated own profile',
      ipAddress: req.ip,
    });

    res.json({ user: req.user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save();

    await recordAudit({
      actor: user._id,
      action: 'AUTH_PASSWORD_CHANGE',
      entityType: 'User',
      entityId: user._id,
      description: 'Changed account password',
      ipAddress: req.ip,
    });

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

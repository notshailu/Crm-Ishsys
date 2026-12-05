import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';

export function isSuperAdmin(user) {
  return Boolean(user && (user.role === 'super_admin' || user.role === 'admin'));
}

export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid or inactive account' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    const effectiveRole = req.user.role === 'admin' ? 'super_admin' : req.user.role;
    const allowed = roles.includes(effectiveRole) || (roles.includes('admin') && effectiveRole === 'super_admin');
    if (!allowed) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    next();
  };
}

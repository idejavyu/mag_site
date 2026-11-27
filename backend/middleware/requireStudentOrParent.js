import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';

const VIEWER_ROLES = ['student', 'parent'];

export async function requireViewer(req, res, next) {
  try {
    const token = req.cookies?.lms_token;

    if (!token) {
      return res.status(401).json({ message: 'Необхідна авторизація' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const currentUser = await User.findById(decoded.userId || decoded.id)
      .select('role isActive classId childrenIds')
      .lean();

    if (!currentUser || currentUser.isActive === false) {
      return res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    }

    if (!VIEWER_ROLES.includes(currentUser.role)) {
      return res.status(403).json({
        message: 'Доступ дозволено лише учням або батькам',
      });
    }

    req.viewerUser = currentUser;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Недійсний або прострочений токен' });
  }
}

export function requireStudentSubmission(req, res, next) {
  if (req.viewerUser?.role !== 'student') {
    return res.status(403).json({
      message: 'Надсилати роботи може лише учень',
    });
  }
  return next();
}
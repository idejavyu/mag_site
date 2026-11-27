import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';


export async function requireAdmin(req, res, next) {
  try {
    const token = req.cookies?.lms_token;

    if (!token) {
      return res.status(401).json({ message: 'Необхідна авторизація' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const currentUser = await User.findById(decoded.userId || decoded.id).select(
      'role isActive'
    );

    if (!currentUser || currentUser.isActive === false) {
      return res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    }

    if (currentUser.role !== 'admin') {
      return res.status(403).json({ message: 'Доступ дозволено лише адміністратору' });
    }

    req.adminUser = currentUser;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Недійсний або прострочений токен' });
  }
}
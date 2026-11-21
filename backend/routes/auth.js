import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';

const router = Router();

const COOKIE_NAME = 'lms_token';

router.post('/login', async (req, res) => {
  try {
    const rawLogin = typeof req.body?.login === 'string' ? req.body.login : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const normalizedLogin = rawLogin.trim().toLowerCase();

    if (!normalizedLogin || !password) {
      return res.status(400).json({
        message: 'Введіть логін та пароль',
      });
    }

    const user = await User.findOne({ login: normalizedLogin }).select('+passwordHash');

    if (!user) {
      return res.status(401).json({
        message: 'Невірний логін або пароль',
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        message: 'Акаунт заблоковано',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Невірний логін або пароль',
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      { userId: user._id.toString(), role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax', 
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      message: 'Вхід виконано успішно',
      user: {
        id: user._id,
        login: user.login,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (error) {
    console.error('Помилка під час входу:', error);
    return res.status(500).json({
      message: 'Внутрішня помилка сервера',
    });
  }
});

router.get('/me', async (req, res) => {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) {
      return res.status(401).json({ message: 'Не авторизован' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.userId);

    if (!user || user.isActive === false) {
      return res.status(401).json({ message: 'Користувач не знайдений або відключений' });
    }

    return res.status(200).json({ user });
  } catch (err) {
    return res.status(401).json({ message: 'Токен недійсний' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  return res.status(200).json({ message: 'Вихід виконано успішно' });
});

export default router;
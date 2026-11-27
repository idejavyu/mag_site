import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/Users.js';

const ALLOWED_ROLES = ['student', 'parent', 'teacher', 'admin'];

export async function getAllUsers(req, res) {
  try {
    const users = await User.find({})
      .select('-passwordHash')
      .sort({ lastName: 1, firstName: 1, middleName: 1 })
      .lean();

    return res.status(200).json({ users });
  } catch (error) {
    console.error('Помилка отримання списку користувачів:', error);
    return res.status(500).json({ message: 'Не вдалося завантажити користувачів' });
  }
}

export async function updateUser(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор користувача' });
    }

    const existingUser = await User.findById(id);
    if (!existingUser) {
      return res.status(404).json({ message: 'Користувача не знайдено' });
    }

    const firstName = (req.body.firstName ?? existingUser.firstName ?? '').trim();
    const middleName = (req.body.middleName ?? existingUser.middleName ?? '').trim();
    const lastName = (req.body.lastName ?? existingUser.lastName ?? '').trim();
    const login = (req.body.login ?? existingUser.login ?? '').trim().toLowerCase();
    const email = (req.body.email ?? existingUser.email ?? '').trim().toLowerCase();
    const phone = req.body.phone !== undefined ? String(req.body.phone).trim() : existingUser.phone || '';
    const avatarUrl =
      req.body.avatarUrl !== undefined ? String(req.body.avatarUrl).trim() : existingUser.avatarUrl || '';
    const role = req.body.role ?? existingUser.role;
    const isActive =
      typeof req.body.isActive === 'boolean'
        ? req.body.isActive
        : req.body.isActive === 'false'
          ? false
          : req.body.isActive === 'true'
            ? true
            : existingUser.isActive;

    let classId = existingUser.classId ?? null;
    if (req.body.classId !== undefined) {
      if (!req.body.classId) {
        classId = null;
      } else if (!mongoose.Types.ObjectId.isValid(req.body.classId)) {
        return res.status(400).json({ message: 'Некоректний формат classId' });
      } else {
        classId = req.body.classId;
      }
    }

    if (!firstName) {
      return res.status(400).json({ message: "Введіть ім'я користувача" });
    }
    if (!lastName) {
      return res.status(400).json({ message: 'Введіть прізвище користувача' });
    }
    if (!middleName) {
      return res.status(400).json({ message: 'Введіть по батькові користувача' });
    }
    if (!login) {
      return res.status(400).json({ message: 'Введіть логін' });
    }
    if (/\s/.test(login)) {
      return res.status(400).json({ message: 'Логін не повинен містити пробілів' });
    }
    if (!email) {
      return res.status(400).json({ message: 'Введіть email' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Введіть коректний email' });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Оберіть коректну роль' });
    }

    const duplicate = await User.findOne({
      _id: { $ne: id },
      $or: [{ login }, { email }],
    }).lean();

    if (duplicate) {
      if (duplicate.login === login) {
        return res.status(409).json({ message: 'Користувач з таким логіном уже існує' });
      }
      return res.status(409).json({ message: 'Користувач з таким email уже існує' });
    }

    existingUser.firstName = firstName;
    existingUser.middleName = middleName;
    existingUser.lastName = lastName;
    existingUser.login = login;
    existingUser.email = email;
    existingUser.phone = phone;
    existingUser.avatarUrl = avatarUrl;
    existingUser.role = role;
    existingUser.classId = classId;
    existingUser.isActive = isActive;

    const updatedUser = await existingUser.save();

    return res.status(200).json({
      message: 'Зміни успішно збережено',
      user: {
        _id: updatedUser._id,
        firstName: updatedUser.firstName,
        middleName: updatedUser.middleName,
        lastName: updatedUser.lastName,
        login: updatedUser.login,
        email: updatedUser.email,
        phone: updatedUser.phone || '',
        avatarUrl: updatedUser.avatarUrl || '',
        role: updatedUser.role,
        classId: updatedUser.classId,
        isActive: updatedUser.isActive,
        updatedAt: updatedUser.updatedAt,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || {})[0];
      if (duplicateField === 'login') {
        return res.status(409).json({ message: 'Користувач з таким логіном уже існує' });
      }
      if (duplicateField === 'email') {
        return res.status(409).json({ message: 'Користувач з таким email уже існує' });
      }
      return res.status(409).json({ message: 'Такий запис уже існує' });
    }

    if (error?.name === 'ValidationError') {
      return res.status(400).json({ message: 'Некоректні дані користувача' });
    }

    console.error('Помилка оновлення користувача:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
}

export async function deleteUser(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор користувача' });
    }

    if (req.adminUser && String(req.adminUser._id) === String(id)) {
      return res.status(400).json({ message: 'Неможливо видалити власний профіль адміністратора' });
    }

    const deletedUser = await User.findByIdAndDelete(id).lean();

    if (!deletedUser) {
      return res.status(404).json({ message: 'Користувача не знайдено' });
    }

    return res.status(200).json({
      message: 'Профіль користувача успішно видалено',
      deletedUserId: deletedUser._id,
    });
  } catch (error) {
    console.error('Помилка видалення користувача:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
}

export async function createUser(req, res) {
  try {
    const firstName = (req.body.firstName || '').trim();
    const middleName = (req.body.middleName || '').trim();
    const lastName = (req.body.lastName || '').trim();
    const login = (req.body.login || '').trim().toLowerCase();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const role = req.body.role;

    if (!firstName) {
      return res.status(400).json({ message: "Введіть ім'я користувача" });
    }
    if (!lastName) {
      return res.status(400).json({ message: 'Введіть прізвище користувача' });
    }
    if (!middleName) {
      return res.status(400).json({ message: 'Введіть по батькові користувача' });
    }
    if (!login) {
      return res.status(400).json({ message: 'Введіть логін' });
    }
    if (/\s/.test(login)) {
      return res.status(400).json({ message: 'Логін не повинен містити пробілів' });
    }
    if (!email) {
      return res.status(400).json({ message: 'Введіть email' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Введіть коректний email' });
    }
    if (!password) {
      return res.status(400).json({ message: 'Введіть пароль' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Пароль має містити щонайменше 6 символів' });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Оберіть коректну роль' });
    }

    const existingUser = await User.findOne({
      $or: [{ login }, { email }],
    }).lean();

    if (existingUser) {
      if (existingUser.login === login) {
        return res.status(409).json({ message: 'Користувач з таким логіном уже існує' });
      }
      return res.status(409).json({ message: 'Користувач з таким email уже існує' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const createdUser = await User.create({
      firstName,
      middleName,
      lastName,
      login,
      email,
      passwordHash,
      role,
    });

    return res.status(201).json({
      message: 'Користувача успішно створено',
      user: {
        id: createdUser._id,
        firstName: createdUser.firstName,
        middleName: createdUser.middleName,
        lastName: createdUser.lastName,
        login: createdUser.login,
        email: createdUser.email,
        role: createdUser.role,
        isActive: createdUser.isActive,
        createdAt: createdUser.createdAt,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || {})[0];
      if (duplicateField === 'login') {
        return res.status(409).json({ message: 'Користувач з таким логіном уже існує' });
      }
      if (duplicateField === 'email') {
        return res.status(409).json({ message: 'Користувач з таким email уже існує' });
      }
      return res.status(409).json({ message: 'Такий користувач уже існує' });
    }

    if (error?.name === 'ValidationError') {
      return res.status(400).json({ message: 'Некоректні дані користувача' });
    }

    console.error('Помилка створення користувача:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
}
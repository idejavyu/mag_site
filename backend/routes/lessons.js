import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';
import { Course } from '../models/courses.js';
import { CourseSection } from '../models/courseSections.js';
import { Lesson } from '../models/lessons.js';

const router = express.Router();

async function resolveAuthorizedStaff(req, res) {
  const token = req.cookies?.lms_token;
  if (!token) {
    res.status(401).json({ message: 'Необхідна авторизація' });
    return null;
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const currentUser = await User.findById(decoded.userId || decoded.id)
    .select('role isActive')
    .lean();

  if (!currentUser || currentUser.isActive === false) {
    res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    return null;
  }

  const role = currentUser.role || 'student';
  if (role !== 'admin' && role !== 'teacher') {
    res.status(403).json({ message: 'Недостаньо прав для керування уроками' });
    return null;
  }

  return currentUser;
}

// POST /api/lessons — створити урок у темі курсу
router.post('/', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { courseId, sectionId, title, isPublished = true, blocks = [] } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(courseId) ||
      !mongoose.Types.ObjectId.isValid(sectionId)
    ) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу або теми' });
    }

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ message: 'Назва уроку є обовʼязковою' });
    }

    const [course, section] = await Promise.all([
      Course.findById(courseId).select('_id').lean(),
      CourseSection.findOne({ _id: sectionId, courseId }).select('_id').lean(),
    ]);

    if (!course) {
      return res.status(404).json({ message: 'Курс не знайдено' });
    }
    if (!section) {
      return res.status(404).json({ message: 'Тему в межах цього курсу не знайдено' });
    }

    const lastLesson = await Lesson.findOne({ courseId, sectionId })
      .sort({ order: -1 })
      .select('order')
      .lean();

    const normalizedBlocks = Array.isArray(blocks)
      ? blocks.map((blk, idx) => ({
          order: idx,
          type: blk.type,
          title: String(blk.title || '').trim(),
          content: blk.content ?? '',
          variant: String(blk.variant || '').trim(),
          source: blk.source || 'none',
          url: String(blk.url || '').trim(),
          embedUrl: String(blk.embedUrl || '').trim(),
          table:
            blk.type === 'table'
              ? {
                  headers: Array.isArray(blk.table?.headers) ? blk.table.headers : [],
                  rows: Array.isArray(blk.table?.rows) ? blk.table.rows : [],
                }
              : { headers: [], rows: [] },
        }))
      : [];

    const createdLesson = await Lesson.create({
      courseId,
      sectionId,
      title: cleanTitle,
      order: (lastLesson?.order || 0) + 1,
      isPublished: Boolean(isPublished),
      blocks: normalizedBlocks,
      createdBy: currentUser._id,
    });

    const totalLessonsCount = await Lesson.countDocuments({ courseId });
    await Course.findByIdAndUpdate(courseId, {
      $set: { 'data.theoryCount': totalLessonsCount },
    });

    return res.status(201).json({
      lesson: {
        id: String(createdLesson._id),
        courseId: String(createdLesson.courseId),
        sectionId: String(createdLesson.sectionId),
        title: createdLesson.title,
        order: createdLesson.order,
        isPublished: createdLesson.isPublished,
        blocks: createdLesson.blocks,
      },
    });
  } catch (error) {
    console.error('Помилка створення уроку:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/lessons/:lessonId — отримати урок за ID
router.get('/:lessonId', async (req, res) => {
  try {
    const token = req.cookies?.lms_token;
    if (!token) {
      return res.status(401).json({ message: 'Необхідна авторизація' });
    }
    jwt.verify(token, process.env.JWT_SECRET);

    const { lessonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор уроку' });
    }

    const lesson = await Lesson.findById(lessonId).lean();
    if (!lesson) {
      return res.status(404).json({ message: 'Урок не знайдено' });
    }

    return res.status(200).json({
      lesson: {
        id: String(lesson._id),
        courseId: String(lesson.courseId),
        sectionId: String(lesson.sectionId),
        title: lesson.title,
        order: lesson.order,
        isPublished: lesson.isPublished,
        blocks: lesson.blocks || [],
      },
    });
  } catch (error) {
    console.error('Помилка отримання уроку:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.patch('/:lessonId', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { lessonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор уроку' });
    }

    const existing = await Lesson.findById(lessonId);
    if (!existing) {
      return res.status(404).json({ message: 'Урок не знайдено' });
    }

    if (typeof req.body?.title === 'string') {
      const cleanTitle = req.body.title.trim();
      if (!cleanTitle) {
        return res.status(400).json({ message: 'Назва уроку не може бути порожньою' });
      }
      existing.title = cleanTitle;
    }

    if (req.body?.sectionId && mongoose.Types.ObjectId.isValid(req.body.sectionId)) {
      const sectionExists = await CourseSection.findOne({
        _id: req.body.sectionId,
        courseId: existing.courseId,
      })
        .select('_id')
        .lean();

      if (!sectionExists) {
        return res.status(404).json({ message: 'Обрану тему не знайдено в цьому курсі' });
      }
      existing.sectionId = req.body.sectionId;
    }

    if (typeof req.body?.isPublished === 'boolean') {
      existing.isPublished = req.body.isPublished;
    }

    if (Array.isArray(req.body?.blocks)) {
      existing.blocks = req.body.blocks.map((blk, idx) => ({
        order: idx,
        type: blk.type,
        title: String(blk.title || '').trim(),
        content: blk.content ?? '',
        variant: String(blk.variant || '').trim(),
        source: blk.source || 'none',
        url: String(blk.url || '').trim(),
        embedUrl: String(blk.embedUrl || '').trim(),
        table:
          blk.type === 'table'
            ? {
                headers: Array.isArray(blk.table?.headers) ? blk.table.headers : [],
                rows: Array.isArray(blk.table?.rows) ? blk.table.rows : [],
              }
            : { headers: [], rows: [] },
      }));
    }

    await existing.save();

    return res.status(200).json({
      lesson: {
        id: String(existing._id),
        courseId: String(existing.courseId),
        sectionId: String(existing.sectionId),
        title: existing.title,
        order: existing.order,
        isPublished: existing.isPublished,
        blocks: (existing.blocks || []).map((b) => ({
          id: String(b._id),
          order: b.order,
          type: b.type,
          title: b.title || '',
          content: b.content || '',
          variant: b.variant || '',
          source: b.source || 'none',
          url: b.url || '',
          embedUrl: b.embedUrl || '',
          table: b.table || { headers: [], rows: [] },
        })),
      },
    });
  } catch (error) {
    console.error('Помилка оновлення уроку:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

export default router;
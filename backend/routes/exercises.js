import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';
import { Course } from '../models/courses.js';
import { CourseSection } from '../models/courseSections.js';
import { CourseExercise } from '../models/courseExercises.js';
import { ExerciseSubmission } from '../models/exerciseSubmissions.js';

const router = express.Router();

async function resolveCurrentUser(req, res) {
  const token = req.cookies?.lms_token;
  if (!token) {
    res.status(401).json({ message: 'Необхідна авторизація' });
    return null;
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const currentUser = await User.findById(decoded.userId || decoded.id)
    .select('role isActive childrenIds')
    .lean();

  if (!currentUser || currentUser.isActive === false) {
    res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    return null;
  }

  return currentUser;
}

async function resolveAuthorizedStaff(req, res) {
  const currentUser = await resolveCurrentUser(req, res);
  if (!currentUser) return null;

  const role = currentUser.role || 'student';
  if (role !== 'admin' && role !== 'teacher') {
    res.status(403).json({ message: 'Недостаньо прав для керування практичними завданнями' });
    return null;
  }

  return currentUser;
}

function formatSubmissionPayload(doc) {
  return {
    id: String(doc._id),
    exerciseId: String(doc.exerciseId),
    courseId: String(doc.courseId),
    studentId: String(doc.studentId),
    attemptNumber: doc.attemptNumber,
    status: doc.status,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    submittedAt: doc.submittedAt ? new Date(doc.submittedAt).toISOString() : null,
    durationSeconds: doc.durationSeconds ?? 0,
    answers: (doc.answers || []).map((a) => ({
      taskId: String(a.taskId),
      answerType: a.answerType === 'url' ? 'url' : 'text',
      textAnswer: a.textAnswer || '',
      urlAnswer: a.urlAnswer || '',
    })),
    grade: doc.grade ?? null,
    teacherComment: doc.teacherComment || '',
    gradedAt: doc.gradedAt ? new Date(doc.gradedAt).toISOString() : null,
  };
}

// GET /api/exercises/:exerciseId/my-submissions
router.get('/:exerciseId/my-submissions', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const submissions = await ExerciseSubmission.find({
      exerciseId,
      studentId: currentUser._id,
    })
      .sort({ attemptNumber: -1 })
      .lean();

    const formatted = submissions.map(formatSubmissionPayload);
    const activeSubmission = formatted.find((s) => s.status === 'in_progress') || null;
    const completedAttemptsCount = formatted.filter((s) => s.status !== 'in_progress').length;

    return res.status(200).json({
      submissions: formatted,
      activeSubmission,
      completedAttemptsCount,
    });
  } catch (error) {
    console.error('Помилка отримання спроб учня:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.get('/:exerciseId/submissions', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const exercise = await CourseExercise.findById(exerciseId).lean();
    if (!exercise) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    const rawSubmissions = await ExerciseSubmission.find({
      exerciseId,
      status: { $ne: 'in_progress' },
    })
      .sort({ submittedAt: -1, attemptNumber: -1 })
      .lean();

    const studentIds = [...new Set(rawSubmissions.map((s) => String(s.studentId)))];
    const students =
      studentIds.length > 0
        ? await User.find({ _id: { $in: studentIds } })
            .select('firstName lastName fullName name email login username')
            .lean()
        : [];

    const studentById = new Map(students.map((st) => [String(st._id), st]));
    const taskPromptById = new Map(
      (exercise.tasks || []).map((t) => [
        String(t._id),
        {
          prompt: t.prompt,
          answerType: t.answerType === 'url' ? 'url' : 'text',
        },
      ])
    );

    const submissions = rawSubmissions.map((sub) => {
      const st = studentById.get(String(sub.studentId));
      const studentName =
        st?.fullName ||
        [st?.lastName, st?.firstName].filter(Boolean).join(' ') ||
        st?.name ||
        st?.login ||
        st?.username ||
        st?.email ||
        `Учень (${String(sub.studentId).slice(-6)})`;

      return {
        ...formatSubmissionPayload(sub),
        studentName,
        studentEmail: st?.email || '',
        answers: (sub.answers || []).map((ans) => {
          const meta = taskPromptById.get(String(ans.taskId));
          return {
            taskId: String(ans.taskId),
            prompt: meta?.prompt || 'Підзавдання',
            answerType: ans.answerType || meta?.answerType || 'text',
            textAnswer: ans.textAnswer || '',
            urlAnswer: ans.urlAnswer || '',
          };
        }),
      };
    });

    return res.status(200).json({
      exercise: formatExercisePayload(exercise),
      submissions,
    });
  } catch (error) {
    console.error('Помилка отримання робіт на перевірку:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/exercises/submissions/:submissionId/grade — виставити оцінку та коментар
router.patch('/submissions/:submissionId/grade', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { submissionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор спроби' });
    }

    const submission = await ExerciseSubmission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ message: 'Здану спробу не знайдено' });
    }

    const rawGrade = req.body?.grade;
    const numericGrade =
      rawGrade === '' || rawGrade === null || rawGrade === undefined
        ? null
        : Number(rawGrade);

    if (
      numericGrade !== null &&
      (!Number.isFinite(numericGrade) || numericGrade < 1 || numericGrade > 12)
    ) {
      return res.status(400).json({ message: 'Оцінка має бути в межах від 1 до 12' });
    }

    submission.grade = numericGrade;
    submission.teacherComment =
      typeof req.body?.teacherComment === 'string'
        ? req.body.teacherComment.trim()
        : submission.teacherComment;
    submission.status = 'graded';
    submission.gradedAt = new Date();
    submission.gradedBy = currentUser._id;

    await submission.save();

    return res.status(200).json({
      submission: formatSubmissionPayload(submission),
    });
  } catch (error) {
    console.error('Помилка оцінювання роботи:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// POST /api/exercises/:exerciseId/start — розпочати спробу
router.post('/:exerciseId/start', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const exercise = await CourseExercise.findById(exerciseId).lean();
    if (!exercise) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    const role = currentUser.role || 'student';
    if (role !== 'admin' && role !== 'teacher' && !exercise.isPublished) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    // Якщо вже є незавершена спроба — повертаємо її
    const existingInProgress = await ExerciseSubmission.findOne({
      exerciseId,
      studentId: currentUser._id,
      status: 'in_progress',
    }).lean();

    if (existingInProgress) {
      return res.status(200).json({
        submission: formatSubmissionPayload(existingInProgress),
        resumed: true,
      });
    }

    const finishedCount = await ExerciseSubmission.countDocuments({
      exerciseId,
      studentId: currentUser._id,
      status: { $ne: 'in_progress' },
    });

    const maxAttempts = Number(exercise.maxAttempts) || 0;
    if (maxAttempts > 0 && finishedCount >= maxAttempts) {
      return res.status(400).json({
        message: `Вичерпано ліміт спроб (${maxAttempts})`,
      });
    }

    const totalExisting = await ExerciseSubmission.countDocuments({
      exerciseId,
      studentId: currentUser._id,
    });

    const createdSub = await ExerciseSubmission.create({
      exerciseId,
      courseId: exercise.courseId,
      studentId: currentUser._id,
      attemptNumber: totalExisting + 1,
      status: 'in_progress',
      startedAt: new Date(),
      durationSeconds: 0,
      answers: [],
    });

    return res.status(201).json({
      submission: formatSubmissionPayload(createdSub),
      resumed: false,
    });
  } catch (error) {
    console.error('Помилка старту практичного завдання:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// POST /api/exercises/:exerciseId/submit — відправити відповідь учня
router.post('/:exerciseId/submit', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const exercise = await CourseExercise.findById(exerciseId).lean();
    if (!exercise) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    const taskMap = new Map((exercise.tasks || []).map((t) => [String(t._id), t]));
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    const normalizedAnswers = (exercise.tasks || []).map((t) => {
      const tIdStr = String(t._id);
      const found = rawAnswers.find((a) => String(a.taskId) === tIdStr);
      const answerType = t.answerType === 'url' ? 'url' : 'text';

      return {
        taskId: t._id,
        answerType,
        textAnswer: answerType === 'text' ? String(found?.textAnswer ?? '') : '',
        urlAnswer: answerType === 'url' ? String(found?.urlAnswer ?? '').trim() : '',
      };
    });

    const now = new Date();
    let submission = await ExerciseSubmission.findOne({
      exerciseId,
      studentId: currentUser._id,
      status: 'in_progress',
    });

    if (!submission) {
      const finishedCount = await ExerciseSubmission.countDocuments({
        exerciseId,
        studentId: currentUser._id,
        status: { $ne: 'in_progress' },
      });
      const maxAttempts = Number(exercise.maxAttempts) || 0;
      if (maxAttempts > 0 && finishedCount >= maxAttempts) {
        return res.status(400).json({ message: 'Ліміт спроб уже вичерпано' });
      }

      const totalExisting = await ExerciseSubmission.countDocuments({
        exerciseId,
        studentId: currentUser._id,
      });

      const clientDuration = Math.max(0, Math.round(Number(req.body?.durationSeconds) || 0));
      const startedAt = new Date(now.getTime() - clientDuration * 1000);

      submission = await ExerciseSubmission.create({
        exerciseId,
        courseId: exercise.courseId,
        studentId: currentUser._id,
        attemptNumber: totalExisting + 1,
        status: 'submitted',
        startedAt,
        submittedAt: now,
        durationSeconds: clientDuration,
        answers: normalizedAnswers,
      });
    } else {
      const elapsedFromServer = Math.max(
        0,
        Math.round((now.getTime() - new Date(submission.startedAt).getTime()) / 1000)
      );
      const clientDuration = Number(req.body?.durationSeconds);
      const finalDuration =
        Number.isFinite(clientDuration) && clientDuration >= 0
          ? Math.min(Math.max(0, Math.round(clientDuration)), Math.max(elapsedFromServer, Math.round(clientDuration)))
          : elapsedFromServer;

      submission.status = 'submitted';
      submission.submittedAt = now;
      submission.durationSeconds = finalDuration;
      submission.answers = normalizedAnswers;
      await submission.save();
    }

    return res.status(200).json({
      submission: formatSubmissionPayload(submission),
    });
  } catch (error) {
    console.error('Помилка здачі практичного завдання:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

function formatExercisePayload(doc) {
  return {
    id: String(doc._id),
    courseId: String(doc.courseId),
    sectionId: String(doc.sectionId),
    kind: 'practice',
    title: doc.title,
    summary: doc.summary || '',
    order: doc.order ?? 1,
    isPublished: Boolean(doc.isPublished),
    dueDate: doc.dueDate ? new Date(doc.dueDate).toISOString() : null,
    maxAttempts: doc.maxAttempts ?? 1,
    timeLimitMinutes: doc.timeLimitMinutes ?? 0,
    tasks: (doc.tasks || []).map((t) => ({
      id: String(t._id),
      order: t.order ?? 0,
      prompt: t.prompt,
      hint: t.hint || '',
      answerType: t.answerType === 'url' ? 'url' : 'text',
      placeholder: t.placeholder || '',
    })),
    blocks: (doc.blocks || []).map((b) => ({
      id: String(b._id),
      order: b.order ?? 0,
      type: b.type,
      title: b.title || '',
      content: b.content || '',
      variant: b.variant || '',
      source: b.source || 'none',
      url: b.url || '',
      embedUrl: b.embedUrl || '',
      table: b.table || { headers: [], rows: [] },
    })),
  };
}

function normalizeBlocksInput(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((blk, idx) => ({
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

function normalizeTasksInput(tasks) {
  if (!Array.isArray(tasks)) return [];
  return tasks
    .map((tsk, idx) => ({
      order: idx,
      prompt: String(tsk.prompt || '').trim(),
      hint: String(tsk.hint || '').trim(),
      answerType: tsk.answerType === 'url' ? 'url' : 'text',
      placeholder: String(tsk.placeholder || '').trim(),
    }))
    .filter((tsk) => tsk.prompt.length > 0);
}

// POST /api/exercises — створити практичне завдання
router.post('/', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const {
      courseId,
      sectionId,
      title,
      summary = '',
      isPublished = true,
      dueDate = null,
      maxAttempts = 1,
      timeLimitMinutes = 0,
      tasks = [],
      blocks = [],
    } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(courseId) ||
      !mongoose.Types.ObjectId.isValid(sectionId)
    ) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу або теми' });
    }

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ message: 'Назва практичного завдання є обовʼязковою' });
    }

    const cleanTasks = normalizeTasksInput(tasks);
    if (cleanTasks.length === 0) {
      return res
        .status(400)
        .json({ message: 'Практичне завдання має містити хоча б одне підзавдання' });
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

    const lastExercise = await CourseExercise.findOne({ courseId, sectionId })
      .sort({ order: -1 })
      .select('order')
      .lean();

    let parsedDueDate = null;
    if (dueDate) {
      const d = new Date(dueDate);
      if (!Number.isNaN(d.getTime())) {
        parsedDueDate = d;
      }
    }

    const createdExercise = await CourseExercise.create({
      courseId,
      sectionId,
      title: cleanTitle,
      summary: String(summary || '').trim(),
      order: (lastExercise?.order || 0) + 1,
      isPublished: Boolean(isPublished),
      dueDate: parsedDueDate,
      maxAttempts: Math.max(0, Number(maxAttempts) || 0),
      timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
      tasks: cleanTasks,
      blocks: normalizeBlocksInput(blocks),
      createdBy: currentUser._id,
    });

    const totalExercisesCount = await CourseExercise.countDocuments({ courseId });
    await Course.findByIdAndUpdate(courseId, {
      $set: { 'data.practiceCount': totalExercisesCount },
    });

    return res.status(201).json({
      exercise: formatExercisePayload(createdExercise),
    });
  } catch (error) {
    console.error('Помилка створення практичного завдання:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/exercises/:exerciseId — отримати практичне завдання
router.get('/:exerciseId', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const exercise = await CourseExercise.findById(exerciseId).lean();
    if (!exercise) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    const role = currentUser.role || 'student';
    const canManage = role === 'admin' || role === 'teacher';
    if (!canManage && !exercise.isPublished) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    return res.status(200).json({
      exercise: formatExercisePayload(exercise),
    });
  } catch (error) {
    console.error('Помилка отримання практичного завдання:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/exercises/:exerciseId — оновити практичне завдання
router.patch('/:exerciseId', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { exerciseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(exerciseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор практичного завдання' });
    }

    const existing = await CourseExercise.findById(exerciseId);
    if (!existing) {
      return res.status(404).json({ message: 'Практичне завдання не знайдено' });
    }

    if (typeof req.body?.title === 'string') {
      const cleanTitle = req.body.title.trim();
      if (!cleanTitle) {
        return res.status(400).json({ message: 'Назва практичного завдання не може бути порожньою' });
      }
      existing.title = cleanTitle;
    }

    if (typeof req.body?.summary === 'string') {
      existing.summary = req.body.summary.trim();
    }

    if (typeof req.body?.isPublished === 'boolean') {
      existing.isPublished = req.body.isPublished;
    }

    if ('dueDate' in (req.body || {})) {
      if (!req.body.dueDate) {
        existing.dueDate = null;
      } else {
        const d = new Date(req.body.dueDate);
        if (!Number.isNaN(d.getTime())) {
          existing.dueDate = d;
        }
      }
    }

    if ('maxAttempts' in (req.body || {})) {
      existing.maxAttempts = Math.max(0, Number(req.body.maxAttempts) || 0);
    }

    if ('timeLimitMinutes' in (req.body || {})) {
      existing.timeLimitMinutes = Math.max(0, Number(req.body.timeLimitMinutes) || 0);
    }

    if (Array.isArray(req.body?.tasks)) {
      const cleanTasks = normalizeTasksInput(req.body.tasks);
      if (cleanTasks.length === 0) {
        return res
          .status(400)
          .json({ message: 'Практичне завдання має містити хоча б одне підзавдання' });
      }
      existing.tasks = cleanTasks;
    }

    if (Array.isArray(req.body?.blocks)) {
      existing.blocks = normalizeBlocksInput(req.body.blocks);
    }

    await existing.save();

    return res.status(200).json({
      exercise: formatExercisePayload(existing),
    });
  } catch (error) {
    console.error('Помилка оновлення практичного завдання:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

export default router;
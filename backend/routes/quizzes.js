import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';
import { Course } from '../models/courses.js';
import { CourseSection } from '../models/courseSections.js';
import { CourseQuiz } from '../models/courseQuizzes.js';
import { QuizAttempt } from '../models/quizAttempts.js';

const router = express.Router();

async function resolveCurrentUser(req, res) {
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

  return currentUser;
}

async function resolveAuthorizedStaff(req, res) {
  const currentUser = await resolveCurrentUser(req, res);
  if (!currentUser) return null;

  const role = currentUser.role || 'student';
  if (role !== 'admin' && role !== 'teacher') {
    res.status(403).json({ message: 'Недостаньо прав для керування тестуванням' });
    return null;
  }

  return currentUser;
}

function normalizeQuestionsInput(rawQuestions) {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions
    .map((q, idx) => {
      const type = q.type || 'single';
      const points = Math.max(0.5, Number(q.points) || 1);
      const options = Array.isArray(q.options)
        ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean)
        : [];
      const matchingPairs = Array.isArray(q.matchingPairs)
        ? q.matchingPairs
            .map((p) => ({
              left: String(p?.left ?? '').trim(),
              right: String(p?.right ?? '').trim(),
            }))
            .filter((p) => p.left || p.right)
        : [];
      const orderedItems = Array.isArray(q.orderedItems)
        ? q.orderedItems.map((it) => String(it ?? '').trim()).filter(Boolean)
        : [];

      return {
        order: idx,
        type,
        prompt: String(q.prompt || '').trim(),
        points,
        options,
        correctOptionIndex: Number(q.correctOptionIndex) || 0,
        correctOptionIndices: Array.isArray(q.correctOptionIndices)
          ? q.correctOptionIndices.map((n) => Number(n)).filter(Number.isInteger)
          : [],
        correctBoolean: Boolean(q.correctBoolean),
        matchingPairs,
        orderedItems,
        blankText: String(q.blankText || '').trim(),
        blankMode: q.blankMode === 'select' ? 'select' : 'input',
        correctBlankAnswer: String(q.correctBlankAnswer || '').trim(),
        correctNumber:
          q.correctNumber === '' || q.correctNumber === null || q.correctNumber === undefined
            ? null
            : Number(q.correctNumber),
        numericTolerance: Math.max(0, Number(q.numericTolerance) || 0),
      };
    })
    .filter((q) => q.prompt.length > 0);
}

function formatQuizPayload(doc) {
  return {
    id: String(doc._id),
    courseId: String(doc.courseId),
    sectionId: String(doc.sectionId),
    kind: 'quiz',
    title: doc.title,
    description: doc.description || '',
    order: doc.order ?? 1,
    isPublished: Boolean(doc.isPublished),
    dueDate: doc.dueDate ? new Date(doc.dueDate).toISOString() : null,
    maxAttempts: doc.maxAttempts ?? 1,
    timeLimitMinutes: doc.timeLimitMinutes ?? 0,
    shuffleOptions: Boolean(doc.shuffleOptions),
    questions: (doc.questions || []).map((q) => ({
      id: String(q._id),
      order: q.order ?? 0,
      type: q.type,
      prompt: q.prompt,
      points: q.points ?? 1,
      options: q.options || [],
      correctOptionIndex: q.correctOptionIndex ?? 0,
      correctOptionIndices: q.correctOptionIndices || [],
      correctBoolean: Boolean(q.correctBoolean),
      matchingPairs: q.matchingPairs || [],
      orderedItems: q.orderedItems || [],
      blankText: q.blankText || '',
      blankMode: q.blankMode || 'input',
      correctBlankAnswer: q.correctBlankAnswer || '',
      correctNumber: q.correctNumber ?? null,
      numericTolerance: q.numericTolerance ?? 0,
    })),
  };
}

function computeGrade12(earnedPoints, totalPoints) {
  if (!totalPoints || totalPoints <= 0) {
    return { grade: 0, formattedGrade: '0 / 12 (0%)' };
  }
  const ratio = Math.max(0, earnedPoints) / totalPoints;
  const pct = Math.round(ratio * 100);
  const raw12 = ratio * 12;
  const grade =
    earnedPoints <= 0 ? 0 : Math.min(12, Math.max(1, Math.round(raw12)));
  return {
    grade,
    formattedGrade: `${grade} / 12 (${pct}%)`,
  };
}

function evaluateQuestionAnswer(question, ans) {
  const maxPoints = Number(question.points) || 1;
  const type = question.type;

  if (type === 'text') {
    return {
      earnedPoints: 0,
      maxPoints,
      needsManualReview: true,
    };
  }

  let isCorrect = false;

  if (type === 'single') {
    isCorrect = Number(ans?.selectedOptionIndex) === Number(question.correctOptionIndex);
  } else if (type === 'multiple') {
    const expected = [...new Set((question.correctOptionIndices || []).map(Number))].sort(
      (a, b) => a - b
    );
    const actual = [...new Set((ans?.selectedOptionIndices || []).map(Number))].sort(
      (a, b) => a - b
    );
    isCorrect =
      expected.length === actual.length &&
      expected.every((val, i) => val === actual[i]);
  } else if (type === 'true_false') {
    isCorrect = Boolean(ans?.booleanAnswer) === Boolean(question.correctBoolean);
  } else if (type === 'matching') {
    const pairs = question.matchingPairs || [];
    const mapAns = ans?.matchingAnswers || {};
    isCorrect =
      pairs.length > 0 &&
      pairs.every((p) => String(mapAns[p.left] ?? '').trim() === String(p.right).trim());
  } else if (type === 'ordering') {
    const expected = question.orderedItems || [];
    const actual = Array.isArray(ans?.orderedAnswers) ? ans.orderedAnswers : [];
    isCorrect =
      expected.length > 0 &&
      expected.length === actual.length &&
      expected.every((val, i) => String(val).trim() === String(actual[i] ?? '').trim());
  } else if (type === 'fill_blank') {
    if (question.blankMode === 'select') {
      const targetOption = (question.options || [])[question.correctOptionIndex] ?? '';
      isCorrect =
        String(ans?.blankAnswer ?? '').trim().toLowerCase() ===
        String(targetOption).trim().toLowerCase();
    } else {
      isCorrect =
        String(ans?.blankAnswer ?? '').trim().toLowerCase() ===
        String(question.correctBlankAnswer ?? '').trim().toLowerCase();
    }
  } else if (type === 'numeric') {
    const numVal = Number(ans?.numericAnswer);
    const targetVal = Number(question.correctNumber);
    const tol = Number(question.numericTolerance) || 0;
    if (
      ans?.numericAnswer !== '' &&
      ans?.numericAnswer !== null &&
      ans?.numericAnswer !== undefined &&
      Number.isFinite(numVal) &&
      Number.isFinite(targetVal)
    ) {
      isCorrect = Math.abs(numVal - targetVal) <= tol;
    }
  }

  return {
    earnedPoints: isCorrect ? maxPoints : 0,
    maxPoints,
    needsManualReview: false,
  };
}

function formatAttemptPayload(doc) {
  return {
    id: String(doc._id),
    quizId: String(doc.quizId),
    courseId: String(doc.courseId),
    studentId: String(doc.studentId),
    attemptNumber: doc.attemptNumber,
    status: doc.status,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    submittedAt: doc.submittedAt ? new Date(doc.submittedAt).toISOString() : null,
    durationSeconds: doc.durationSeconds ?? 0,
    answers: doc.answers || [],
    earnedPoints: doc.earnedPoints ?? 0,
    totalPoints: doc.totalPoints ?? 0,
    grade: doc.grade ?? null,
    formattedGrade: doc.formattedGrade || '',
    teacherComment: doc.teacherComment || '',
    logs: doc.logs || [],
    gradedAt: doc.gradedAt ? new Date(doc.gradedAt).toISOString() : null,
  };
}

// POST /api/quizzes — створити тест
router.post('/', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const {
      courseId,
      sectionId,
      title,
      description = '',
      isPublished = true,
      dueDate = null,
      maxAttempts = 1,
      timeLimitMinutes = 0,
      shuffleOptions = false,
      questions = [],
    } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(courseId) ||
      !mongoose.Types.ObjectId.isValid(sectionId)
    ) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу або теми' });
    }

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ message: 'Назва тесту є обовʼязковою' });
    }

    const cleanQuestions = normalizeQuestionsInput(questions);
    if (cleanQuestions.length === 0) {
      return res.status(400).json({ message: 'Тест має містити хоча б одне питання' });
    }

    const [course, section] = await Promise.all([
      Course.findById(courseId).select('_id').lean(),
      CourseSection.findOne({ _id: sectionId, courseId }).select('_id').lean(),
    ]);

    if (!course) return res.status(404).json({ message: 'Курс не знайдено' });
    if (!section) return res.status(404).json({ message: 'Тему в цьому курсі не знайдено' });

    const lastQuiz = await CourseQuiz.findOne({ courseId, sectionId })
      .sort({ order: -1 })
      .select('order')
      .lean();

    let parsedDueDate = null;
    if (dueDate) {
      const d = new Date(dueDate);
      if (!Number.isNaN(d.getTime())) parsedDueDate = d;
    }

    const createdQuiz = await CourseQuiz.create({
      courseId,
      sectionId,
      title: cleanTitle,
      description: String(description || '').trim(),
      order: (lastQuiz?.order || 0) + 1,
      isPublished: Boolean(isPublished),
      dueDate: parsedDueDate,
      maxAttempts: Math.max(0, Number(maxAttempts) || 0),
      timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
      shuffleOptions: Boolean(shuffleOptions),
      questions: cleanQuestions,
      createdBy: currentUser._id,
    });

    return res.status(201).json({
      quiz: formatQuizPayload(createdQuiz),
    });
  } catch (error) {
    console.error('Помилка створення тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/quizzes/:quizId/my-attempts
router.get('/:quizId/my-attempts', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор тесту' });
    }

    const attempts = await QuizAttempt.find({
      quizId,
      studentId: currentUser._id,
    })
      .sort({ attemptNumber: -1 })
      .lean();

    const formatted = attempts.map(formatAttemptPayload);
    const activeAttempt = formatted.find((a) => a.status === 'in_progress') || null;
    const completedAttemptsCount = formatted.filter((a) => a.status !== 'in_progress').length;

    return res.status(200).json({
      attempts: formatted,
      activeAttempt,
      completedAttemptsCount,
    });
  } catch (error) {
    console.error('Помилка отримання спроб тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// POST /api/quizzes/:quizId/start
router.post('/:quizId/start', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор тесту' });
    }

    const quiz = await CourseQuiz.findById(quizId).lean();
    if (!quiz) {
      return res.status(404).json({ message: 'Тест не знайдено' });
    }

    const existingActive = await QuizAttempt.findOne({
      quizId,
      studentId: currentUser._id,
      status: 'in_progress',
    }).lean();

    if (existingActive) {
      return res.status(200).json({
        attempt: formatAttemptPayload(existingActive),
        resumed: true,
      });
    }

    const finishedCount = await QuizAttempt.countDocuments({
      quizId,
      studentId: currentUser._id,
      status: { $ne: 'in_progress' },
    });

    const maxAttempts = Number(quiz.maxAttempts) || 0;
    if (maxAttempts > 0 && finishedCount >= maxAttempts) {
      return res.status(400).json({ message: `Вичерпано ліміт спроб (${maxAttempts})` });
    }

    const totalExisting = await QuizAttempt.countDocuments({
      quizId,
      studentId: currentUser._id,
    });

    const createdAttempt = await QuizAttempt.create({
      quizId,
      courseId: quiz.courseId,
      studentId: currentUser._id,
      attemptNumber: totalExisting + 1,
      status: 'in_progress',
      startedAt: new Date(),
      logs: [
        {
          timestamp: new Date(),
          eventType: 'start',
          questionIndex: 0,
          details: 'Розпочато проходження тесту',
        },
      ],
    });

    return res.status(201).json({
      attempt: formatAttemptPayload(createdAttempt),
      resumed: false,
    });
  } catch (error) {
    console.error('Помилка старту тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// POST /api/quizzes/:quizId/submit
router.post('/:quizId/submit', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор тесту' });
    }

    const quiz = await CourseQuiz.findById(quizId).lean();
    if (!quiz) {
      return res.status(404).json({ message: 'Тест не знайдено' });
    }

    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const incomingLogs = Array.isArray(req.body?.logs) ? req.body.logs : [];

    let totalPoints = 0;
    let earnedPoints = 0;
    let hasManualQuestion = false;

    const evaluatedAnswers = (quiz.questions || []).map((q) => {
      const qIdStr = String(q._id);
      const found = rawAnswers.find((a) => String(a.questionId) === qIdStr) || {};
      const evalRes = evaluateQuestionAnswer(q, found);

      totalPoints += evalRes.maxPoints;
      earnedPoints += evalRes.earnedPoints;
      if (evalRes.needsManualReview) {
        hasManualQuestion = true;
      }

      return {
        questionId: q._id,
        type: q.type,
        textAnswer: String(found.textAnswer ?? ''),
        selectedOptionIndex:
          found.selectedOptionIndex === null || found.selectedOptionIndex === undefined
            ? null
            : Number(found.selectedOptionIndex),
        selectedOptionIndices: Array.isArray(found.selectedOptionIndices)
          ? found.selectedOptionIndices.map(Number)
          : [],
        booleanAnswer:
          found.booleanAnswer === null || found.booleanAnswer === undefined
            ? null
            : Boolean(found.booleanAnswer),
        matchingAnswers:
          found.matchingAnswers && typeof found.matchingAnswers === 'object'
            ? found.matchingAnswers
            : {},
        orderedAnswers: Array.isArray(found.orderedAnswers) ? found.orderedAnswers : [],
        blankAnswer: String(found.blankAnswer ?? ''),
        numericAnswer:
          found.numericAnswer === '' ||
          found.numericAnswer === null ||
          found.numericAnswer === undefined
            ? null
            : Number(found.numericAnswer),
        earnedPoints: evalRes.earnedPoints,
        maxPoints: evalRes.maxPoints,
        needsManualReview: evalRes.needsManualReview,
        timeSpentSeconds: Math.max(0, Math.round(Number(found.timeSpentSeconds) || 0)),
        answerChangesCount: Math.max(0, Math.round(Number(found.answerChangesCount) || 0)),
      };
    });

    const now = new Date();
    const clientDuration = Math.max(0, Math.round(Number(req.body?.durationSeconds) || 0));
    const finalStatus = hasManualQuestion ? 'pending_review' : 'graded';
    const gradeCalc = hasManualQuestion
      ? { grade: null, formattedGrade: 'Очікує перевірки викладача' }
      : computeGrade12(earnedPoints, totalPoints);

    let attempt = await QuizAttempt.findOne({
      quizId,
      studentId: currentUser._id,
      status: 'in_progress',
    });

    const normalizedLogs = [
      ...incomingLogs.map((l) => ({
        timestamp: l?.timestamp ? new Date(l.timestamp) : now,
        eventType: l?.eventType || 'answer_changed',
        questionIndex: Number(l?.questionIndex) || 0,
        details: String(l?.details || '').trim(),
      })),
      {
        timestamp: now,
        eventType: 'submit',
        questionIndex: Math.max(0, (quiz.questions || []).length - 1),
        details: 'Тест завершено та відправлено',
      },
    ];

    if (!attempt) {
      const totalExisting = await QuizAttempt.countDocuments({
        quizId,
        studentId: currentUser._id,
      });

      attempt = await QuizAttempt.create({
        quizId,
        courseId: quiz.courseId,
        studentId: currentUser._id,
        attemptNumber: totalExisting + 1,
        status: finalStatus,
        startedAt: new Date(now.getTime() - clientDuration * 1000),
        submittedAt: now,
        durationSeconds: clientDuration,
        answers: evaluatedAnswers,
        earnedPoints,
        totalPoints,
        grade: gradeCalc.grade,
        formattedGrade: gradeCalc.formattedGrade,
        logs: normalizedLogs,
      });
    } else {
      const serverElapsed = Math.max(
        0,
        Math.round((now.getTime() - new Date(attempt.startedAt).getTime()) / 1000)
      );
      attempt.status = finalStatus;
      attempt.submittedAt = now;
      attempt.durationSeconds =
        clientDuration > 0 ? Math.min(clientDuration, Math.max(serverElapsed, clientDuration)) : serverElapsed;
      attempt.answers = evaluatedAnswers;
      attempt.earnedPoints = earnedPoints;
      attempt.totalPoints = totalPoints;
      attempt.grade = gradeCalc.grade;
      attempt.formattedGrade = gradeCalc.formattedGrade;
      attempt.logs = [...(attempt.logs || []), ...normalizedLogs];
      await attempt.save();
    }

    return res.status(200).json({
      attempt: formatAttemptPayload(attempt),
    });
  } catch (error) {
    console.error('Помилка здачі тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/quizzes/:quizId/attempts — для викладача / адміна
router.get('/:quizId/attempts', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор тесту' });
    }

    const quiz = await CourseQuiz.findById(quizId).lean();
    if (!quiz) {
      return res.status(404).json({ message: 'Тест не знайдено' });
    }

    const rawAttempts = await QuizAttempt.find({
      quizId,
      status: { $ne: 'in_progress' },
    })
      .sort({ submittedAt: -1, attemptNumber: -1 })
      .lean();

    const studentIds = [...new Set(rawAttempts.map((a) => String(a.studentId)))];
    const students =
      studentIds.length > 0
        ? await User.find({ _id: { $in: studentIds } })
            .select('firstName lastName fullName name email login username')
            .lean()
        : [];

    const studentById = new Map(students.map((st) => [String(st._id), st]));
    const questionById = new Map((quiz.questions || []).map((q) => [String(q._id), q]));

    const attempts = rawAttempts.map((att) => {
      const st = studentById.get(String(att.studentId));
      const studentName =
        st?.fullName ||
        [st?.lastName, st?.firstName].filter(Boolean).join(' ') ||
        st?.name ||
        st?.login ||
        st?.username ||
        st?.email ||
        `Учень (${String(att.studentId).slice(-6)})`;

      return {
        ...formatAttemptPayload(att),
        studentName,
        answers: (att.answers || []).map((ans) => {
          const qMeta = questionById.get(String(ans.questionId));
          return {
            ...ans,
            questionId: String(ans.questionId),
            prompt: qMeta?.prompt || 'Питання',
            options: qMeta?.options || [],
            matchingPairs: qMeta?.matchingPairs || [],
            orderedItems: qMeta?.orderedItems || [],
            blankText: qMeta?.blankText || '',
            correctBoolean: qMeta?.correctBoolean,
            correctNumber: qMeta?.correctNumber,
          };
        }),
      };
    });

    return res.status(200).json({
      quiz: formatQuizPayload(quiz),
      attempts,
    });
  } catch (error) {
    console.error('Помилка отримання спроб для перевірки:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/quizzes/:quizId — оновити існуючий тест та його питання
router.patch('/:quizId', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор тесту' });
    }

    const quiz = await CourseQuiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: 'Тест не знайдено' });
    }

    if (typeof req.body?.title === 'string') {
      const cleanTitle = req.body.title.trim();
      if (!cleanTitle) {
        return res.status(400).json({ message: 'Назва тесту є обовʼязковою' });
      }
      quiz.title = cleanTitle;
    }

    if (typeof req.body?.description === 'string') {
      quiz.description = req.body.description.trim();
    }

    if (typeof req.body?.isPublished === 'boolean') {
      quiz.isPublished = req.body.isPublished;
    }

    if ('dueDate' in (req.body || {})) {
      if (!req.body.dueDate) {
        quiz.dueDate = null;
      } else {
        const d = new Date(req.body.dueDate);
        if (!Number.isNaN(d.getTime())) quiz.dueDate = d;
      }
    }

    if ('maxAttempts' in (req.body || {})) {
      quiz.maxAttempts = Math.max(0, Number(req.body.maxAttempts) || 0);
    }

    if ('timeLimitMinutes' in (req.body || {})) {
      quiz.timeLimitMinutes = Math.max(0, Number(req.body.timeLimitMinutes) || 0);
    }

    if (typeof req.body?.shuffleOptions === 'boolean') {
      quiz.shuffleOptions = req.body.shuffleOptions;
    }

    if (Array.isArray(req.body?.questions)) {
      const cleanQuestions = normalizeQuestionsInput(req.body.questions);
      if (cleanQuestions.length === 0) {
        return res
          .status(400)
          .json({ message: 'Тест має містити хоча б одне питання' });
      }
      quiz.questions = cleanQuestions;
    }

    await quiz.save();

    return res.status(200).json({
      quiz: formatQuizPayload(quiz),
    });
  } catch (error) {
    console.error('Помилка оновлення тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/quizzes/attempts/:attemptId/grade — виставити/оновити оцінку (1..12)
router.patch('/attempts/:attemptId/grade', async (req, res) => {
  try {
    const currentUser = await resolveAuthorizedStaff(req, res);
    if (!currentUser) return;

    const { attemptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор спроби' });
    }

    const attempt = await QuizAttempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ message: 'Спробу не знайдено' });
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
      return res.status(400).json({ message: 'Оцінка має бути від 1 до 12' });
    }

    const roundedGrade = numericGrade !== null ? Math.round(numericGrade) : null;
    const pct =
      attempt.totalPoints > 0
        ? Math.round((Math.max(0, attempt.earnedPoints) / attempt.totalPoints) * 100)
        : 0;

    attempt.grade = roundedGrade;
    attempt.formattedGrade =
      roundedGrade !== null
        ? `${roundedGrade} / 12 (${pct}%, ${attempt.earnedPoints}/${attempt.totalPoints} б.)`
        : '';
    if (typeof req.body?.teacherComment === 'string') {
      attempt.teacherComment = req.body.teacherComment.trim();
    }
    attempt.status = 'graded';
    attempt.gradedAt = new Date();
    attempt.gradedBy = currentUser._id;

    await attempt.save();

    return res.status(200).json({
      attempt: formatAttemptPayload(attempt),
    });
  } catch (error) {
    console.error('Помилка оцінювання тесту:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

export default router;
import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';
import { Course } from '../models/courses.js';
import { CourseSection } from '../models/courseSections.js';
import { CourseExercise } from '../models/courseExercises.js';
import { ExerciseSubmission } from '../models/exerciseSubmissions.js';
import { CourseQuiz } from '../models/courseQuizzes.js';
import { QuizAttempt } from '../models/quizAttempts.js';
import { CourseAttendance } from '../models/courseAttendance.js';

const router = express.Router();

async function resolveCurrentUser(req, res) {
  const token = req.cookies?.lms_token;
  if (!token) {
    res.status(401).json({ message: 'Необхідна авторизація' });
    return null;
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const currentUser = await User.findById(decoded.userId || decoded.id)
    .select('role isActive childrenIds firstName lastName middleName')
    .lean();

  if (!currentUser || currentUser.isActive === false) {
    res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    return null;
  }

  return currentUser;
}

function formatStudentName(u) {
  const parts = [u.lastName, u.firstName, u.middleName]
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  return (
    parts.join(' ') ||
    u.fullName ||
    u.name ||
    u.login ||
    u.email ||
    `Учень (${String(u._id).slice(-6)})`
  );
}

function formatLastNameFirst(u) {
  const last = String(u.lastName || '').trim();
  const first = String(u.firstName || '').trim();
  const middle = String(u.middleName || '').trim();
  if (last) {
    return [last, first, middle].filter(Boolean).join(' ');
  }
  return formatStudentName(u);
}

function toDateKey(rawDate) {
  const d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function loadCourseStudentsAndAttendance(courseId) {
  const course = await Course.findById(courseId).lean();
  if (!course) return { course: null, students: [], sessions: [] };

  const [memberUsers, attendanceDocs] = await Promise.all([
    User.find({
      _id: { $in: course.memberIds || [] },
      role: 'student',
    })
      .select('firstName middleName lastName email login classId')
      .sort({ lastName: 1, firstName: 1 })
      .lean(),
    CourseAttendance.find({ courseId })
      .sort({ dateKey: -1, recordedAt: -1 })
      .lean(),
  ]);

  const students = memberUsers.map((st) => ({
    id: String(st._id),
    lastName: String(st.lastName || '').trim(),
    fullName: formatLastNameFirst(st),
    email: st.email || '',
  }));

  const sessions = attendanceDocs.map((doc) => {
    const mapByStudent = new Map(
      (doc.records || []).map((r) => [String(r.studentId), Boolean(r.present)])
    );
    const recordsObj = {};
    for (const st of students) {
      recordsObj[st.id] = mapByStudent.get(st.id) || false;
    }
    return {
      id: String(doc._id),
      dateKey: doc.dateKey,
      recordedAt: doc.recordedAt ? new Date(doc.recordedAt).toISOString() : null,
      records: recordsObj,
    };
  });

  return { course, students, sessions };
}

// Вибираємо найкращу/останню спробу учня по роботі:
// пріоритет: оцінена (graded) або здана/на перевірці (submitted / pending_review), інакше остання за attemptNumber
function pickBestRecord(records) {
  if (!Array.isArray(records) || records.length === 0) return null;

  const sorted = [...records].sort((a, b) => {
    const aDone = a.status !== 'in_progress' ? 1 : 0;
    const bDone = b.status !== 'in_progress' ? 1 : 0;
    if (aDone !== bDone) return bDone - aDone;

    const aGraded = a.status === 'graded' ? 1 : 0;
    const bGraded = b.status === 'graded' ? 1 : 0;
    if (aGraded !== bGraded) return bGraded - aGraded;

    return (b.attemptNumber || 0) - (a.attemptNumber || 0);
  });

  return sorted[0];
}

// GET /api/journal/course/:courseId
router.get('/course/:courseId', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу' });
    }

    const role = currentUser.role || 'student';
    const isStaff = role === 'admin' || role === 'teacher';

    const course = await Course.findById(courseId).lean();
    if (!course) {
      return res.status(404).json({ message: 'Курс не знайдено' });
    }

    const isCourseTeacher = (course.teacherIds || []).some(
      (id) => String(id) === String(currentUser._id)
    );
    if (!isStaff || (role === 'teacher' && !isCourseTeacher)) {
      return res.status(403).json({ message: 'Недостаньо прав для перегляду журналу курсу' });
    }

    const [sections, exercises, quizzes, memberUsers, attendanceData] = await Promise.all([
      CourseSection.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
      CourseExercise.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
      CourseQuiz.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
      User.find({
        _id: { $in: course.memberIds || [] },
        role: 'student',
      })
        .select('firstName middleName lastName email login classId')
        .sort({ lastName: 1, firstName: 1 })
        .lean(),
      loadCourseStudentsAndAttendance(courseId),
    ]);

    const sectionOrderMap = new Map();
    const sectionTitleMap = new Map();
    sections.forEach((sec, idx) => {
      const key = String(sec._id);
      sectionOrderMap.set(key, sec.order ?? idx + 1);
      sectionTitleMap.set(key, sec.title || `Тема ${idx + 1}`);
    });

    const works = [
      ...exercises.map((ex) => ({
        id: String(ex._id),
        kind: 'practice',
        title: ex.title,
        sectionId: String(ex.sectionId),
        sectionTitle: sectionTitleMap.get(String(ex.sectionId)) || '',
        sectionOrder: sectionOrderMap.get(String(ex.sectionId)) ?? 999,
        order: ex.order ?? 1,
        dueDate: ex.dueDate ? new Date(ex.dueDate).toISOString() : null,
        isPublished: Boolean(ex.isPublished),
      })),
      ...quizzes.map((qz) => ({
        id: String(qz._id),
        kind: 'quiz',
        title: qz.title,
        sectionId: String(qz.sectionId),
        sectionTitle: sectionTitleMap.get(String(qz.sectionId)) || '',
        sectionOrder: sectionOrderMap.get(String(qz.sectionId)) ?? 999,
        order: qz.order ?? 1,
        dueDate: qz.dueDate ? new Date(qz.dueDate).toISOString() : null,
        isPublished: Boolean(qz.isPublished),
      })),
    ].sort((a, b) => {
      if (a.sectionOrder !== b.sectionOrder) return a.sectionOrder - b.sectionOrder;
      if (a.order !== b.order) return a.order - b.order;
      return a.title.localeCompare(b.title, 'uk');
    });

    const studentIds = memberUsers.map((u) => u._id);

    const [submissions, attempts] =
      studentIds.length > 0 && works.length > 0
        ? await Promise.all([
            ExerciseSubmission.find({
              courseId,
              studentId: { $in: studentIds },
            }).lean(),
            QuizAttempt.find({
              courseId,
              studentId: { $in: studentIds },
            }).lean(),
          ])
        : [[], []];

    const subGrouped = new Map();
    for (const sub of submissions) {
      const key = `${String(sub.studentId)}::${String(sub.exerciseId)}`;
      if (!subGrouped.has(key)) subGrouped.set(key, []);
      subGrouped.get(key).push(sub);
    }

    const attGrouped = new Map();
    for (const att of attempts) {
      const key = `${String(att.studentId)}::${String(att.quizId)}`;
      if (!attGrouped.has(key)) attGrouped.set(key, []);
      attGrouped.get(key).push(att);
    }

    const cells = {};
    const students = memberUsers.map((st) => {
      const stId = String(st._id);
      cells[stId] = {};

      const numericGrades = [];
      let gradedCount = 0;

      for (const w of works) {
        const key = `${stId}::${w.id}`;
        if (w.kind === 'practice') {
          const best = pickBestRecord(subGrouped.get(key));
          if (!best) {
            cells[stId][w.id] = {
              state: 'not_started',
              recordId: null,
              attemptNumber: 0,
              grade: null,
              formattedGrade: '',
              teacherComment: '',
              submittedAt: null,
            };
          } else {
            const isGraded = best.status === 'graded' && best.grade !== null && best.grade !== undefined;
            if (isGraded) {
              gradedCount += 1;
              numericGrades.push(Number(best.grade));
            }
            cells[stId][w.id] = {
              state: isGraded
                ? 'graded'
                : best.status === 'in_progress'
                  ? 'in_progress'
                  : 'pending_review',
              recordId: String(best._id),
              attemptNumber: best.attemptNumber || 1,
              grade: best.grade ?? null,
              formattedGrade: best.grade !== null && best.grade !== undefined ? String(best.grade) : '',
              teacherComment: best.teacherComment || '',
              submittedAt: best.submittedAt ? new Date(best.submittedAt).toISOString() : null,
            };
          }
        } else {
          const best = pickBestRecord(attGrouped.get(key));
          if (!best) {
            cells[stId][w.id] = {
              state: 'not_started',
              recordId: null,
              attemptNumber: 0,
              grade: null,
              formattedGrade: '',
              earnedPoints: null,
              totalPoints: null,
              teacherComment: '',
              submittedAt: null,
            };
          } else {
            const isGraded = best.status === 'graded' && best.grade !== null && best.grade !== undefined;
            if (isGraded) {
              gradedCount += 1;
              numericGrades.push(Number(best.grade));
            }
            cells[stId][w.id] = {
              state: isGraded
                ? 'graded'
                : best.status === 'in_progress'
                  ? 'in_progress'
                  : 'pending_review',
              recordId: String(best._id),
              attemptNumber: best.attemptNumber || 1,
              grade: best.grade ?? null,
              formattedGrade:
                best.formattedGrade ||
                (best.grade !== null && best.grade !== undefined ? String(best.grade) : ''),
              earnedPoints: best.earnedPoints ?? null,
              totalPoints: best.totalPoints ?? null,
              teacherComment: best.teacherComment || '',
              submittedAt: best.submittedAt ? new Date(best.submittedAt).toISOString() : null,
            };
          }
        }
      }

      const avgGrade =
        numericGrades.length > 0
          ? Number(
              (
                numericGrades.reduce((sum, n) => sum + n, 0) / numericGrades.length
              ).toFixed(1)
            )
          : null;

      return {
        id: stId,
        fullName: formatStudentName(st),
        email: st.email || '',
        gradedCount,
        totalWorks: works.length,
        avgGrade,
      };
    });

    return res.status(200).json({
      course: {
        id: String(course._id),
        title: course.title,
        type: course.type,
      },
      works,
      students,
      cells,
      attendanceSessions: attendanceData.sessions || [],
    });
  } catch (error) {
    console.error('Помилка завантаження журналу курсу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/journal/course/:courseId/attendance
router.get('/course/:courseId/attendance', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу' });
    }

    const role = currentUser.role || 'student';
    const isStaff = role === 'admin' || role === 'teacher';
    const { course, students, sessions } = await loadCourseStudentsAndAttendance(courseId);

    if (!course) return res.status(404).json({ message: 'Курс не знайдено' });

    const isCourseTeacher = (course.teacherIds || []).some(
      (id) => String(id) === String(currentUser._id)
    );
    if (!isStaff || (role === 'teacher' && !isCourseTeacher)) {
      return res.status(403).json({ message: 'Недостаньо прав для роботи з присутністю' });
    }

    return res.status(200).json({ students, sessions });
  } catch (error) {
    console.error('Помилка отримання присутності:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// POST /api/journal/course/:courseId/attendance — створити відмітку на дату
router.post('/course/:courseId/attendance', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу' });
    }

    const role = currentUser.role || 'student';
    const isStaff = role === 'admin' || role === 'teacher';
    const course = await Course.findById(courseId).lean();
    if (!course) return res.status(404).json({ message: 'Курс не знайдено' });

    const isCourseTeacher = (course.teacherIds || []).some(
      (id) => String(id) === String(currentUser._id)
    );
    if (!isStaff || (role === 'teacher' && !isCourseTeacher)) {
      return res.status(403).json({ message: 'Недостаньо прав для відмічення присутності' });
    }

    const dateKey = toDateKey(req.body?.date);
    if (!dateKey) {
      return res.status(400).json({ message: 'Вкажіть коректну дату' });
    }

    const presentSet = new Set(
      Array.isArray(req.body?.presentStudentIds)
        ? req.body.presentStudentIds.map(String)
        : []
    );

    const studentUsers = await User.find({
      _id: { $in: course.memberIds || [] },
      role: 'student',
    })
      .select('_id')
      .lean();

    const records = studentUsers.map((st) => ({
      studentId: st._id,
      present: presentSet.has(String(st._id)),
    }));

    const existing = await CourseAttendance.findOne({ courseId, dateKey });
    if (existing) {
      return res.status(409).json({
        message: `Відмітка за дату ${dateKey} уже існує. Використайте редагування.`,
      });
    }

    const now = new Date();
    const created = await CourseAttendance.create({
      courseId,
      dateKey,
      recordedAt: now,
      records,
      createdBy: currentUser._id,
      updatedBy: currentUser._id,
    });

    const reloaded = await loadCourseStudentsAndAttendance(courseId);
    return res.status(201).json({
      sessionId: String(created._id),
      dateKey,
      students: reloaded.students,
      sessions: reloaded.sessions,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Запис за цю дату вже створено' });
    }
    console.error('Помилка створення відмітки присутності:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/journal/course/:courseId/attendance/:dateKey — оновити відмітку за датою
router.patch('/course/:courseId/attendance/:dateKey', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const { courseId, dateKey } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор курсу' });
    }

    const role = currentUser.role || 'student';
    const isStaff = role === 'admin' || role === 'teacher';
    const course = await Course.findById(courseId).lean();
    if (!course) return res.status(404).json({ message: 'Курс не знайдено' });

    const isCourseTeacher = (course.teacherIds || []).some(
      (id) => String(id) === String(currentUser._id)
    );
    if (!isStaff || (role === 'teacher' && !isCourseTeacher)) {
      return res.status(403).json({ message: 'Недостаньо прав для редагування присутності' });
    }

    const doc = await CourseAttendance.findOne({ courseId, dateKey });
    if (!doc) {
      return res.status(404).json({ message: 'Запис присутності за вказану дату не знайдено' });
    }

    const presentSet = new Set(
      Array.isArray(req.body?.presentStudentIds)
        ? req.body.presentStudentIds.map(String)
        : []
    );

    const studentUsers = await User.find({
      _id: { $in: course.memberIds || [] },
      role: 'student',
    })
      .select('_id')
      .lean();

    doc.records = studentUsers.map((st) => ({
      studentId: st._id,
      present: presentSet.has(String(st._id)),
    }));
    doc.updatedBy = currentUser._id;
    await doc.save();

    const reloaded = await loadCourseStudentsAndAttendance(courseId);
    return res.status(200).json({
      dateKey,
      students: reloaded.students,
      sessions: reloaded.sessions,
    });
  } catch (error) {
    console.error('Помилка оновлення присутності:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/journal/global-stub — заглушка під майбутній загальний журнал
router.get('/global-stub', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    return res.status(200).json({
      stub: true,
      message: 'Заглушка загального журналу (буде розширено окремо)',
      role: currentUser.role || 'student',
      items: [],
    });
  } catch (error) {
    console.error('Помилка заглушки загального журналу:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/journal/overview — універсальний зведений ендпоінт під майбутній загальний журнал
router.get('/overview', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const role = currentUser.role || 'student';
    let courseFilter = {};

    if (role === 'teacher') {
      courseFilter = { teacherIds: currentUser._id };
    } else if (role === 'student') {
      courseFilter = { memberIds: currentUser._id, isPublished: true };
    } else if (role === 'parent') {
      const childrenIds = currentUser.childrenIds || [];
      courseFilter = { memberIds: { $in: childrenIds }, isPublished: true };
    }

    const courses = await Course.find(courseFilter)
      .sort({ title: 1 })
      .select('title type theme icon memberIds teacherIds')
      .lean();

    const courseIds = courses.map((c) => c._id);
    const [exercises, quizzes, submissions, attempts] =
      courseIds.length > 0
        ? await Promise.all([
            CourseExercise.find({ courseId: { $in: courseIds } })
              .select('_id courseId title')
              .lean(),
            CourseQuiz.find({ courseId: { $in: courseIds } })
              .select('_id courseId title')
              .lean(),
            ExerciseSubmission.find({
              courseId: { $in: courseIds },
              status: 'graded',
              grade: { $ne: null },
            })
              .select('courseId studentId grade')
              .lean(),
            QuizAttempt.find({
              courseId: { $in: courseIds },
              status: 'graded',
              grade: { $ne: null },
            })
              .select('courseId studentId grade')
              .lean(),
          ])
        : [[], [], [], []];

    const items = courses.map((c) => {
      const cId = String(c._id);
      const worksCount =
        exercises.filter((e) => String(e.courseId) === cId).length +
        quizzes.filter((q) => String(q.courseId) === cId).length;

      const grades = [
        ...submissions
          .filter((s) => String(s.courseId) === cId)
          .map((s) => Number(s.grade)),
        ...attempts
          .filter((a) => String(a.courseId) === cId)
          .map((a) => Number(a.grade)),
      ].filter(Number.isFinite);

      const avgGrade =
        grades.length > 0
          ? Number((grades.reduce((acc, n) => acc + n, 0) / grades.length).toFixed(1))
          : null;

      return {
        courseId: cId,
        title: c.title,
        type: c.type,
        studentsCount: (c.memberIds || []).length,
        worksCount,
        gradedRecordsCount: grades.length,
        avgGrade,
      };
    });

    return res.status(200).json({ role, courses: items });
  } catch (error) {
    console.error('Помилка завантаження загального журналу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/journal/board?courseId=... — єдиний ендпоінт повноцінного журналу для вчителя та учня
router.get('/board', async (req, res) => {
  try {
    const currentUser = await resolveCurrentUser(req, res);
    if (!currentUser) return;

    const role = currentUser.role || 'student';
    const isStaff = role === 'admin' || role === 'teacher';

    // Для вчителя / адміна: список доступних курсів/дисциплін
    if (isStaff) {
      const courseFilter =
        role === 'teacher' ? { teacherIds: currentUser._id } : {};

      const availableCourses = await Course.find(courseFilter)
        .sort({ title: 1 })
        .select('title type theme icon classLabel memberIds')
        .lean();

      const courseOptions = availableCourses.map((c) => ({
        id: String(c._id),
        title: c.classLabel ? `${c.title} ${c.classLabel}` : c.title,
        rawTitle: c.title,
        type: c.type,
        studentsCount: (c.memberIds || []).length,
      }));

      if (courseOptions.length === 0) {
        return res.status(200).json({
          role: 'teacher',
          courses: [],
          selectedCourseId: null,
          works: [],
          students: [],
          cells: {},
          attendanceSessions: [],
        });
      }

      const requestedCourseId = String(req.query?.courseId || '');
      const selectedCourse =
        courseOptions.find((c) => c.id === requestedCourseId) || courseOptions[0];
      const courseId = selectedCourse.id;

      const [sections, exercises, quizzes, memberUsers, attendanceData] = await Promise.all([
        CourseSection.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
        CourseExercise.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
        CourseQuiz.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
        User.find({
          _id: {
            $in:
              (
                availableCourses.find((c) => String(c._id) === courseId)?.memberIds || []
              ),
          },
          role: 'student',
        })
          .select('firstName middleName lastName email login classId')
          .sort({ lastName: 1, firstName: 1 })
          .lean(),
        loadCourseStudentsAndAttendance(courseId),
      ]);

      const sectionOrderMap = new Map();
      const sectionTitleMap = new Map();
      sections.forEach((sec, idx) => {
        const key = String(sec._id);
        sectionOrderMap.set(key, sec.order ?? idx + 1);
        sectionTitleMap.set(key, sec.title || `Тема ${idx + 1}`);
      });

      const works = [
        ...exercises.map((ex) => ({
          id: String(ex._id),
          kind: 'practice',
          title: ex.title,
          courseId,
          courseTitle: selectedCourse.title,
          sectionId: String(ex.sectionId),
          sectionTitle: sectionTitleMap.get(String(ex.sectionId)) || '',
          sectionOrder: sectionOrderMap.get(String(ex.sectionId)) ?? 999,
          order: ex.order ?? 1,
        })),
        ...quizzes.map((qz) => ({
          id: String(qz._id),
          kind: 'quiz',
          title: qz.title,
          courseId,
          courseTitle: selectedCourse.title,
          sectionId: String(qz.sectionId),
          sectionTitle: sectionTitleMap.get(String(qz.sectionId)) || '',
          sectionOrder: sectionOrderMap.get(String(qz.sectionId)) ?? 999,
          order: qz.order ?? 1,
        })),
      ].sort((a, b) => {
        if (a.sectionOrder !== b.sectionOrder) return a.sectionOrder - b.sectionOrder;
        if (a.order !== b.order) return a.order - b.order;
        return a.title.localeCompare(b.title, 'uk');
      });

      const studentIds = memberUsers.map((u) => u._id);
      const [submissions, attempts] =
        studentIds.length > 0 && works.length > 0
          ? await Promise.all([
              ExerciseSubmission.find({
                courseId,
                studentId: { $in: studentIds },
              }).lean(),
              QuizAttempt.find({
                courseId,
                studentId: { $in: studentIds },
              }).lean(),
            ])
          : [[], []];

      const subGrouped = new Map();
      for (const sub of submissions) {
        const key = `${String(sub.studentId)}::${String(sub.exerciseId)}`;
        if (!subGrouped.has(key)) subGrouped.set(key, []);
        subGrouped.get(key).push(sub);
      }

      const attGrouped = new Map();
      for (const att of attempts) {
        const key = `${String(att.studentId)}::${String(att.quizId)}`;
        if (!attGrouped.has(key)) attGrouped.set(key, []);
        attGrouped.get(key).push(att);
      }

      const cells = {};
      const students = memberUsers.map((st) => {
        const stId = String(st._id);
        cells[stId] = {};
        const numericGrades = [];
        let gradedCount = 0;

        for (const w of works) {
          const key = `${stId}::${w.id}`;
          if (w.kind === 'practice') {
            const best = pickBestRecord(subGrouped.get(key));
            if (!best) {
              cells[stId][w.id] = { state: 'not_started', recordId: null, grade: null };
            } else {
              const isGraded =
                best.status === 'graded' && best.grade !== null && best.grade !== undefined;
              if (isGraded) {
                gradedCount += 1;
                numericGrades.push(Number(best.grade));
              }
              cells[stId][w.id] = {
                state: isGraded
                  ? 'graded'
                  : best.status === 'in_progress'
                    ? 'in_progress'
                    : 'pending_review',
                recordId: String(best._id),
                grade: best.grade ?? null,
                formattedGrade:
                  best.grade !== null && best.grade !== undefined ? String(best.grade) : '',
                teacherComment: best.teacherComment || '',
              };
            }
          } else {
            const best = pickBestRecord(attGrouped.get(key));
            if (!best) {
              cells[stId][w.id] = { state: 'not_started', recordId: null, grade: null };
            } else {
              const isGraded =
                best.status === 'graded' && best.grade !== null && best.grade !== undefined;
              if (isGraded) {
                gradedCount += 1;
                numericGrades.push(Number(best.grade));
              }
              cells[stId][w.id] = {
                state: isGraded
                  ? 'graded'
                  : best.status === 'in_progress'
                    ? 'in_progress'
                    : 'pending_review',
                recordId: String(best._id),
                grade: best.grade ?? null,
                formattedGrade:
                  best.formattedGrade ||
                  (best.grade !== null && best.grade !== undefined ? String(best.grade) : ''),
                teacherComment: best.teacherComment || '',
              };
            }
          }
        }

        const avgGrade =
          numericGrades.length > 0
            ? Number(
                (numericGrades.reduce((s, n) => s + n, 0) / numericGrades.length).toFixed(1)
              )
            : null;

        return {
          id: stId,
          fullName: formatLastNameFirst(st),
          email: st.email || '',
          gradedCount,
          totalWorks: works.length,
          avgGrade,
        };
      });

      return res.status(200).json({
        role: 'teacher',
        courses: courseOptions,
        selectedCourseId: courseId,
        works,
        students,
        cells,
        attendanceSessions: attendanceData.sessions || [],
      });
    }

    // Для учня (або батька)
    const targetStudentId =
      role === 'parent' && Array.isArray(currentUser.childrenIds) && currentUser.childrenIds.length > 0
        ? currentUser.childrenIds[0]
        : currentUser._id;

    const studentCourses = await Course.find({
      memberIds: targetStudentId,
      isPublished: true,
    })
      .sort({ title: 1 })
      .select('title type theme icon')
      .lean();

    const courseOptions = studentCourses.map((c) => ({
      id: String(c._id),
      title: c.title,
      type: c.type,
    }));

    const requestedCourseId = String(req.query?.courseId || 'all');
    const activeCourses =
      requestedCourseId && requestedCourseId !== 'all'
        ? studentCourses.filter((c) => String(c._id) === requestedCourseId)
        : studentCourses;

    const activeCourseIds = activeCourses.map((c) => c._id);
    const courseTitleById = new Map(activeCourses.map((c) => [String(c._id), c.title]));

    const [sections, exercises, quizzes, submissions, attempts, attendanceDocs] =
      activeCourseIds.length > 0
        ? await Promise.all([
            CourseSection.find({ courseId: { $in: activeCourseIds } })
              .sort({ order: 1, createdAt: 1 })
              .lean(),
            CourseExercise.find({ courseId: { $in: activeCourseIds }, isPublished: true })
              .sort({ order: 1, createdAt: 1 })
              .lean(),
            CourseQuiz.find({ courseId: { $in: activeCourseIds }, isPublished: true })
              .sort({ order: 1, createdAt: 1 })
              .lean(),
            ExerciseSubmission.find({
              courseId: { $in: activeCourseIds },
              studentId: targetStudentId,
            }).lean(),
            QuizAttempt.find({
              courseId: { $in: activeCourseIds },
              studentId: targetStudentId,
            }).lean(),
            CourseAttendance.find({ courseId: { $in: activeCourseIds } })
              .sort({ dateKey: -1, recordedAt: -1 })
              .lean(),
          ])
        : [[], [], [], [], [], []];

    const sectionTitleMap = new Map(
      sections.map((s) => [String(s._id), s.title || ''])
    );

    const subByEx = new Map();
    for (const sub of submissions) {
      const k = String(sub.exerciseId);
      if (!subByEx.has(k)) subByEx.set(k, []);
      subByEx.get(k).push(sub);
    }

    const attByQz = new Map();
    for (const att of attempts) {
      const k = String(att.quizId);
      if (!attByQz.has(k)) attByQz.set(k, []);
      attByQz.get(k).push(att);
    }

    const gradeRows = [];
    const numericGrades = [];

    for (const ex of exercises) {
      const cId = String(ex.courseId);
      const best = pickBestRecord(subByEx.get(String(ex._id)));
      const isGraded = best && best.status === 'graded' && best.grade !== null && best.grade !== undefined;
      if (isGraded) numericGrades.push(Number(best.grade));

      gradeRows.push({
        id: String(ex._id),
        kind: 'practice',
        title: ex.title,
        courseId: cId,
        courseTitle: courseTitleById.get(cId) || '',
        sectionTitle: sectionTitleMap.get(String(ex.sectionId)) || '',
        state: !best
          ? 'not_started'
          : isGraded
            ? 'graded'
            : best.status === 'in_progress'
              ? 'in_progress'
              : 'pending_review',
        grade: best?.grade ?? null,
        formattedGrade:
          best?.grade !== null && best?.grade !== undefined ? String(best.grade) : '',
        teacherComment: best?.teacherComment || '',
      });
    }

    for (const qz of quizzes) {
      const cId = String(qz.courseId);
      const best = pickBestRecord(attByQz.get(String(qz._id)));
      const isGraded = best && best.status === 'graded' && best.grade !== null && best.grade !== undefined;
      if (isGraded) numericGrades.push(Number(best.grade));

      gradeRows.push({
        id: String(qz._id),
        kind: 'quiz',
        title: qz.title,
        courseId: cId,
        courseTitle: courseTitleById.get(cId) || '',
        sectionTitle: sectionTitleMap.get(String(qz.sectionId)) || '',
        state: !best
          ? 'not_started'
          : isGraded
            ? 'graded'
            : best.status === 'in_progress'
              ? 'in_progress'
              : 'pending_review',
        grade: best?.grade ?? null,
        formattedGrade:
          best?.formattedGrade ||
          (best?.grade !== null && best?.grade !== undefined ? String(best.grade) : ''),
        teacherComment: best?.teacherComment || '',
      });
    }

    const stIdStr = String(targetStudentId);
    const attendanceRows = attendanceDocs.map((doc) => {
      const cId = String(doc.courseId);
      const rec = (doc.records || []).find((r) => String(r.studentId) === stIdStr);
      return {
        id: String(doc._id),
        courseId: cId,
        courseTitle: courseTitleById.get(cId) || '',
        dateKey: doc.dateKey,
        present: Boolean(rec?.present),
      };
    });

    const avgGrade =
      numericGrades.length > 0
        ? Number((numericGrades.reduce((s, n) => s + n, 0) / numericGrades.length).toFixed(1))
        : null;

    return res.status(200).json({
      role: 'student',
      courses: courseOptions,
      selectedCourseId: requestedCourseId || 'all',
      gradeRows,
      avgGrade,
      attendanceRows,
    });
  } catch (error) {
    console.error('Помилка завантаження дошки журналу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});



export default router;
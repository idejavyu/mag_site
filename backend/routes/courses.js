import mongoose from 'mongoose';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/Users.js';
import { Course } from '../models/courses.js';
import { CourseSection } from '../models/courseSections.js';
import { Lesson } from '../models/lessons.js';
import { CourseExercise } from '../models/courseExercises.js';
import { ExerciseSubmission } from '../models/exerciseSubmissions.js';
import { CourseQuiz } from '../models/courseQuizzes.js';
import { QuizAttempt } from '../models/quizAttempts.js';
import { Subject } from '../models/subjects.js';
import { Class } from '../models/classes.js';
import { Subgroup } from '../models/subgroups.js';

const router = Router();

const TYPE_LABELS = {
  course: 'Курс',
  olympiad: 'Олімпіада',
  event: 'Захід',
  club: 'Гурток',
  other: 'Інше',
};

function formatShortDate(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}`;
}

function formatDeadline(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapBlocks(blocks = []) {
  return blocks.map((blk) => ({
    id: String(blk._id),
    order: blk.order ?? 0,
    type: blk.type,
    title: blk.title || '',
    content: blk.content || '',
    variant: blk.variant || '',
    source: blk.source || 'none',
    url: blk.url || '',
    embedUrl: blk.embedUrl || '',
    table: blk.table || { headers: [], rows: [] },
  }));
}

async function resolveCourseStaff(req, res, courseId) {
  if (!mongoose.Types.ObjectId.isValid(courseId)) {
    res.status(400).json({ message: 'Некоректний ідентифікатор діяльності' });
    return null;
  }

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
    res.status(403).json({ message: 'Недостаньо прав для керування тезами курсу' });
    return null;
  }

  const course = await Course.findById(courseId).select('_id teacherIds').lean();
  if (!course) {
    res.status(404).json({ message: 'Діяльність не знайдено' });
    return null;
  }

  if (role === 'teacher') {
    const hasTeacher = (course.teacherIds || []).some(
      (id) => String(id) === String(currentUser._id)
    );
    if (!hasTeacher) {
      res.status(403).json({ message: 'Немає доступу до цієї діяльності' });
      return null;
    }
  }

  return { currentUser, course };
}

router.get('/', async (req, res) => {
  try {
    const token = req.cookies?.lms_token;
    if (!token) {
      return res.status(401).json({ message: 'Необхідна авторизація' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const currentUser = await User.findById(decoded.userId || decoded.id)
      .select('role isActive childrenIds')
      .lean();

    if (!currentUser || currentUser.isActive === false) {
      return res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    }

    const role = currentUser.role || 'student';
    let query = {};

    if (role === 'admin') {
      query = {};
    } else if (role === 'teacher') {
      query = { teacherIds: currentUser._id };
    } else if (role === 'parent') {
      const childrenIds = Array.isArray(currentUser.childrenIds)
        ? currentUser.childrenIds
        : [];
      query = {
        isPublished: true,
        memberIds: { $in: childrenIds },
      };
    } else {
      query = {
        isPublished: true,
        memberIds: currentUser._id,
      };
    }

    const [courses, subjects, classes, subgroups] = await Promise.all([
      Course.find(query).sort({ updatedAt: -1 }).lean(),
      Subject.find().lean(),
      Class.find().lean(),
      Subgroup.find().lean(),
    ]);

    const courseIds = courses.map((c) => c._id);
    const isStaff = role === 'admin' || role === 'teacher';
    const activityFilter = isStaff
      ? { courseId: { $in: courseIds } }
      : { courseId: { $in: courseIds }, isPublished: true };

    const learnerIds =
      role === 'parent'
        ? Array.isArray(currentUser.childrenIds)
          ? currentUser.childrenIds
          : []
        : !isStaff
        ? [currentUser._id]
        : [];

    const [allLessons, allExercises, allQuizzes, submissions, attempts] =
      courseIds.length > 0
        ? await Promise.all([
            Lesson.find(activityFilter).select('_id courseId').lean(),
            CourseExercise.find(activityFilter).select('_id courseId').lean(),
            CourseQuiz.find(activityFilter).select('_id courseId').lean(),
            learnerIds.length > 0
              ? ExerciseSubmission.find({
                  courseId: { $in: courseIds },
                  studentId: { $in: learnerIds },
                  status: { $ne: 'in_progress' },
                })
                  .select('courseId exerciseId')
                  .lean()
              : [],
            learnerIds.length > 0
              ? QuizAttempt.find({
                  courseId: { $in: courseIds },
                  studentId: { $in: learnerIds },
                  status: { $ne: 'in_progress' },
                })
                  .select('courseId quizId')
                  .lean()
              : [],
          ])
        : [[], [], [], [], []];

    const theoryCountByCourse = new Map();
    for (const l of allLessons) {
      const k = String(l.courseId);
      theoryCountByCourse.set(k, (theoryCountByCourse.get(k) || 0) + 1);
    }

    const practiceCountByCourse = new Map();
    for (const ex of allExercises) {
      const k = String(ex.courseId);
      practiceCountByCourse.set(k, (practiceCountByCourse.get(k) || 0) + 1);
    }
    for (const qz of allQuizzes) {
      const k = String(qz.courseId);
      practiceCountByCourse.set(k, (practiceCountByCourse.get(k) || 0) + 1);
    }

    const completedWorkIdsByCourse = new Map();
    const markCompleted = (courseIdVal, workIdVal) => {
      const cKey = String(courseIdVal);
      if (!completedWorkIdsByCourse.has(cKey)) {
        completedWorkIdsByCourse.set(cKey, new Set());
      }
      completedWorkIdsByCourse.get(cKey).add(String(workIdVal));
    };

    for (const sub of submissions) {
      if (sub.courseId && sub.exerciseId) {
        markCompleted(sub.courseId, sub.exerciseId);
      }
    }
    for (const att of attempts) {
      if (att.courseId && att.quizId) {
        markCompleted(att.courseId, att.quizId);
      }
    }

    const subjectById = new Map(subjects.map((s) => [String(s._id), s]));
    const classById = new Map(classes.map((c) => [String(c._id), c]));
    const subgroupById = new Map(subgroups.map((sg) => [String(sg._id), sg]));

    const items = courses.map((course) => {
      const cId = String(course._id);
      const subj = course.subjectId ? subjectById.get(String(course.subjectId)) : null;
      const cls = course.classId ? classById.get(String(course.classId)) : null;
      const sg = course.subgroupId ? subgroupById.get(String(course.subgroupId)) : null;
      const sgParentClass = sg?.classId ? classById.get(String(sg.classId)) : null;

      const resolvedClass = cls || sgParentClass || null;
      const classLabel = sg
        ? resolvedClass?.name
          ? `${resolvedClass.name} · ${sg.title}`
          : sg.title
        : resolvedClass?.name || '';

      return {
        id: cId,
        type: course.type,
        typeLabel: TYPE_LABELS[course.type] || 'Діяльність',
        subjectTitle: subj?.title || '',
        classLabel,
        grade: resolvedClass?.grade ?? null,
        title: course.title || subj?.title || TYPE_LABELS[course.type] || 'Діяльність',
        description: course.description || '',
        updatedAt: formatShortDate(course.updatedAt),
        theoryCount: theoryCountByCourse.get(cId) ?? course.data?.theoryCount ?? 0,
        practiceCount:
          practiceCountByCourse.get(cId) ?? course.data?.practiceCount ?? 0,
        completedPracticeCount: completedWorkIdsByCourse.get(cId)?.size ?? 0,
        icon: course.icon || subj?.icon || 'another.png',
        bannerTheme: course.theme || 'blue',
        isPublished: Boolean(course.isPublished),
      };
    });

    return res.status(200).json({ items });
  } catch (error) {
    console.error('Помилка під час отримання доступних курсів:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.get('/:courseId', async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор діяльності' });
    }

    const token = req.cookies?.lms_token;
    if (!token) {
      return res.status(401).json({ message: 'Необхідна авторизація' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const currentUser = await User.findById(decoded.userId || decoded.id)
      .select('role isActive childrenIds')
      .lean();

    if (!currentUser || currentUser.isActive === false) {
      return res.status(401).json({ message: 'Користувача не знайдено або деактивовано' });
    }

    const course = await Course.findById(courseId).lean();
    if (!course) {
      return res.status(404).json({ message: 'Діяльність не знайдено' });
    }

    const role = currentUser.role || 'student';
    const canManage = role === 'admin' || role === 'teacher';
    const userIdStr = String(currentUser._id);

    if (role === 'teacher') {
      const hasTeacher = (course.teacherIds || []).some((id) => String(id) === userIdStr);
      if (!hasTeacher) {
        return res.status(403).json({ message: 'Немає доступу до цієї діяльності' });
      }
    } else if (role === 'parent') {
      const childrenSet = new Set((currentUser.childrenIds || []).map((id) => String(id)));
      const hasChild = (course.memberIds || []).some((id) => childrenSet.has(String(id)));
      if (!course.isPublished || !hasChild) {
        return res.status(403).json({ message: 'Немає доступу до цієї діяльності' });
      }
    } else if (role !== 'admin') {
      const isMember = (course.memberIds || []).some((id) => String(id) === userIdStr);
      if (!course.isPublished || !isMember) {
        return res.status(403).json({ message: 'Немає доступу до цієї діяльності' });
      }
    }

    const activityQuery = { courseId: course._id };
    if (!canManage) {
      activityQuery.isPublished = true;
    }

    const learnerIds =
      role === 'parent'
        ? (currentUser.childrenIds || []).filter((id) =>
            (course.memberIds || []).some((mId) => String(mId) === String(id))
          )
        : !canManage
        ? [currentUser._id]
        : [];

    const [
      subj,
      cls,
      sg,
      rawSections,
      rawLessons,
      rawExercises,
      rawQuizzes,
      learnerSubmissions,
      learnerAttempts,
    ] = await Promise.all([
      course.subjectId ? Subject.findById(course.subjectId).lean() : null,
      course.classId ? Class.findById(course.classId).lean() : null,
      course.subgroupId ? Subgroup.findById(course.subgroupId).lean() : null,
      CourseSection.find({ courseId: course._id }).sort({ order: 1 }).lean(),
      Lesson.find(activityQuery).sort({ order: 1 }).lean(),
      CourseExercise.find(activityQuery).sort({ order: 1 }).lean(),
      CourseQuiz.find(activityQuery).sort({ order: 1 }).lean(),
      learnerIds.length > 0
        ? ExerciseSubmission.find({
            courseId: course._id,
            studentId: { $in: learnerIds },
            status: { $ne: 'in_progress' },
          })
            .select('exerciseId status')
            .lean()
        : [],
      learnerIds.length > 0
        ? QuizAttempt.find({
            courseId: course._id,
            studentId: { $in: learnerIds },
            status: { $ne: 'in_progress' },
          })
            .select('quizId status')
            .lean()
        : [],
    ]);

    const completedExerciseIds = new Set(
      learnerSubmissions.map((s) => String(s.exerciseId))
    );
    const completedQuizIds = new Set(learnerAttempts.map((a) => String(a.quizId)));

    const sgParentClass = sg?.classId ? await Class.findById(sg.classId).lean() : null;
    const resolvedClass = cls || sgParentClass || null;
    const classLabel = sg
      ? resolvedClass?.name
        ? `${resolvedClass.name} · ${sg.title}`
        : sg.title
      : resolvedClass?.name || '';

    const itemsBySection = new Map();
    const pushItem = (secId, entry) => {
      const secKey = String(secId);
      if (!itemsBySection.has(secKey)) {
        itemsBySection.set(secKey, []);
      }
      itemsBySection.get(secKey).push(entry);
    };

    for (const lesson of rawLessons) {
      pushItem(lesson.sectionId, {
        id: String(lesson._id),
        kind: 'lecture',
        title: lesson.title,
        order: lesson.order ?? 1,
        createdAt: lesson.createdAt ? new Date(lesson.createdAt).getTime() : 0,
        deadline: '',
        status: 'completed',
        isPublished: Boolean(lesson.isPublished),
        blocks: mapBlocks(lesson.blocks),
      });
    }

    let completedPracticeCount = 0;

    for (const exercise of rawExercises) {
      const exIdStr = String(exercise._id);
      const isCompleted = completedExerciseIds.has(exIdStr);
      if (isCompleted) completedPracticeCount += 1;

      pushItem(exercise.sectionId, {
        id: exIdStr,
        kind: 'practice',
        title: exercise.title,
        summary: exercise.summary || '',
        order: exercise.order ?? 1,
        createdAt: exercise.createdAt ? new Date(exercise.createdAt).getTime() : 0,
        deadline: formatDeadline(exercise.dueDate),
        dueDate: exercise.dueDate ? new Date(exercise.dueDate).toISOString() : null,
        maxAttempts: exercise.maxAttempts ?? 1,
        timeLimitMinutes: exercise.timeLimitMinutes ?? 0,
        status: isCompleted ? 'completed' : 'pending',
        isPublished: Boolean(exercise.isPublished),
        tasks: (exercise.tasks || []).map((t) => ({
          id: String(t._id),
          order: t.order ?? 0,
          prompt: t.prompt,
          hint: t.hint || '',
          answerType: t.answerType === 'url' ? 'url' : 'text',
          placeholder: t.placeholder || '',
        })),
        blocks: mapBlocks(exercise.blocks),
      });
    }

    for (const quiz of rawQuizzes) {
      const qzIdStr = String(quiz._id);
      const isCompleted = completedQuizIds.has(qzIdStr);
      if (isCompleted) completedPracticeCount += 1;

      pushItem(quiz.sectionId, {
        id: qzIdStr,
        kind: 'quiz',
        title: quiz.title,
        description: quiz.description || '',
        order: quiz.order ?? 1,
        createdAt: quiz.createdAt ? new Date(quiz.createdAt).getTime() : 0,
        deadline: formatDeadline(quiz.dueDate),
        dueDate: quiz.dueDate ? new Date(quiz.dueDate).toISOString() : null,
        maxAttempts: quiz.maxAttempts ?? 1,
        timeLimitMinutes: quiz.timeLimitMinutes ?? 0,
        shuffleOptions: Boolean(quiz.shuffleOptions),
        status: isCompleted ? 'completed' : 'pending',
        isPublished: Boolean(quiz.isPublished),
        questions: (quiz.questions || []).map((q) => ({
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
      });
    }

    const sections = rawSections.map((sec, idx) => {
      const secIdStr = String(sec._id);
      const secItems = (itemsBySection.get(secIdStr) || []).sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt
      );
      return {
        id: secIdStr,
        number: sec.order ?? idx + 1,
        title: sec.title,
        description: sec.description || '',
        items: secItems,
      };
    });

    return res.status(200).json({
      course: {
        id: String(course._id),
        type: course.type,
        typeLabel: TYPE_LABELS[course.type] || 'Діяльність',
        subjectTitle: subj?.title || '',
        classLabel,
        grade: resolvedClass?.grade ?? null,
        title: course.title || subj?.title || TYPE_LABELS[course.type] || 'Діяльність',
        description: course.description || '',
        updatedAt: formatShortDate(course.updatedAt),
        theoryCount: rawLessons.length,
        practiceCount: rawExercises.length + rawQuizzes.length,
        completedPracticeCount,
        icon: course.icon || subj?.icon || 'another.png',
        bannerTheme: course.theme || 'blue',
        isPublished: Boolean(course.isPublished),
      },
      sections,
    });
  } catch (error) {
    console.error('Помилка отримання діяльності:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// Створити нову тему в курсі
router.post('/:courseId/sections', async (req, res) => {
  try {
    const auth = await resolveCourseStaff(req, res, req.params.courseId);
    if (!auth) return;

    const { courseId } = req.params;
    const cleanTitle = String(req.body?.title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ message: 'Назва теми є обовʼязковою' });
    }

    const lastSection = await CourseSection.findOne({ courseId })
      .sort({ order: -1 })
      .select('order')
      .lean();

    const nextOrder = Number.isFinite(Number(req.body?.order))
      ? Number(req.body.order)
      : (lastSection?.order || 0) + 1;

    const created = await CourseSection.create({
      courseId,
      title: cleanTitle,
      description: String(req.body?.description || '').trim(),
      order: nextOrder,
    });

    return res.status(201).json({
      section: {
        id: String(created._id),
        number: created.order,
        title: created.title,
        description: created.description,
        items: [],
      },
    });
  } catch (error) {
    console.error('Помилка створення теми курсу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// Оновити тему в курсі
router.patch('/:courseId/sections/:sectionId', async (req, res) => {
  try {
    const auth = await resolveCourseStaff(req, res, req.params.courseId);
    if (!auth) return;

    const { courseId, sectionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sectionId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор теми' });
    }

    const patch = {};
    if (typeof req.body?.title === 'string') {
      const cleanTitle = req.body.title.trim();
      if (!cleanTitle) {
        return res.status(400).json({ message: 'Назва теми не може бути порожньою' });
      }
      patch.title = cleanTitle;
    }
    if (typeof req.body?.description === 'string') {
      patch.description = req.body.description.trim();
    }

    const updated = await CourseSection.findOneAndUpdate(
      { _id: sectionId, courseId },
      { $set: patch },
      { returnDocument: 'after' }
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: 'Тему не знайдено' });
    }

    return res.status(200).json({
      section: {
        id: String(updated._id),
        number: updated.order,
        title: updated.title,
        description: updated.description,
      },
    });
  } catch (error) {
    console.error('Помилка оновлення теми курсу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// GET /api/courses/:courseId/manage-data — дані курсу, учасники та довідники для 3-колонкового редактора
router.get('/:courseId/manage-data', async (req, res) => {
  try {
    const auth = await resolveCourseStaff(req, res, req.params.courseId);
    if (!auth) return;

    const { courseId } = req.params;
    const [course, subjects, classes, subgroups, users] = await Promise.all([
      Course.findById(courseId).lean(),
      Subject.find().sort({ title: 1 }).lean(),
      Class.find().sort({ grade: 1, name: 1 }).lean(),
      Subgroup.find().sort({ title: 1 }).lean(),
      User.find({ isActive: { $ne: false } })
        .select('firstName middleName lastName email login role classId')
        .sort({ lastName: 1, firstName: 1 })
        .lean(),
    ]);

    if (!course) {
      return res.status(404).json({ message: 'Діяльність не знайдено' });
    }

    const classById = new Map(classes.map((c) => [String(c._id), c]));
    const subgroupById = new Map(subgroups.map((sg) => [String(sg._id), sg]));

    // Мапимо учнів по класах і підгрупах (як через studentIds, так і через user.classId)
    const studentClassMap = new Map();
    for (const cls of classes) {
      for (const stId of cls.studentIds || []) {
        studentClassMap.set(String(stId), String(cls._id));
      }
    }
    for (const u of users) {
      if (u.role === 'student' && u.classId && !studentClassMap.has(String(u._id))) {
        studentClassMap.set(String(u._id), String(u.classId));
      }
    }

    const studentSubgroupMap = new Map();
    for (const sg of subgroups) {
      for (const stId of sg.studentIds || []) {
        const key = String(stId);
        if (!studentSubgroupMap.has(key)) {
          studentSubgroupMap.set(key, []);
        }
        studentSubgroupMap.get(key).push(String(sg._id));
      }
    }

    const formatFullName = (u) => {
      const fio = [u.lastName, u.firstName, u.middleName]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(' ');
      return fio || u.login || u.email || `Користувач (${String(u._id).slice(-6)})`;
    };

    const userById = new Map(users.map((u) => [String(u._id), u]));

    const mapMemberItem = (userIdVal, memberRole) => {
      const idStr = String(userIdVal);
      const u = userById.get(idStr);
      const clsId = u ? studentClassMap.get(idStr) || (u.classId ? String(u.classId) : '') : '';
      const clsObj = clsId ? classById.get(clsId) : null;
      const sgIds = studentSubgroupMap.get(idStr) || [];
      const sgLabels = sgIds
        .map((sId) => subgroupById.get(sId)?.title)
        .filter(Boolean);

      return {
        id: idStr,
        role: u?.role || memberRole,
        fullName: u ? formatFullName(u) : `Користувач (${idStr.slice(-6)})`,
        email: u?.email || '',
        classId: clsId,
        className: clsObj?.name || '',
        subgroupIds: sgIds,
        subgroupLabel: sgLabels.join(', '),
      };
    };

    const teacherIdSet = new Set((course.teacherIds || []).map((id) => String(id)));
    const memberIdSet = new Set((course.memberIds || []).map((id) => String(id)));

    const teachers = [...teacherIdSet].map((id) => mapMemberItem(id, 'teacher'));
    const students = [...memberIdSet].map((id) => mapMemberItem(id, 'student'));

    const candidateUsers = users
      .filter((u) => u.role === 'student' || u.role === 'teacher')
      .map((u) => {
        const idStr = String(u._id);
        const clsId = studentClassMap.get(idStr) || (u.classId ? String(u.classId) : '');
        const clsObj = clsId ? classById.get(clsId) : null;
        const sgIds = studentSubgroupMap.get(idStr) || [];
        return {
          id: idStr,
          role: u.role,
          fullName: formatFullName(u),
          email: u.email || '',
          classId: clsId,
          className: clsObj?.name || '',
          grade: clsObj?.grade ?? null,
          subgroupIds: sgIds,
        };
      });

    const parallels = [...new Set(classes.map((cls) => cls.grade))]
      .filter((g) => g !== undefined && g !== null)
      .sort((a, b) => a - b)
      .map((grade) => ({
        value: String(grade),
        grade,
        label: `${grade} паралель`,
      }));

    const formattedSubgroups = subgroups.map((sg) => {
      const classKey = String(sg.classId);
      const parentClass = classById.get(classKey);
      return {
        id: String(sg._id),
        classId: classKey,
        className: parentClass?.name || '',
        grade: parentClass?.grade ?? null,
        title: sg.title,
        label: parentClass?.name ? `${parentClass.name} · ${sg.title}` : sg.title,
      };
    });

    const resolvedClassId = course.classId
      ? String(course.classId)
      : course.subgroupId
      ? String(subgroupById.get(String(course.subgroupId))?.classId || '')
      : '';
    const resolvedGrade =
      course.data?.parallel ??
      (resolvedClassId ? classById.get(resolvedClassId)?.grade ?? '' : '');

    return res.status(200).json({
      course: {
        id: String(course._id),
        type: course.type || 'course',
        subjectId: course.subjectId ? String(course.subjectId) : '',
        title: course.title || '',
        description: course.description || '',
        icon: course.icon || 'another.png',
        theme: course.theme || 'blue',
        parallel: resolvedGrade !== '' && resolvedGrade !== null ? String(resolvedGrade) : '',
        classId: resolvedClassId,
        subgroupId: course.subgroupId ? String(course.subgroupId) : '',
        startDate: course.startDate ? new Date(course.startDate).toISOString() : '',
        isPublished: Boolean(course.isPublished),
      },
      teachers,
      students,
      candidateUsers,
      meta: {
        subjects: subjects.map((s) => ({
          id: String(s._id),
          title: s.title,
          icon: s.icon,
        })),
        parallels,
        classes: classes.map((c) => ({
          id: String(c._id),
          name: c.name,
          grade: c.grade,
        })),
        subgroups: formattedSubgroups,
      },
    });
  } catch (error) {
    console.error('Помилка завантаження даних редагування курсу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/courses/:courseId — оновити параметри діяльності та видимість
router.patch('/:courseId', async (req, res) => {
  try {
    const auth = await resolveCourseStaff(req, res, req.params.courseId);
    if (!auth) return;

    const { courseId } = req.params;
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Діяльність не знайдено' });
    }

    const body = req.body || {};

    if (typeof body.type === 'string') {
      const allowed = ['course', 'olympiad', 'event', 'club', 'other'];
      if (!allowed.includes(body.type)) {
        return res.status(400).json({ message: 'Некоректний тип діяльності' });
      }
      course.type = body.type;
    }

    if ('subjectId' in body) {
      if (!body.subjectId) {
        course.subjectId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(body.subjectId)) {
          return res.status(400).json({ message: 'Некоректний ідентифікатор дисципліни' });
        }
        const subj = await Subject.findById(body.subjectId).lean();
        if (!subj) {
          return res.status(404).json({ message: 'Дисципліну не знайдено' });
        }
        course.subjectId = subj._id;
        if (subj.icon && course.type === 'course') {
          course.icon = subj.icon;
        }
        if (typeof body.title !== 'string' || !body.title.trim()) {
          course.title = subj.title;
        }
      }
    }

    if (typeof body.title === 'string' && body.title.trim()) {
      course.title = body.title.trim();
    }

    if (typeof body.description === 'string') {
      course.description = body.description.trim();
    }

    if (typeof body.theme === 'string' && body.theme.trim()) {
      course.theme = body.theme.trim();
    }

    if ('classId' in body) {
      if (!body.classId) {
        course.classId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(body.classId)) {
          return res.status(400).json({ message: 'Некоректний ідентифікатор класу' });
        }
        const cls = await Class.findById(body.classId).lean();
        if (!cls) {
          return res.status(404).json({ message: 'Клас не знайдено' });
        }
        course.classId = cls._id;
      }
    }

    if ('subgroupId' in body) {
      if (!body.subgroupId) {
        course.subgroupId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(body.subgroupId)) {
          return res.status(400).json({ message: 'Некоректний ідентифікатор підгрупи' });
        }
        const sg = await Subgroup.findById(body.subgroupId).lean();
        if (!sg) {
          return res.status(404).json({ message: 'Підгрупу не знайдено' });
        }
        course.subgroupId = sg._id;
        if (!course.classId && sg.classId) {
          course.classId = sg.classId;
        }
      }
    }

    if ('startDate' in body) {
      if (!body.startDate) {
        course.startDate = null;
      } else {
        const parsedDate = new Date(body.startDate);
        if (Number.isNaN(parsedDate.getTime())) {
          return res.status(400).json({ message: 'Некоректна дата початку' });
        }
        course.startDate = parsedDate;
      }
    }

    if (typeof body.isPublished === 'boolean') {
      course.isPublished = body.isPublished;
    }

    if ('parallel' in body) {
      const nextData =
        course.data && typeof course.data === 'object' && !Array.isArray(course.data)
          ? { ...course.data }
          : {};
      if (body.parallel === '' || body.parallel === null || body.parallel === undefined) {
        delete nextData.parallel;
      } else {
        nextData.parallel = Number(body.parallel);
      }
      course.data = nextData;
      course.markModified('data');
    }

    await course.save();

    const [subj, cls, sg] = await Promise.all([
      course.subjectId ? Subject.findById(course.subjectId).lean() : null,
      course.classId ? Class.findById(course.classId).lean() : null,
      course.subgroupId ? Subgroup.findById(course.subgroupId).lean() : null,
    ]);
    const sgParentClass = sg?.classId ? await Class.findById(sg.classId).lean() : null;
    const resolvedClass = cls || sgParentClass || null;
    const classLabel = sg
      ? resolvedClass?.name
        ? `${resolvedClass.name} · ${sg.title}`
        : sg.title
      : resolvedClass?.name || '';

    return res.status(200).json({
      course: {
        id: String(course._id),
        type: course.type,
        typeLabel: TYPE_LABELS[course.type] || 'Діяльність',
        subjectId: course.subjectId ? String(course.subjectId) : '',
        subjectTitle: subj?.title || '',
        classId: course.classId ? String(course.classId) : '',
        subgroupId: course.subgroupId ? String(course.subgroupId) : '',
        classLabel,
        grade: resolvedClass?.grade ?? null,
        title: course.title || subj?.title || TYPE_LABELS[course.type] || 'Діяльність',
        description: course.description || '',
        icon: course.icon || subj?.icon || 'another.png',
        bannerTheme: course.theme || 'blue',
        theme: course.theme || 'blue',
        startDate: course.startDate ? new Date(course.startDate).toISOString() : '',
        isPublished: Boolean(course.isPublished),
      },
    });
  } catch (error) {
    console.error('Помилка оновлення діяльності:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

// PATCH /api/courses/:courseId/members — додати або видалити вчителів і учнів
router.patch('/:courseId/members', async (req, res) => {
  try {
    const auth = await resolveCourseStaff(req, res, req.params.courseId);
    if (!auth) return;

    const { courseId } = req.params;
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Діяльність не знайдено' });
    }

    const addTeacherIds = Array.isArray(req.body?.addTeacherIds)
      ? req.body.addTeacherIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
    const removeTeacherIds = new Set(
      (Array.isArray(req.body?.removeTeacherIds) ? req.body.removeTeacherIds : []).map(
        String
      )
    );
    const addStudentIds = Array.isArray(req.body?.addStudentIds)
      ? req.body.addStudentIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
    const removeStudentIds = new Set(
      (Array.isArray(req.body?.removeStudentIds) ? req.body.removeStudentIds : []).map(
        String
      )
    );

    const teacherSet = new Set((course.teacherIds || []).map((id) => String(id)));
    for (const id of removeTeacherIds) teacherSet.delete(id);
    for (const id of addTeacherIds) teacherSet.add(String(id));

    const memberSet = new Set((course.memberIds || []).map((id) => String(id)));
    for (const id of removeStudentIds) memberSet.delete(id);
    for (const id of addStudentIds) memberSet.add(String(id));

    course.teacherIds = [...teacherSet].map((id) => new mongoose.Types.ObjectId(id));
    course.memberIds = [...memberSet].map((id) => new mongoose.Types.ObjectId(id));

    await course.save();

    return res.status(200).json({
      teacherIds: course.teacherIds.map(String),
      memberIds: course.memberIds.map(String),
    });
  } catch (error) {
    console.error('Помилка оновлення учасників курсу:', error);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Недійсний або прострочений токен' });
    }
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

export default router;
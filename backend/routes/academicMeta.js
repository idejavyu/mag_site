import { Router } from 'express';
import mongoose from 'mongoose';
import { requireStaff } from '../middleware/requireStaff.js';
import { Subject } from '../models/subjects.js';
import { Class } from '../models/classes.js';
import { Subgroup } from '../models/subgroups.js';
import { Course, ACTIVITY_TYPES, DEFAULT_ICON_BY_TYPE } from '../models/courses.js';

const router = Router();

const DEFAULT_TITLE_BY_TYPE = {
  course: 'Курс',
  olympiad: 'Олімпіада',
  event: 'Захід',
  club: 'Гурток',
  other: 'Інше',
};

function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

router.get('/', requireStaff, async (req, res) => {
  try {
    const [subjects, classes, subgroups] = await Promise.all([
      Subject.find().sort({ title: 1 }).lean(),
      Class.find().sort({ grade: 1, name: 1 }).lean(),
      Subgroup.find().sort({ title: 1 }).lean(),
    ]);

    const classById = new Map(
      classes.map((cls) => [String(cls._id), cls])
    );

    const parallels = [...new Set(classes.map((cls) => cls.grade))]
      .filter((grade) => grade !== undefined && grade !== null)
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

    const subgroupsByClassId = formattedSubgroups.reduce((acc, sg) => {
      if (!acc[sg.classId]) {
        acc[sg.classId] = [];
      }

      acc[sg.classId].push(sg);
      return acc;
    }, {});

    return res.status(200).json({
      subjects: subjects.map((subj) => ({
        id: String(subj._id),
        code: subj.code,
        title: subj.title,
        icon: subj.icon,
      })),
      parallels,
      classes: classes.map((cls) => ({
        id: String(cls._id),
        name: cls.name,
        grade: cls.grade,
        subgroups: subgroupsByClassId[String(cls._id)] || [],
      })),
      subgroups: formattedSubgroups,
    });
  } catch (error) {
    console.error('Помилка під час завантаження метаданих діяльності:', error);
    return res.status(500).json({
      message: 'Внутрішня помилка сервера',
    });
  }
});

router.post('/', requireStaff, async (req, res) => {
  try {
    const rawType = typeof req.body?.type === 'string' ? req.body.type.trim() : 'course';
    const type = ACTIVITY_TYPES.includes(rawType) ? rawType : 'course';

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const theme =
      typeof req.body?.theme === 'string' && req.body.theme.trim()
        ? req.body.theme.trim()
        : 'blue';

    let subjectId = null;
    let icon = DEFAULT_ICON_BY_TYPE[type] || 'another.png';
    let fallbackTitle = DEFAULT_TITLE_BY_TYPE[type] || 'Діяльність';

    if (type === 'course') {
      if (!isValidObjectId(req.body?.subjectId)) {
        return res.status(400).json({ message: 'Оберіть коректну дисципліну' });
      }

      const subject = await Subject.findById(req.body.subjectId).lean();
      if (!subject) {
        return res.status(404).json({ message: 'Дисципліну не знайдено' });
      }

      subjectId = subject._id;
      if (subject.icon) {
        icon = subject.icon;
      }
      fallbackTitle = subject.title;
    }

    let classId = null;
    if (req.body?.classId) {
      if (!isValidObjectId(req.body.classId)) {
        return res.status(400).json({ message: 'Некоректний ідентифікатор класу' });
      }

      const schoolClass = await Class.findById(req.body.classId).lean();
      if (!schoolClass) {
        return res.status(404).json({ message: 'Клас не знайдено' });
      }

      classId = schoolClass._id;
    }

    let subgroupId = null;
    if (req.body?.subgroupId) {
      if (!isValidObjectId(req.body.subgroupId)) {
        return res.status(400).json({ message: 'Некоректний ідентифікатор підгрупи' });
      }

      const subgroup = await Subgroup.findById(req.body.subgroupId).lean();
      if (!subgroup) {
        return res.status(404).json({ message: 'Підгрупу не знайдено' });
      }

      subgroupId = subgroup._id;
      if (!classId && subgroup.classId) {
        classId = subgroup.classId;
      }
    }

    let startDate = null;
    if (req.body?.startDate) {
      const parsedDate = new Date(req.body.startDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ message: 'Некоректна дата початку' });
      }
      startDate = parsedDate;
    }

    const extraData =
      req.body?.data && typeof req.body.data === 'object' && !Array.isArray(req.body.data)
        ? { ...req.body.data }
        : {};

    if (req.body?.parallel !== undefined && req.body?.parallel !== null && req.body?.parallel !== '') {
      extraData.parallel = Number(req.body.parallel);
    }

    const creatorId = req.staffUser?._id;

    const createdCourse = await Course.create({
      type,
      subjectId,
      title: rawTitle || fallbackTitle,
      description,
      icon,
      theme,
      classId,
      subgroupId,
      teacherIds: creatorId ? [creatorId] : [],
      memberIds: [],
      startDate,
      isPublished: false,
      data: extraData,
    });

    return res.status(201).json({
      message: 'Діяльність успішно створено',
      course: createdCourse,
    });
  } catch (error) {
    console.error('Помилка під час створення діяльності:', error);
    return res.status(500).json({
      message: 'Внутрішня помилка сервера',
    });
  }
});

export default router;
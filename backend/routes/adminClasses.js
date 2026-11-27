import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { Class } from '../models/classes.js';
import { Subgroup } from '../models/subgroups.js';
import { User } from '../models/Users.js';

const router = Router();

function formatFullName(u) {
  const parts = [u.lastName, u.firstName, u.middleName]
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  return parts.join(' ') || u.login || u.email || `Учень (${String(u._id).slice(-6)})`;
}

async function buildAdminClassesPayload() {
  const [classes, subgroups, users] = await Promise.all([
    Class.find().sort({ grade: 1, name: 1 }).lean(),
    Subgroup.find().sort({ title: 1 }).lean(),
    User.find({ role: 'student', isActive: { $ne: false } })
      .select('firstName middleName lastName email login classId')
      .sort({ lastName: 1, firstName: 1 })
      .lean(),
  ]);

  const classById = new Map(classes.map((c) => [String(c._id), c]));

  const studentClassMap = new Map();
  for (const cls of classes) {
    for (const stId of cls.studentIds || []) {
      studentClassMap.set(String(stId), String(cls._id));
    }
  }
  for (const u of users) {
    const idStr = String(u._id);
    if (!studentClassMap.has(idStr) && u.classId) {
      studentClassMap.set(idStr, String(u.classId));
    }
  }

  const studentSubgroupMap = new Map();
  for (const sg of subgroups) {
    for (const stId of sg.studentIds || []) {
      const idStr = String(stId);
      if (!studentSubgroupMap.has(idStr)) {
        studentSubgroupMap.set(idStr, []);
      }
      studentSubgroupMap.get(idStr).push(String(sg._id));
    }
  }

  const formattedClasses = classes.map((cls) => ({
    id: String(cls._id),
    name: cls.name,
    grade: cls.grade,
    studentIds: (cls.studentIds || []).map(String),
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
      studentIds: (sg.studentIds || []).map(String),
    };
  });

  const formattedStudents = users.map((u) => {
    const idStr = String(u._id);
    const clsId = studentClassMap.get(idStr) || '';
    const clsObj = clsId ? classById.get(clsId) : null;
    const sgIds = studentSubgroupMap.get(idStr) || [];

    return {
      id: idStr,
      fullName: formatFullName(u),
      email: u.email || '',
      classId: clsId,
      className: clsObj?.name || '',
      grade: clsObj?.grade ?? null,
      subgroupIds: sgIds,
    };
  });

  return {
    classes: formattedClasses,
    subgroups: formattedSubgroups,
    students: formattedStudents,
  };
}

router.get('/', requireAdmin, async (req, res) => {
  try {
    const payload = await buildAdminClassesPayload();
    return res.status(200).json(payload);
  } catch (error) {
    console.error('Помилка завантаження класів та підгруп:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const grade = Number(req.body?.grade);

    if (!name) {
      return res.status(400).json({ message: 'Введіть назву класу' });
    }
    if (!Number.isInteger(grade) || grade < 1 || grade > 12) {
      return res.status(400).json({ message: 'Паралель має бути цілим числом від 1 до 12' });
    }

    const exists = await Class.findOne({ name }).lean();
    if (exists) {
      return res.status(409).json({ message: 'Клас із такою назвою вже існує' });
    }

    const created = await Class.create({ name, grade, studentIds: [] });
    return res.status(201).json({
      classItem: {
        id: String(created._id),
        name: created.name,
        grade: created.grade,
        studentIds: [],
      },
    });
  } catch (error) {
    console.error('Помилка створення класу:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.post('/:classId/subgroups', requireAdmin, async (req, res) => {
  try {
    const { classId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(classId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор класу' });
    }

    const schoolClass = await Class.findById(classId).lean();
    if (!schoolClass) {
      return res.status(404).json({ message: 'Клас не знайдено' });
    }

    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ message: 'Введіть назву підгрупи' });
    }

    const created = await Subgroup.create({
      classId: schoolClass._id,
      title,
      studentIds: [],
    });

    return res.status(201).json({
      subgroup: {
        id: String(created._id),
        classId: String(schoolClass._id),
        className: schoolClass.name,
        grade: schoolClass.grade,
        title: created.title,
        label: `${schoolClass.name} · ${created.title}`,
        studentIds: [],
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Підгрупа з такою назвою вже існує в класі' });
    }
    console.error('Помилка створення підгрупи:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.patch('/:classId/members', requireAdmin, async (req, res) => {
  try {
    const { classId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(classId)) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор класу' });
    }

    const schoolClass = await Class.findById(classId);
    if (!schoolClass) {
      return res.status(404).json({ message: 'Клас не знайдено' });
    }

    const addIds = Array.isArray(req.body?.addStudentIds)
      ? req.body.addStudentIds.filter((id) => mongoose.Types.ObjectId.isValid(id)).map(String)
      : [];
    const removeSet = new Set(
      (Array.isArray(req.body?.removeStudentIds) ? req.body.removeStudentIds : []).map(String)
    );

    const currentSet = new Set((schoolClass.studentIds || []).map(String));
    for (const id of removeSet) currentSet.delete(id);
    for (const id of addIds) currentSet.add(id);

    schoolClass.studentIds = [...currentSet].map((id) => new mongoose.Types.ObjectId(id));
    await schoolClass.save();

    if (addIds.length > 0) {
      await User.updateMany(
        { _id: { $in: addIds.map((id) => new mongoose.Types.ObjectId(id)) } },
        { $set: { classId: schoolClass._id } }
      );
    }

    if (removeSet.size > 0) {
      const removedObjIds = [...removeSet].map((id) => new mongoose.Types.ObjectId(id));
      await User.updateMany(
        { _id: { $in: removedObjIds }, classId: schoolClass._id },
        { $set: { classId: null } }
      );
      await Subgroup.updateMany(
        { classId: schoolClass._id },
        { $pull: { studentIds: { $in: removedObjIds } } }
      );
    }

    const payload = await buildAdminClassesPayload();
    return res.status(200).json(payload);
  } catch (error) {
    console.error('Помилка оновлення складу класу:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

router.patch('/:classId/subgroups/:subgroupId/members', requireAdmin, async (req, res) => {
  try {
    const { classId, subgroupId } = req.params;
    if (
      !mongoose.Types.ObjectId.isValid(classId) ||
      !mongoose.Types.ObjectId.isValid(subgroupId)
    ) {
      return res.status(400).json({ message: 'Некоректний ідентифікатор класу або підгрупи' });
    }

    const [schoolClass, subgroup] = await Promise.all([
      Class.findById(classId),
      Subgroup.findOne({ _id: subgroupId, classId }),
    ]);

    if (!schoolClass) {
      return res.status(404).json({ message: 'Клас не знайдено' });
    }
    if (!subgroup) {
      return res.status(404).json({ message: 'Підгрупу не знайдено' });
    }

    const addIds = Array.isArray(req.body?.addStudentIds)
      ? req.body.addStudentIds.filter((id) => mongoose.Types.ObjectId.isValid(id)).map(String)
      : [];
    const removeSet = new Set(
      (Array.isArray(req.body?.removeStudentIds) ? req.body.removeStudentIds : []).map(String)
    );

    const sgSet = new Set((subgroup.studentIds || []).map(String));
    for (const id of removeSet) sgSet.delete(id);
    for (const id of addIds) sgSet.add(id);

    subgroup.studentIds = [...sgSet].map((id) => new mongoose.Types.ObjectId(id));
    await subgroup.save();

    if (addIds.length > 0) {
      const clsSet = new Set((schoolClass.studentIds || []).map(String));
      for (const id of addIds) clsSet.add(id);
      schoolClass.studentIds = [...clsSet].map((id) => new mongoose.Types.ObjectId(id));
      await schoolClass.save();

      await User.updateMany(
        { _id: { $in: addIds.map((id) => new mongoose.Types.ObjectId(id)) } },
        { $set: { classId: schoolClass._id } }
      );
    }

    const payload = await buildAdminClassesPayload();
    return res.status(200).json(payload);
  } catch (error) {
    console.error('Помилка оновлення складу підгрупи:', error);
    return res.status(500).json({ message: 'Внутрішня помилка сервера' });
  }
});

export default router;
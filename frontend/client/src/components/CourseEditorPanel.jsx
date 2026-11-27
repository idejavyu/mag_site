import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const ACTIVITY_TYPES = [
  { value: 'course', label: 'Курс' },
  { value: 'olympiad', label: 'Олімпіада' },
  { value: 'event', label: 'Захід' },
  { value: 'club', label: 'Гурток' },
  { value: 'other', label: 'Інше' },
];

const THEME_IDS = ['blue', 'green', 'amber', 'purple', 'rose', 'teal'];

function toDatetimeLocalValue(isoOrDate) {
  if (!isoOrDate) return '';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function CourseEditorPanel({
  courseId,
  initialCourse,
  onClose,
  onCourseUpdated,
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Довідники
  const [subjects, setSubjects] = useState([]);
  const [parallels, setParallels] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [subgroupsList, setSubgroupsList] = useState([]);
  const [candidateUsers, setCandidateUsers] = useState([]);

  // 1-й стовпчик: параметри діяльності + видимість
  const [activityType, setActivityType] = useState(initialCourse?.type || 'course');
  const [title, setTitle] = useState(initialCourse?.title || '');
  const [subjectId, setSubjectId] = useState(initialCourse?.subjectId || '');
  const [parallel, setParallel] = useState('');
  const [targetKind, setTargetKind] = useState('class'); // 'class' | 'subgroup'
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubgroupId, setSelectedSubgroupId] = useState('');
  const [hasStartTime, setHasStartTime] = useState(false);
  const [startDateTime, setStartDateTime] = useState('');
  const [description, setDescription] = useState(initialCourse?.description || '');
  const [selectedTheme, setSelectedTheme] = useState(
    initialCourse?.theme || initialCourse?.bannerTheme || 'blue'
  );
  const [isPublished, setIsPublished] = useState(Boolean(initialCourse?.isPublished));

  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [detailsStatus, setDetailsStatus] = useState('');
  const [detailsError, setDetailsError] = useState('');

  // 2-й стовпчик: поточні вчителі та учні
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [removingUserId, setRemovingUserId] = useState('');
  const [membersError, setMembersError] = useState('');

  // 3-й стовпчик: додавання нових вчителів / учнів
  const [addRole, setAddRole] = useState('student'); // 'student' | 'teacher'
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubgroupId, setFilterSubgroupId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);
  const [isAddingMembers, setIsAddingMembers] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadManageData() {
      if (!courseId) return;
      setIsLoading(true);
      setLoadError('');

      try {
        const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/manage-data`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) {
            setLoadError(data.message || 'Не вдалося завантажити дані редагування');
          }
          return;
        }
        if (cancelled) return;

        const c = data.course || {};
        const loadedSubjects = data.meta?.subjects || [];
        const loadedClasses = data.meta?.classes || [];
        const loadedSubgroups = data.meta?.subgroups || [];

        setSubjects(loadedSubjects);
        setParallels(data.meta?.parallels || []);
        setClassesList(loadedClasses);
        setSubgroupsList(loadedSubgroups);
        setCandidateUsers(Array.isArray(data.candidateUsers) ? data.candidateUsers : []);

        setActivityType(c.type || 'course');
        setTitle(c.title || '');
        setSubjectId(c.subjectId || loadedSubjects[0]?.id || '');
        setParallel(c.parallel || '');

        if (c.subgroupId) {
          setTargetKind('subgroup');
          setSelectedSubgroupId(c.subgroupId);
          setSelectedClassId(c.classId || '');
        } else {
          setTargetKind('class');
          setSelectedClassId(c.classId || '');
          setSelectedSubgroupId('');
        }

        if (c.startDate) {
          setHasStartTime(true);
          setStartDateTime(toDatetimeLocalValue(c.startDate));
        } else {
          setHasStartTime(false);
          setStartDateTime('');
        }

        setDescription(c.description || '');
        setSelectedTheme(c.theme || 'blue');
        setIsPublished(Boolean(c.isPublished));

        setTeachers(Array.isArray(data.teachers) ? data.teachers : []);
        setStudents(Array.isArray(data.students) ? data.students : []);
        setFilterClassId(c.classId || '');
        setFilterSubgroupId(c.subgroupId || '');
        setSelectedCandidateIds([]);
      } catch (err) {
        console.error('Помилка завантаження даних редагування курсу:', err);
        if (!cancelled) setLoadError('Помилка зʼєднання з сервером');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadManageData();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const isCourse = activityType === 'course';
  const isEventLike = activityType === 'olympiad' || activityType === 'event';

  const availableClassesForForm = useMemo(() => {
    if (!parallel) return classesList;
    return classesList.filter((cls) => String(cls.grade) === String(parallel));
  }, [classesList, parallel]);

  const availableSubgroupsForForm = useMemo(() => {
    if (!parallel) return subgroupsList;
    const classIdsSet = new Set(availableClassesForForm.map((cls) => String(cls.id)));
    return subgroupsList.filter((sg) => classIdsSet.has(String(sg.classId)));
  }, [subgroupsList, availableClassesForForm, parallel]);

  const availableFilterSubgroups = useMemo(() => {
    if (!filterClassId) return subgroupsList;
    return subgroupsList.filter((sg) => String(sg.classId) === String(filterClassId));
  }, [subgroupsList, filterClassId]);

  const enrolledIdsSet = useMemo(() => {
    const s = new Set();
    teachers.forEach((t) => s.add(String(t.id)));
    students.forEach((st) => s.add(String(st.id)));
    return s;
  }, [teachers, students]);

  // Кандидати, ще не додані до курсу, з урахуванням ролі, класу, підгрупи та пошуку
  const filteredCandidates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return candidateUsers.filter((u) => {
      if (u.role !== addRole) return false;
      if (enrolledIdsSet.has(String(u.id))) return false;

      if (addRole === 'student') {
        if (filterClassId && String(u.classId) !== String(filterClassId)) {
          return false;
        }
        if (
          filterSubgroupId &&
          !(Array.isArray(u.subgroupIds) && u.subgroupIds.includes(String(filterSubgroupId)))
        ) {
          return false;
        }
      }

      if (q) {
        const hay = `${u.fullName} ${u.email} ${u.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    candidateUsers,
    addRole,
    enrolledIdsSet,
    filterClassId,
    filterSubgroupId,
    searchTerm,
  ]);

  const allFilteredSelected =
    filteredCandidates.length > 0 &&
    filteredCandidates.every((u) => selectedCandidateIds.includes(String(u.id)));

  const handleToggleSelectAllFiltered = () => {
    const filteredIds = filteredCandidates.map((u) => String(u.id));
    if (allFilteredSelected) {
      setSelectedCandidateIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedCandidateIds((prev) => [...new Set([...prev, ...filteredIds])]);
    }
  };

  const handleToggleCandidate = (candId) => {
    const idStr = String(candId);
    setSelectedCandidateIds((prev) =>
      prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]
    );
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setDetailsStatus('');
    setDetailsError('');
    setIsSavingDetails(true);

    const payload = {
      type: activityType,
      title: title.trim(),
      subjectId: isCourse ? subjectId || null : null,
      parallel: isCourse && parallel ? Number(parallel) : null,
      classId:
        targetKind === 'class'
          ? selectedClassId || null
          : selectedSubgroupId
          ? subgroupsList.find((s) => String(s.id) === String(selectedSubgroupId))
              ?.classId || null
          : null,
      subgroupId: targetKind === 'subgroup' ? selectedSubgroupId || null : null,
      startDate: isEventLike && hasStartTime ? startDateTime || null : null,
      description: description.trim(),
      theme: selectedTheme,
      isPublished,
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailsError(data.message || 'Не вдалося зберегти зміни');
        return;
      }

      setDetailsStatus('Зміни збережено');
      onCourseUpdated?.(data.course);
    } catch (err) {
      console.error('Помилка збереження параметрів курсу:', err);
      setDetailsError('Помилка зʼєднання з сервером');
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleRemoveMember = async (memberId, memberRole) => {
    setMembersError('');
    setRemovingUserId(String(memberId));

    try {
      const body =
        memberRole === 'teacher'
          ? { removeTeacherIds: [memberId] }
          : { removeStudentIds: [memberId] };

      const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMembersError(data.message || 'Не вдалося видалити учасника');
        return;
      }

      if (memberRole === 'teacher') {
        setTeachers((prev) => prev.filter((t) => String(t.id) !== String(memberId)));
      } else {
        setStudents((prev) => prev.filter((s) => String(s.id) !== String(memberId)));
      }
    } catch (err) {
      console.error('Помилка видалення учасника:', err);
      setMembersError('Помилка зʼєднання з сервером');
    } finally {
      setRemovingUserId('');
    }
  };

  const handleAddSelectedCandidates = async () => {
    if (selectedCandidateIds.length === 0) return;
    setMembersError('');
    setIsAddingMembers(true);

    const chosen = candidateUsers.filter((u) =>
      selectedCandidateIds.includes(String(u.id))
    );
    const addTeachers = chosen
      .filter((u) => u.role === 'teacher')
      .map((u) => u.id);
    const addStudents = chosen
      .filter((u) => u.role === 'student')
      .map((u) => u.id);

    try {
      const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          addTeacherIds: addTeachers,
          addStudentIds: addStudents,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMembersError(data.message || 'Не вдалося додати учасників');
        return;
      }

      if (addTeachers.length > 0) {
        setTeachers((prev) => {
          const existing = new Set(prev.map((x) => String(x.id)));
          const added = chosen
            .filter((u) => u.role === 'teacher' && !existing.has(String(u.id)))
            .map((u) => ({
              id: u.id,
              role: 'teacher',
              fullName: u.fullName,
              email: u.email,
              classId: u.classId,
              className: u.className,
              subgroupIds: u.subgroupIds || [],
              subgroupLabel: '',
            }));
          return [...prev, ...added];
        });
      }

      if (addStudents.length > 0) {
        setStudents((prev) => {
          const existing = new Set(prev.map((x) => String(x.id)));
          const added = chosen
            .filter((u) => u.role === 'student' && !existing.has(String(u.id)))
            .map((u) => ({
              id: u.id,
              role: 'student',
              fullName: u.fullName,
              email: u.email,
              classId: u.classId,
              className: u.className,
              subgroupIds: u.subgroupIds || [],
              subgroupLabel: '',
            }));
          return [...prev, ...added];
        });
      }

      setSelectedCandidateIds([]);
    } catch (err) {
      console.error('Помилка додавання учасників:', err);
      setMembersError('Помилка зʼєднання з сервером');
    } finally {
      setIsAddingMembers(false);
    }
  };

  if (isLoading) {
    return (
      <div className="course-detail__program-card">
        <p className="course-detail__content-block-text">
          Завантаження параметрів редагування...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="course-detail__program-card">
        <p className="course-detail__inline-error">{loadError}</p>
        <div className="course-detail__form-actions">
          <button type="button" className="course-detail__back-btn" onClick={onClose}>
            Назад до діяльності
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="course-detail__program-card">
      <div className="course-detail__item-viewer-header">
        <div>
          <h1 className="course-detail__program-title">Редагування діяльності</h1>
          <p className="course-detail__program-meta">
            Налаштування параметрів, видимості та складу учасників
          </p>
        </div>
        <button type="button" className="course-detail__back-btn" onClick={onClose}>
          До діяльності
        </button>
      </div>

      <div className="course-editor-3col">
        {/* 1-Й СТОВПЧИК: параметри діяльності та видимість */}
        <form className="course-editor-col" onSubmit={handleSaveDetails}>
          <h2 className="course-detail__lecture-heading">Параметри діяльності</h2>

          <label className="course-detail__publish-label">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
            />
            <span>
              Видимість курсу: {isPublished ? 'Опубліковано (видимий)' : 'Приховано (чернетка)'}
            </span>
          </label>

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="editActType">
              Тип діяльності
            </label>
            <select
              id="editActType"
              className="course-detail__field-input"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
            >
              {ACTIVITY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="editActTitle">
              Назва
            </label>
            <input
              id="editActTitle"
              type="text"
              className="course-detail__field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {isCourse && (
            <>
              <div className="course-detail__field-group">
                <label className="course-detail__field-label" htmlFor="editActSubject">
                  Дисципліна
                </label>
                <select
                  id="editActSubject"
                  className="course-detail__field-input"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="course-detail__field-group">
                <label className="course-detail__field-label" htmlFor="editActParallel">
                  Паралель
                </label>
                <select
                  id="editActParallel"
                  className="course-detail__field-input"
                  value={parallel}
                  onChange={(e) => {
                    setParallel(e.target.value);
                    setSelectedClassId('');
                    setSelectedSubgroupId('');
                  }}
                >
                  <option value="">Без паралелі</option>
                  {parallels.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="editTargetKind">
              Закріпити за
            </label>
            <select
              id="editTargetKind"
              className="course-detail__field-input"
              value={targetKind}
              onChange={(e) => {
                setTargetKind(e.target.value);
                setSelectedClassId('');
                setSelectedSubgroupId('');
              }}
            >
              <option value="class">Класом</option>
              <option value="subgroup">Підгрупою</option>
            </select>
          </div>

          {targetKind === 'class' ? (
            <div className="course-detail__field-group">
              <label className="course-detail__field-label" htmlFor="editClassSelect">
                Клас
              </label>
              <select
                id="editClassSelect"
                className="course-detail__field-input"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
              >
                <option value="">Без закріплення</option>
                {availableClassesForForm.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="course-detail__field-group">
              <label className="course-detail__field-label" htmlFor="editSubgroupSelect">
                Підгрупа
              </label>
              <select
                id="editSubgroupSelect"
                className="course-detail__field-input"
                value={selectedSubgroupId}
                onChange={(e) => setSelectedSubgroupId(e.target.value)}
              >
                <option value="">Без закріплення</option>
                {availableSubgroupsForForm.map((sg) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.label || sg.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isEventLike && (
            <>
              <label className="course-detail__publish-label">
                <input
                  type="checkbox"
                  checked={hasStartTime}
                  onChange={(e) => {
                    setHasStartTime(e.target.checked);
                    if (!e.target.checked) setStartDateTime('');
                  }}
                />
                <span>Призначити час початку</span>
              </label>

              {hasStartTime && (
                <div className="course-detail__field-group">
                  <label className="course-detail__field-label" htmlFor="editStartDt">
                    Дата та час початку
                  </label>
                  <input
                    id="editStartDt"
                    type="datetime-local"
                    className="course-detail__field-input"
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="editActDesc">
              Опис
            </label>
            <textarea
              id="editActDesc"
              rows={3}
              className="course-detail__field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="course-detail__field-group">
            <span className="course-detail__field-label">Колір оформлення</span>
            <div className="course-editor-themes">
              {THEME_IDS.map((tId) => (
                <button
                  key={tId}
                  type="button"
                  aria-label={`Колір ${tId}`}
                  className={`course-editor-theme-btn ${
                    selectedTheme === tId ? 'course-editor-theme-btn--active' : ''
                  }`}
                  onClick={() => setSelectedTheme(tId)}
                >
                  <span
                    className={`create-activity-page__theme-swatch create-activity-page__theme-swatch--${tId}`}
                  />
                </button>
              ))}
            </div>
          </div>

          {detailsStatus && <p className="course-detail__inline-status">{detailsStatus}</p>}
          {detailsError && <p className="course-detail__inline-error">{detailsError}</p>}

          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={isSavingDetails}
            >
              {isSavingDetails ? 'Збереження...' : 'Зберегти'}
            </button>
          </div>
        </form>

        {/* 2-Й СТОВПЧИК: вчителі, потім учні з кнопкою видалення */}
        <div className="course-editor-col">
          <h2 className="course-detail__lecture-heading">Учасники курсу</h2>
          {membersError && <p className="course-detail__inline-error">{membersError}</p>}

          <div className="course-editor-group">
            <div className="course-detail__field-label">
              Вчителі ({teachers.length})
            </div>
            {teachers.length === 0 ? (
              <p className="course-detail__section-desc">Вчителів ще не додано.</p>
            ) : (
              <ul className="course-editor-member-list">
                {teachers.map((t) => (
                  <li key={t.id} className="course-editor-member-row">
                    <span className="course-editor-member-name">{t.fullName}</span>
                    <button
                      type="button"
                      className="course-editor-remove-btn"
                      title="Видалити з курсу"
                      aria-label={`Видалити ${t.fullName}`}
                      disabled={removingUserId === String(t.id)}
                      onClick={() => handleRemoveMember(t.id, 'teacher')}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="course-editor-group course-editor-group--students">
            <div className="course-detail__field-label">
              Учні ({students.length})
            </div>
            {students.length === 0 ? (
              <p className="course-detail__section-desc">Учнів ще не додано.</p>
            ) : (
              <ul className="course-editor-member-list">
                {students.map((st) => (
                  <li key={st.id} className="course-editor-member-row">
                    <div className="course-editor-member-info">
                      <span className="course-editor-member-name">{st.fullName}</span>
                      {(st.className || st.subgroupLabel) && (
                        <span className="course-editor-member-sub">
                          {[st.className, st.subgroupLabel].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="course-editor-remove-btn"
                      title="Видалити з курсу"
                      aria-label={`Видалити ${st.fullName}`}
                      disabled={removingUserId === String(st.id)}
                      onClick={() => handleRemoveMember(st.id, 'student')}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* 3-Й СТОВПЧИК: додавання нових учнів та вчителів */}
        <div className="course-editor-col">
          <h2 className="course-detail__lecture-heading">Додати учасників</h2>

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="addMemberRole">
              Роль
            </label>
            <select
              id="addMemberRole"
              className="course-detail__field-input"
              value={addRole}
              onChange={(e) => {
                setAddRole(e.target.value);
                setSelectedCandidateIds([]);
              }}
            >
              <option value="student">Учень</option>
              <option value="teacher">Вчитель</option>
            </select>
          </div>

          {addRole === 'student' && (
            <>
              <div className="course-detail__field-group">
                <label className="course-detail__field-label" htmlFor="filterStudentClass">
                  Клас
                </label>
                <select
                  id="filterStudentClass"
                  className="course-detail__field-input"
                  value={filterClassId}
                  onChange={(e) => {
                    setFilterClassId(e.target.value);
                    setFilterSubgroupId('');
                  }}
                >
                  <option value="">Усі класи</option>
                  {classesList.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="course-detail__field-group">
                <label
                  className="course-detail__field-label"
                  htmlFor="filterStudentSubgroup"
                >
                  Підгрупа
                </label>
                <select
                  id="filterStudentSubgroup"
                  className="course-detail__field-input"
                  value={filterSubgroupId}
                  onChange={(e) => setFilterSubgroupId(e.target.value)}
                >
                  <option value="">Усі підгрупи</option>
                  {availableFilterSubgroups.map((sg) => (
                    <option key={sg.id} value={sg.id}>
                      {sg.label || sg.title}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="candidateSearch">
              Пошук за ПІБ
            </label>
            <input
              id="candidateSearch"
              type="text"
              className="course-detail__field-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Введіть ПІБ..."
            />
          </div>

          <div className="course-editor-select-bar">
            <button
              type="button"
              className="course-detail__back-btn"
              disabled={filteredCandidates.length === 0}
              onClick={handleToggleSelectAllFiltered}
            >
              {allFilteredSelected ? 'Зняти вибір усіх' : 'Вибрати всіх'}
            </button>
            <span className="course-detail__section-desc">
              Обрано: {selectedCandidateIds.length}
            </span>
          </div>

          <div className="course-editor-candidates-box">
            {filteredCandidates.length === 0 ? (
              <p className="course-detail__section-desc">
                Немає доступних користувачів за обраним фільтром.
              </p>
            ) : (
              filteredCandidates.map((cand) => {
                const checked = selectedCandidateIds.includes(String(cand.id));
                return (
                  <label key={cand.id} className="course-editor-candidate-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleCandidate(cand.id)}
                    />
                    <span className="course-editor-member-name">{cand.fullName}</span>
                    {cand.className && (
                      <span className="course-editor-member-sub">{cand.className}</span>
                    )}
                  </label>
                );
              })
            )}
          </div>

          <div className="course-detail__form-actions">
            <button
              type="button"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={selectedCandidateIds.length === 0 || isAddingMembers}
              onClick={handleAddSelectedCandidates}
            >
              {isAddingMembers
                ? 'Додавання...'
                : `Додати обраних (${selectedCandidateIds.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
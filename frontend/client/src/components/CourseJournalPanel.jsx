import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export default function CourseJournalPanel({ courseId, onClose }) {
  const [data, setData] = useState({ works: [], students: [], cells: {} });
  const [attendanceSessions, setAttendanceSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [kindFilter, setKindFilter] = useState('all'); // 'all' | 'practice' | 'quiz' | 'attendance'
  const [searchQuery, setSearchQuery] = useState('');

  // Модальне/inline вікно виставлення оцінки для обраної клітинки
  const [activeCell, setActiveCell] = useState(null);
  const [gradeInput, setGradeInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [isSavingGrade, setIsSavingGrade] = useState(false);
  const [gradeError, setGradeError] = useState('');

  const loadJournal = async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/journal/course/${courseId}`, {
        credentials: 'include',
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(payload.message || 'Не вдалося завантажити журнал курсу');
        return;
      }

      const nextStudents = Array.isArray(payload.students) ? payload.students : [];
      setData({
        works: Array.isArray(payload.works) ? payload.works : [],
        students: nextStudents,
        cells: payload.cells && typeof payload.cells === 'object' ? payload.cells : {},
      });

      if (Array.isArray(payload.attendanceSessions)) {
        setAttendanceSessions(payload.attendanceSessions);
      } else {
        const attRes = await fetch(
          `${API_BASE_URL}/api/journal/course/${courseId}/attendance`,
          { credentials: 'include' }
        );
        const attPayload = await attRes.json().catch(() => ({}));
        if (attRes.ok && Array.isArray(attPayload.sessions)) {
          setAttendanceSessions(attPayload.sessions);
        }
      }
    } catch (err) {
      console.error('Помилка завантаження журналу:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) {
      loadJournal();
    }
  }, [courseId]);

  const visibleWorks = useMemo(() => {
    if (kindFilter === 'all') return data.works;
    if (kindFilter === 'attendance') return [];
    return data.works.filter((w) => w.kind === kindFilter);
  }, [data.works, kindFilter]);

  const visibleStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.students;
    return data.students.filter((st) => st.fullName.toLowerCase().includes(q));
  }, [data.students, searchQuery]);

  const openGradeEditor = (student, work, cell) => {
    if (!cell || !cell.recordId || cell.state === 'not_started') return;
    setActiveCell({
      studentId: student.id,
      studentName: student.fullName,
      workId: work.id,
      workTitle: work.title,
      workKind: work.kind,
      recordId: cell.recordId,
    });
    setGradeInput(cell.grade !== null && cell.grade !== undefined ? String(cell.grade) : '');
    setCommentInput(cell.teacherComment || '');
    setGradeError('');
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!activeCell?.recordId) return;

    const num = Number(gradeInput);
    if (!Number.isFinite(num) || num < 1 || num > 12) {
      setGradeError('Вкажіть оцінку від 1 до 12');
      return;
    }

    setIsSavingGrade(true);
    setGradeError('');

    const endpoint =
      activeCell.workKind === 'practice'
        ? `${API_BASE_URL}/api/exercises/submissions/${activeCell.recordId}/grade`
        : `${API_BASE_URL}/api/quizzes/attempts/${activeCell.recordId}/grade`;

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          grade: num,
          teacherComment: commentInput.trim(),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGradeError(payload.message || 'Не вдалося зберегти оцінку');
        return;
      }

      setActiveCell(null);
      await loadJournal();
    } catch (err) {
      console.error('Помилка збереження оцінки:', err);
      setGradeError('Помилка зʼєднання з сервером');
    } finally {
      setIsSavingGrade(false);
    }
  };

  const handleQuickToggleAttendance = async (dateKey, studentId) => {
    const session = attendanceSessions.find((s) => s.dateKey === dateKey);
    if (!session) return;

    const currentSet = new Set(
      Object.entries(session.records || {})
        .filter(([, v]) => Boolean(v))
        .map(([id]) => String(id))
    );
    const stStr = String(studentId);
    if (currentSet.has(stStr)) {
      currentSet.delete(stStr);
    } else {
      currentSet.add(stStr);
    }

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/journal/course/${courseId}/attendance/${dateKey}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ presentStudentIds: [...currentSet] }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(payload.sessions)) {
        setAttendanceSessions(payload.sessions);
      }
    } catch (err) {
      console.error('Помилка оновлення присутності в журналі:', err);
    }
  };

  const renderCellContent = (cell) => {
    if (!cell || cell.state === 'not_started') {
      return <span className="course-journal__dash">—</span>;
    }
    if (cell.state === 'in_progress') {
      return <span className="course-journal__badge course-journal__badge--progress">У процесі</span>;
    }
    if (cell.state === 'pending_review') {
      return <span className="course-journal__badge course-journal__badge--pending">На перевірці</span>;
    }
    return (
      <span className="course-journal__grade">
        {cell.formattedGrade || cell.grade}
      </span>
    );
  };

  return (
    <div className="course-detail__program-card course-journal">
      <div className="course-detail__item-viewer-header">
        <div>
          <h2 className="course-detail__program-title">Журнал курсу</h2>
          <p className="course-detail__program-meta">
            Учнів: {data.students.length} · Робіт у курсі: {data.works.length} · Записів присутності:{' '}
            {attendanceSessions.length}
          </p>
        </div>

        <button
          type="button"
          className="course-detail__back-btn"
          onClick={onClose}
        >
          До програми курсу
        </button>
      </div>

      <div className="course-journal__toolbar">
        <div className="course-detail__review-filters">
          <button
            type="button"
            className={`course-detail__review-filter-btn ${
              kindFilter === 'all' ? 'course-detail__review-filter-btn--active' : ''
            }`}
            onClick={() => setKindFilter('all')}
          >
            Усі роботи ({data.works.length})
          </button>
          <button
            type="button"
            className={`course-detail__review-filter-btn ${
              kindFilter === 'practice' ? 'course-detail__review-filter-btn--active' : ''
            }`}
            onClick={() => setKindFilter('practice')}
          >
            Практичні ({data.works.filter((w) => w.kind === 'practice').length})
          </button>
          <button
            type="button"
            className={`course-detail__review-filter-btn ${
              kindFilter === 'quiz' ? 'course-detail__review-filter-btn--active' : ''
            }`}
            onClick={() => setKindFilter('quiz')}
          >
            Тести ({data.works.filter((w) => w.kind === 'quiz').length})
          </button>
          <button
            type="button"
            className={`course-detail__review-filter-btn ${
              kindFilter === 'attendance' ? 'course-detail__review-filter-btn--active' : ''
            }`}
            onClick={() => setKindFilter('attendance')}
          >
            Присутність ({attendanceSessions.length})
          </button>
        </div>

        <input
          type="text"
          className="course-detail__field-input course-journal__search"
          placeholder="Пошук учня за ПІБ..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {activeCell && kindFilter !== 'attendance' && (
        <form className="course-journal__grade-modal" onSubmit={handleSaveGrade}>
          <div className="course-journal__grade-modal-head">
            <strong>
              {activeCell.studentName} — {activeCell.workTitle}
            </strong>
            <button
              type="button"
              className="course-detail__back-btn"
              onClick={() => setActiveCell(null)}
              disabled={isSavingGrade}
            >
              Скасувати
            </button>
          </div>

          <div className="course-detail__review-grade-row">
            <div className="course-detail__field-group">
              <label className="course-detail__field-label" htmlFor="journalGradeInput">
                Оцінка (1–12)
              </label>
              <input
                id="journalGradeInput"
                type="number"
                min={1}
                max={12}
                step="any"
                className="course-detail__field-input"
                value={gradeInput}
                onChange={(e) => setGradeInput(e.target.value)}
                disabled={isSavingGrade}
              />
            </div>

            <div className="course-detail__field-group">
              <label className="course-detail__field-label" htmlFor="journalCommentInput">
                Коментар викладача
              </label>
              <input
                id="journalCommentInput"
                type="text"
                className="course-detail__field-input"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                disabled={isSavingGrade}
              />
            </div>
          </div>

          {gradeError && <p className="course-detail__inline-error">{gradeError}</p>}

          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={isSavingGrade}
            >
              {isSavingGrade ? 'Збереження...' : 'Зберегти оцінку'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <p className="course-detail__section-desc">Завантаження журналу...</p>
      ) : errorMsg ? (
        <p className="course-detail__inline-error">{errorMsg}</p>
      ) : visibleStudents.length === 0 ? (
        <p className="course-detail__section-desc">Учнів у курсі не знайдено.</p>
      ) : kindFilter === 'attendance' ? (
        attendanceSessions.length === 0 ? (
          <p className="course-detail__section-desc">Записів присутності ще немає.</p>
        ) : (
          <div className="course-journal__table-wrap">
            <table className="course-journal__table">
              <thead>
                <tr>
                  <th className="course-journal__th course-journal__th--sticky-left">
                    Прізвище
                  </th>
                  {attendanceSessions.map((s) => (
                    <th
                      key={s.dateKey}
                      className="course-journal__th course-journal__th--work"
                      title={`Дата: ${s.dateKey}`}
                    >
                      <div className="course-journal__work-head">
                        <span className="course-journal__work-title">{s.dateKey}</span>
                        <span className="course-journal__work-kind">Присутність</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleStudents.map((st) => (
                  <tr key={st.id} className="course-journal__tr">
                    <td className="course-journal__td course-journal__td--sticky-left">
                      {st.fullName}
                    </td>
                    {attendanceSessions.map((s) => {
                      const isPresent = Boolean(s.records?.[st.id]);
                      return (
                        <td
                          key={s.dateKey}
                          className="course-journal__td course-journal__td--work course-journal__td--clickable"
                          title="Натисніть, щоб перемкнути присутність"
                          onClick={() => handleQuickToggleAttendance(s.dateKey, st.id)}
                        >
                          {isPresent ? (
                            <span className="course-attendance__plus">+</span>
                          ) : (
                            <span className="course-journal__dash">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : visibleWorks.length === 0 ? (
        <p className="course-detail__section-desc">У цьому курсі ще немає робіт обраного типу.</p>
      ) : (
        <div className="course-journal__table-wrap">
          <table className="course-journal__table">
            <thead>
              <tr>
                <th className="course-journal__th course-journal__th--sticky-left">
                  Учень
                </th>
                {visibleWorks.map((w) => (
                  <th
                    key={w.id}
                    className="course-journal__th course-journal__th--work"
                    title={`${w.title} (${w.kind === 'practice' ? 'Практична' : 'Тест'})`}
                  >
                    <div className="course-journal__work-head">
                      <span className="course-journal__work-title">{w.title}</span>
                      <span className="course-journal__work-kind">
                        {w.kind === 'practice' ? 'Практична' : 'Тест'}
                      </span>
                    </div>
                  </th>
                ))}
                <th className="course-journal__th course-journal__th--sticky-right">
                  Середній
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleStudents.map((st) => (
                <tr key={st.id} className="course-journal__tr">
                  <td className="course-journal__td course-journal__td--sticky-left">
                    {st.fullName}
                  </td>
                  {visibleWorks.map((w) => {
                    const cell = data.cells?.[st.id]?.[w.id] || { state: 'not_started' };
                    const clickable = Boolean(cell.recordId && cell.state !== 'not_started');

                    return (
                      <td
                        key={w.id}
                        className={`course-journal__td course-journal__td--work ${
                          clickable ? 'course-journal__td--clickable' : ''
                        }`}
                        title={
                          clickable
                            ? `${w.title}: натисніть, щоб виставити або змінити оцінку`
                            : w.title
                        }
                        onClick={() => clickable && openGradeEditor(st, w, cell)}
                      >
                        {renderCellContent(cell)}
                      </td>
                    );
                  })}
                  <td className="course-journal__td course-journal__td--sticky-right">
                    {st.avgGrade !== null && st.avgGrade !== undefined ? st.avgGrade : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
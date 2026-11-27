import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

function getTodayDateInput() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function CourseAttendancePanel({ courseId, onClose }) {
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // 1-ша колонка: створення відмітки на дату
  const [createDate, setCreateDate] = useState(getTodayDateInput);
  const [createPresentIds, setCreatePresentIds] = useState([]);
  const [isCreating, setIsCreating] = useState(false);

  // 2-га колонка: вибір дати
  const [selectedDateKey, setSelectedDateKey] = useState('');

  // 3-тя колонка: редагування вибраної дати
  const [editPresentIds, setEditPresentIds] = useState([]);
  const [isUpdating, setIsUpdating] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const syncEditFromSession = (dateKey, nextSessions) => {
    const found = (nextSessions || []).find((s) => s.dateKey === dateKey);
    if (!found) {
      setEditPresentIds([]);
      return;
    }
    const ids = Object.entries(found.records || {})
      .filter(([, isPresent]) => Boolean(isPresent))
      .map(([stId]) => String(stId));
    setEditPresentIds(ids);
  };

  const fetchAttendance = async (preferredDateKey = '') => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/journal/course/${courseId}/attendance`, {
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(data.message || 'Не вдалося завантажити дані присутності');
        return;
      }
      const nextStudents = Array.isArray(data.students) ? data.students : [];
      const nextSessions = Array.isArray(data.sessions) ? data.sessions : [];

      setStudents(nextStudents);
      setSessions(nextSessions);

      const activeKey = preferredDateKey || selectedDateKey || nextSessions[0]?.dateKey || '';
      setSelectedDateKey(activeKey);
      syncEditFromSession(activeKey, nextSessions);
    } catch (err) {
      console.error('Помилка завантаження присутності:', err);
      setLoadError('Помилка зʼєднання з сервером');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (courseId) {
      fetchAttendance();
    }
  }, [courseId]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.dateKey === selectedDateKey) || null,
    [sessions, selectedDateKey]
  );

  const allCreateChecked =
    students.length > 0 && students.every((st) => createPresentIds.includes(String(st.id)));

  const handleToggleCreateAll = () => {
    if (allCreateChecked) {
      setCreatePresentIds([]);
    } else {
      setCreatePresentIds(students.map((st) => String(st.id)));
    }
  };

  const handleToggleCreateStudent = (stId) => {
    const idStr = String(stId);
    setCreatePresentIds((prev) =>
      prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]
    );
  };

  const handleCreateAttendance = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    setIsCreating(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/journal/course/${courseId}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          date: createDate,
          presentStudentIds: createPresentIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося створити відмітку');
        return;
      }

      const nextStudents = Array.isArray(data.students) ? data.students : students;
      const nextSessions = Array.isArray(data.sessions) ? data.sessions : sessions;
      setStudents(nextStudents);
      setSessions(nextSessions);
      setSelectedDateKey(data.dateKey || createDate);
      syncEditFromSession(data.dateKey || createDate, nextSessions);
      setCreatePresentIds([]);
      setStatusMsg(`Присутність за ${data.dateKey || createDate} збережено`);
    } catch (err) {
      console.error('Помилка створення відмітки:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSelectDateSession = (dateKey) => {
    setSelectedDateKey(dateKey);
    syncEditFromSession(dateKey, sessions);
    setStatusMsg('');
    setErrorMsg('');
  };

  const handleToggleEditStudent = (stId) => {
    const idStr = String(stId);
    setEditPresentIds((prev) =>
      prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]
    );
  };

  const handleUpdateAttendance = async (e) => {
    e.preventDefault();
    if (!selectedDateKey) return;

    setStatusMsg('');
    setErrorMsg('');
    setIsUpdating(true);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/journal/course/${courseId}/attendance/${selectedDateKey}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            presentStudentIds: editPresentIds,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося оновити присутність');
        return;
      }

      const nextStudents = Array.isArray(data.students) ? data.students : students;
      const nextSessions = Array.isArray(data.sessions) ? data.sessions : sessions;
      setStudents(nextStudents);
      setSessions(nextSessions);
      syncEditFromSession(selectedDateKey, nextSessions);
      setStatusMsg(`Присутність за ${selectedDateKey} оновлено`);
    } catch (err) {
      console.error('Помилка оновлення присутності:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="course-detail__program-card course-attendance">
      <div className="course-detail__item-viewer-header">
        <div>
          <h2 className="course-detail__program-title">Відмічення присутності</h2>
          <p className="course-detail__program-meta">
            Учнів у курсі: {students.length} · Записів за датами: {sessions.length}
          </p>
        </div>

        <button type="button" className="course-detail__back-btn" onClick={onClose}>
          До програми курсу
        </button>
      </div>

      {statusMsg && <p className="course-detail__inline-status">{statusMsg}</p>}
      {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}
      {loadError && <p className="course-detail__inline-error">{loadError}</p>}

      {isLoading ? (
        <p className="course-detail__section-desc">Завантаження даних присутності...</p>
      ) : (
        <>
          <div className="course-editor-3col">
            {/* 1-ша колонка: створення присутності */}
            <form className="course-editor-col" onSubmit={handleCreateAttendance}>
              <h3 className="course-detail__lecture-heading">1. Нова відмітка</h3>

              <div className="course-detail__field-group">
                <label className="course-detail__field-label" htmlFor="attendanceCreateDate">
                  Дата
                </label>
                <input
                  id="attendanceCreateDate"
                  type="date"
                  className="course-detail__field-input"
                  value={createDate}
                  onChange={(e) => setCreateDate(e.target.value)}
                  disabled={isCreating}
                  required
                />
              </div>

              <div className="course-editor-select-bar">
                <button
                  type="button"
                  className="course-detail__back-btn"
                  disabled={students.length === 0 || isCreating}
                  onClick={handleToggleCreateAll}
                >
                  {allCreateChecked ? 'Зняти всіх' : 'Відмітити всіх'}
                </button>
                <span className="course-detail__program-meta">
                  Присутні: {createPresentIds.length} / {students.length}
                </span>
              </div>

              <div className="course-editor-candidates-box">
                {students.length === 0 ? (
                  <span className="course-detail__program-meta">Учнів у курсі немає.</span>
                ) : (
                  students.map((st) => {
                    const checked = createPresentIds.includes(String(st.id));
                    return (
                      <label key={st.id} className="course-editor-candidate-row">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCreateStudent(st.id)}
                          disabled={isCreating}
                        />
                        <span>{st.fullName}</span>
                      </label>
                    );
                  })
                )}
              </div>

              <button
                type="submit"
                className="course-detail__sidebar-btn course-detail__save-btn"
                disabled={isCreating || students.length === 0 || !createDate}
              >
                {isCreating ? 'Збереження...' : 'Зберегти відмітку'}
              </button>
            </form>

            {/* 2-га колонка: список дат та вибір для перегляду/редагування */}
            <div className="course-editor-col">
              <h3 className="course-detail__lecture-heading">2. Дати відміток</h3>

              {sessions.length === 0 ? (
                <p className="course-detail__section-desc">Відміток за датами ще немає.</p>
              ) : (
                <ul className="course-editor-member-list">
                  {sessions.map((s) => {
                    const isSelected = s.dateKey === selectedDateKey;
                    const presentCount = Object.values(s.records || {}).filter(Boolean).length;
                    const timeLabel = s.recordedAt
                      ? new Date(s.recordedAt).toLocaleTimeString('uk-UA', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                    return (
                      <li key={s.dateKey}>
                        <button
                          type="button"
                          className={`course-attendance__date-btn ${
                            isSelected ? 'course-attendance__date-btn--active' : ''
                          }`}
                          onClick={() => handleSelectDateSession(s.dateKey)}
                        >
                          <span>
                            <strong>{s.dateKey}</strong>
                            {timeLabel ? ` (${timeLabel})` : ''}
                          </span>
                          <span>
                            {presentCount} / {students.length}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 3-тя колонка: редагування відмітки за вибраною датою */}
            <form className="course-editor-col" onSubmit={handleUpdateAttendance}>
              <h3 className="course-detail__lecture-heading">
                3. Редагування {selectedDateKey ? `(${selectedDateKey})` : ''}
              </h3>

              {!activeSession ? (
                <p className="course-detail__section-desc">
                  Оберіть дату у 2-й колонці для редагування.
                </p>
              ) : (
                <>
                  <div className="course-editor-candidates-box">
                    {students.map((st) => {
                      const checked = editPresentIds.includes(String(st.id));
                      return (
                        <label key={st.id} className="course-editor-candidate-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleEditStudent(st.id)}
                            disabled={isUpdating}
                          />
                          <span>{st.fullName}</span>
                        </label>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    className="course-detail__sidebar-btn course-detail__save-btn"
                    disabled={isUpdating}
                  >
                    {isUpdating ? 'Оновлення...' : 'Оновити присутність'}
                  </button>
                </>
              )}
            </form>
          </div>

          {/* Таблиця присутності за вибраною датою (Прізвище, Дата, плюсики) */}
          {activeSession && students.length > 0 && (
            <div className="course-attendance__preview-table-wrap">
              <h3 className="course-detail__lecture-heading course-attendance__preview-heading">
                Таблиця присутності за {activeSession.dateKey}
              </h3>
              <table className="course-journal__table">
                <thead>
                  <tr>
                    <th className="course-journal__th">Прізвище</th>
                    <th className="course-journal__th course-journal__th--center">Дата</th>
                    <th className="course-journal__th course-journal__th--center">Присутність</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const isPresent = Boolean(activeSession.records?.[st.id]);
                    return (
                      <tr key={st.id} className="course-journal__tr">
                        <td className="course-journal__td">{st.fullName}</td>
                        <td className="course-journal__td course-journal__td--center">
                          {activeSession.dateKey}
                        </td>
                        <td className="course-journal__td course-journal__td--center">
                          {isPresent ? (
                            <span className="course-attendance__plus">+</span>
                          ) : (
                            <span className="course-journal__dash">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
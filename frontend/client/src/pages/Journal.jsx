import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import './Journal.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export default function JournalPage() {
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const role = user?.role || 'student';
  const isStaff = isAdmin || role === 'teacher';

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [board, setBoard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Для вчителя: 'grades' | 'attendance'
  const [teacherTab, setTeacherTab] = useState('grades');
  const [studentSearch, setStudentSearch] = useState('');

  // Для учня: 'grades' | 'attendance'
  const [studentTab, setStudentTab] = useState('grades');

  const fetchBoard = async (courseIdParam = '') => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const qs = courseIdParam
        ? `?courseId=${encodeURIComponent(courseIdParam)}`
        : '';
      const res = await fetch(`${API_BASE_URL}/api/journal/board${qs}`, {
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося завантажити журнал');
        return;
      }
      setBoard(data);
      if (data.selectedCourseId && !courseIdParam) {
        setSelectedCourseId(data.selectedCourseId);
      }
    } catch (err) {
      console.error('Помилка завантаження журналу:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchBoard('');
    } else {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  const handleCourseChange = (nextId) => {
    setSelectedCourseId(nextId);
    fetchBoard(nextId);
  };

  const handleToggleTeacherAttendance = async (dateKey, studentId) => {
    const courseId = board?.selectedCourseId || selectedCourseId;
    const session = (board?.attendanceSessions || []).find((s) => s.dateKey === dateKey);
    if (!courseId || !session) return;

    const presentSet = new Set(
      Object.entries(session.records || {})
        .filter(([, v]) => Boolean(v))
        .map(([id]) => String(id))
    );
    const stStr = String(studentId);
    if (presentSet.has(stStr)) {
      presentSet.delete(stStr);
    } else {
      presentSet.add(stStr);
    }

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/journal/course/${courseId}/attendance/${dateKey}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ presentStudentIds: [...presentSet] }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.sessions)) {
        setBoard((prev) => (prev ? { ...prev, attendanceSessions: data.sessions } : prev));
      }
    } catch (err) {
      console.error('Помилка оновлення присутності:', err);
    }
  };

  const filteredTeacherStudents = useMemo(() => {
    const list = board?.students || [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((st) => st.fullName.toLowerCase().includes(q));
  }, [board?.students, studentSearch]);

  const studentPresentCount = useMemo(() => {
    const rows = board?.attendanceRows || [];
    return rows.filter((r) => Boolean(r.present)).length;
  }, [board?.attendanceRows]);

  const renderWorkCell = (cell) => {
    if (!cell || cell.state === 'not_started') {
      return <span className="journal-page__dash">—</span>;
    }
    if (cell.state === 'in_progress') {
      return <span className="journal-page__badge journal-page__badge--progress">У процесі</span>;
    }
    if (cell.state === 'pending_review') {
      return <span className="journal-page__badge journal-page__badge--pending">На перевірці</span>;
    }
    return <span className="journal-page__grade">{cell.formattedGrade || cell.grade}</span>;
  };

  if (isLoadingAuth || isLoading) {
    return <PageLoader text="Завантаження журналу..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <MainLayout
      activeItem="/journal"
      onSelectItem={(path) => navigate(path)}
      onGoHome={() => navigate('/courses')}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="journal-page">
        <div className="journal-page__card">
          <div className="journal-page__header">
            <div className="journal-page__heading-group">
              <h1 className="journal-page__title">Журнал</h1>
              <p className="journal-page__subtitle">
                {isStaff
                  ? 'Оцінки та присутність учнів за обраною дисципліною'
                  : 'Ваші оцінки та відвідуваність за курсами'}
              </p>
            </div>

            <div className="journal-page__controls">
              <label className="journal-page__label" htmlFor="journalCourseSelect">
                {isStaff ? 'Дисципліна / курс:' : 'Курс:'}
              </label>
              <select
                id="journalCourseSelect"
                className="journal-page__select"
                value={selectedCourseId || (isStaff ? '' : 'all')}
                onChange={(e) => handleCourseChange(e.target.value)}
              >
                {!isStaff && <option value="all">Усі курси</option>}
                {(board?.courses || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && <p className="journal-page__error">{errorMsg}</p>}

          {isStaff ? (
            <>
              <div className="journal-page__toolbar">
                <div className="journal-page__tabs">
                  <button
                    type="button"
                    className={`journal-page__tab ${
                      teacherTab === 'grades' ? 'journal-page__tab--active' : ''
                    }`}
                    onClick={() => setTeacherTab('grades')}
                  >
                    Таблиця оцінок
                  </button>
                  <button
                    type="button"
                    className={`journal-page__tab ${
                      teacherTab === 'attendance' ? 'journal-page__tab--active' : ''
                    }`}
                    onClick={() => setTeacherTab('attendance')}
                  >
                    Таблиця присутності ({(board?.attendanceSessions || []).length})
                  </button>
                </div>

                <input
                  type="text"
                  className="journal-page__search"
                  placeholder="Пошук учня за ПІБ..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                />
              </div>

              {(board?.courses || []).length === 0 ? (
                <p className="journal-page__empty">Немає доступних дисциплін або курсів.</p>
              ) : filteredTeacherStudents.length === 0 ? (
                <p className="journal-page__empty">Учнів не знайдено.</p>
              ) : teacherTab === 'grades' ? (
                (board?.works || []).length === 0 ? (
                  <p className="journal-page__empty">У цій дисципліні ще немає робіт.</p>
                ) : (
                  <div className="journal-page__table-wrap">
                    <table className="journal-page__table">
                      <thead>
                        <tr>
                          <th className="journal-page__th journal-page__th--sticky-left">
                            Учень
                          </th>
                          {(board?.works || []).map((w) => (
                            <th
                              key={w.id}
                              className="journal-page__th journal-page__th--work"
                              title={w.title}
                            >
                              <div className="journal-page__work-head">
                                <span className="journal-page__work-title">{w.title}</span>
                                <span className="journal-page__work-sub">
                                  {w.kind === 'practice' ? 'Практична' : 'Тест'}
                                </span>
                              </div>
                            </th>
                          ))}
                          <th className="journal-page__th journal-page__th--sticky-right">
                            Середній
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTeacherStudents.map((st) => (
                          <tr key={st.id} className="journal-page__tr">
                            <td className="journal-page__td journal-page__td--sticky-left">
                              {st.fullName}
                            </td>
                            {(board?.works || []).map((w) => {
                              const cell = board?.cells?.[st.id]?.[w.id] || {
                                state: 'not_started',
                              };
                              return (
                                <td key={w.id} className="journal-page__td journal-page__td--work">
                                  {renderWorkCell(cell)}
                                </td>
                              );
                            })}
                            <td className="journal-page__td journal-page__td--sticky-right">
                              {st.avgGrade !== null && st.avgGrade !== undefined
                                ? st.avgGrade
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (board?.attendanceSessions || []).length === 0 ? (
                <p className="journal-page__empty">
                  Записів присутності за цією дисципліною ще немає.
                </p>
              ) : (
                <div className="journal-page__table-wrap">
                  <table className="journal-page__table">
                    <thead>
                      <tr>
                        <th className="journal-page__th journal-page__th--sticky-left">
                          Прізвище
                        </th>
                        {(board?.attendanceSessions || []).map((s) => (
                          <th
                            key={s.dateKey}
                            className="journal-page__th journal-page__th--work"
                            title={`Дата: ${s.dateKey}`}
                          >
                            <div className="journal-page__work-head">
                              <span className="journal-page__work-title">{s.dateKey}</span>
                              <span className="journal-page__work-sub">Присутність</span>
                            </div>
                          </th>
                        ))}
                        <th className="journal-page__th journal-page__th--sticky-right">
                          Разом +
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTeacherStudents.map((st) => {
                        const totalPlus = (board?.attendanceSessions || []).filter(
                          (s) => Boolean(s.records?.[st.id])
                        ).length;

                        return (
                          <tr key={st.id} className="journal-page__tr">
                            <td className="journal-page__td journal-page__td--sticky-left">
                              {st.fullName}
                            </td>
                            {(board?.attendanceSessions || []).map((s) => {
                              const isPresent = Boolean(s.records?.[st.id]);
                              return (
                                <td
                                  key={s.dateKey}
                                  className="journal-page__td journal-page__td--work journal-page__td--clickable"
                                  title="Натисніть, щоб перемкнути присутність"
                                  onClick={() => handleToggleTeacherAttendance(s.dateKey, st.id)}
                                >
                                  {isPresent ? (
                                    <span className="journal-page__plus">+</span>
                                  ) : (
                                    <span className="journal-page__dash">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="journal-page__td journal-page__td--sticky-right">
                              {totalPlus} / {(board?.attendanceSessions || []).length}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="journal-page__toolbar">
                <div className="journal-page__tabs">
                  <button
                    type="button"
                    className={`journal-page__tab ${
                      studentTab === 'grades' ? 'journal-page__tab--active' : ''
                    }`}
                    onClick={() => setStudentTab('grades')}
                  >
                    Мої оцінки ({(board?.gradeRows || []).length})
                  </button>
                  <button
                    type="button"
                    className={`journal-page__tab ${
                      studentTab === 'attendance' ? 'journal-page__tab--active' : ''
                    }`}
                    onClick={() => setStudentTab('attendance')}
                  >
                    Моя відвідуваність ({(board?.attendanceRows || []).length})
                  </button>
                </div>

                {studentTab === 'grades' ? (
                  <div className="journal-page__avg-pill">
                    Середній бал:{' '}
                    <strong>
                      {board?.avgGrade !== null && board?.avgGrade !== undefined
                        ? board.avgGrade
                        : '—'}
                    </strong>
                  </div>
                ) : (
                  <div className="journal-page__avg-pill">
                    Присутній: <strong>{studentPresentCount}</strong> /{' '}
                    <strong>{(board?.attendanceRows || []).length}</strong>
                  </div>
                )}
              </div>

              {studentTab === 'grades' ? (
                (board?.gradeRows || []).length === 0 ? (
                  <p className="journal-page__empty">Оцінок та робіт за обраним курсом ще немає.</p>
                ) : (
                  <div className="journal-page__table-wrap">
                    <table className="journal-page__table journal-page__table--full">
                      <thead>
                        <tr>
                          <th className="journal-page__th journal-page__th--sticky-left">Курс</th>
                          <th className="journal-page__th journal-page__th--left">Робота</th>
                          <th className="journal-page__th journal-page__th--center">Тип</th>
                          <th className="journal-page__th journal-page__th--center">
                            Оцінка / статус
                          </th>
                          <th className="journal-page__th journal-page__th--sticky-right">
                            Коментар
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {(board?.gradeRows || []).map((row) => (
                          <tr key={`${row.kind}-${row.id}`} className="journal-page__tr">
                            <td className="journal-page__td journal-page__td--sticky-left">
                              {row.courseTitle}
                            </td>
                            <td className="journal-page__td journal-page__td--bold">{row.title}</td>
                            <td className="journal-page__td journal-page__td--center">
                              {row.kind === 'practice' ? 'Практична' : 'Тест'}
                            </td>
                            <td className="journal-page__td journal-page__td--center">
                              {renderWorkCell(row)}
                            </td>
                            <td className="journal-page__td journal-page__td--sticky-right">
                              {row.teacherComment || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (board?.attendanceRows || []).length === 0 ? (
                <p className="journal-page__empty">
                  Записів відвідуваності за обраним курсом ще немає.
                </p>
              ) : (
                <div className="journal-page__table-wrap">
                  <table className="journal-page__table journal-page__table--full">
                    <thead>
                      <tr>
                        <th className="journal-page__th journal-page__th--sticky-left">Курс</th>
                        <th className="journal-page__th journal-page__th--center">Дата</th>
                        <th className="journal-page__th journal-page__th--sticky-right">
                          Присутність
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(board?.attendanceRows || []).map((att) => (
                        <tr key={att.id} className="journal-page__tr">
                          <td className="journal-page__td journal-page__td--sticky-left">
                            {att.courseTitle}
                          </td>
                          <td className="journal-page__td journal-page__td--center">{att.dateKey}</td>
                          <td className="journal-page__td journal-page__td--sticky-right">
                            {att.present ? (
                              <span className="journal-page__plus">+</span>
                            ) : (
                              <span className="journal-page__dash">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </MainLayout>
  );
}
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './AdminClasses.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export default function AdminClassesPage() {
  const { isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/admin');
  const [classesList, setClassesList] = useState([]);
  const [subgroupsList, setSubgroupsList] = useState([]);
  const [studentsList, setStudentsList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // 1-й блок: вибір та створення класу / підгрупи
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubgroupId, setSelectedSubgroupId] = useState(''); // '' = весь клас
  const [newClassName, setNewClassName] = useState('');
  const [newClassGrade, setNewClassGrade] = useState('5');
  const [newSubgroupTitle, setNewSubgroupTitle] = useState('');
  const [isCreatingTarget, setIsCreatingTarget] = useState(false);

  // 2-й блок: видалення учня
  const [removingStudentId, setRemovingStudentId] = useState('');

  // 3-й блок: пошук та доєднання учнів
  const [roleFilter, setRoleFilter] = useState('student');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubgroupId, setFilterSubgroupId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);
  const [isAddingStudents, setIsAddingStudents] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const applyServerPayload = (data, keepClassId = '') => {
    const nextClasses = Array.isArray(data.classes) ? data.classes : [];
    const nextSubgroups = Array.isArray(data.subgroups) ? data.subgroups : [];
    const nextStudents = Array.isArray(data.students) ? data.students : [];

    setClassesList(nextClasses);
    setSubgroupsList(nextSubgroups);
    setStudentsList(nextStudents);

    const targetClassId = keepClassId || selectedClassId || nextClasses[0]?.id || '';
    setSelectedClassId(targetClassId);

    setSelectedSubgroupId((prevSg) => {
      if (!prevSg) return '';
      return nextSubgroups.some(
        (sg) => String(sg.id) === String(prevSg) && String(sg.classId) === String(targetClassId)
      )
        ? prevSg
        : '';
    });
  };

  useEffect(() => {
    if (isLoadingAuth || !isAuthenticated || !isAdmin) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchData() {
      setIsLoading(true);
      setLoadError('');
      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/classes`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) setLoadError(data.message || 'Не вдалося завантажити дані');
          return;
        }
        if (!cancelled) {
          const nextClasses = Array.isArray(data.classes) ? data.classes : [];
          setClassesList(nextClasses);
          setSubgroupsList(Array.isArray(data.subgroups) ? data.subgroups : []);
          setStudentsList(Array.isArray(data.students) ? data.students : []);
          if (nextClasses.length > 0) {
            setSelectedClassId(nextClasses[0].id);
          }
        }
      } catch (err) {
        console.error('Помилка завантаження адмінки класів:', err);
        if (!cancelled) setLoadError('Помилка зʼєднання з сервером');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [isLoadingAuth, isAuthenticated, isAdmin]);

  const classSubgroups = useMemo(
    () => subgroupsList.filter((sg) => String(sg.classId) === String(selectedClassId)),
    [subgroupsList, selectedClassId]
  );

  const filterSubgroups = useMemo(() => {
    if (!filterClassId) return subgroupsList;
    return subgroupsList.filter((sg) => String(sg.classId) === String(filterClassId));
  }, [subgroupsList, filterClassId]);

  const activeTargetIdsSet = useMemo(() => {
    if (selectedSubgroupId) {
      const sg = subgroupsList.find((s) => String(s.id) === String(selectedSubgroupId));
      return new Set((sg?.studentIds || []).map(String));
    }
    const cls = classesList.find((c) => String(c.id) === String(selectedClassId));
    return new Set((cls?.studentIds || []).map(String));
  }, [classesList, subgroupsList, selectedClassId, selectedSubgroupId]);

  // Учні, які вже додані до обраного класу або підгрупи
  const enrolledStudents = useMemo(
    () => studentsList.filter((st) => activeTargetIdsSet.has(String(st.id))),
    [studentsList, activeTargetIdsSet]
  );

  // Кандидати, ще не додані до обраного класу/підгрупи
  const availableCandidates = useMemo(() => {
    if (roleFilter !== 'student') return [];
    const q = searchQuery.trim().toLowerCase();

    return studentsList.filter((st) => {
      if (activeTargetIdsSet.has(String(st.id))) return false;
      if (filterClassId && String(st.classId) !== String(filterClassId)) return false;
      if (
        filterSubgroupId &&
        !(Array.isArray(st.subgroupIds) && st.subgroupIds.includes(String(filterSubgroupId)))
      ) {
        return false;
      }
      if (q && !st.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [
    studentsList,
    roleFilter,
    activeTargetIdsSet,
    filterClassId,
    filterSubgroupId,
    searchQuery,
  ]);

  const allFilteredSelected =
    availableCandidates.length > 0 &&
    availableCandidates.every((st) => selectedCandidateIds.includes(String(st.id)));

  const handleToggleSelectAll = () => {
    const ids = availableCandidates.map((st) => String(st.id));
    if (allFilteredSelected) {
      setSelectedCandidateIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedCandidateIds((prev) => [...new Set([...prev, ...ids])]);
    }
  };

  const handleToggleCandidate = (stId) => {
    const idStr = String(stId);
    setSelectedCandidateIds((prev) =>
      prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]
    );
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    setIsCreatingTarget(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/classes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newClassName.trim(),
          grade: Number(newClassGrade),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося створити клас');
        return;
      }
      setNewClassName('');
      setStatusMsg('Клас створено');
      const refreshRes = await fetch(`${API_BASE_URL}/api/admin/classes`, {
        credentials: 'include',
      });
      const refreshData = await refreshRes.json().catch(() => ({}));
      if (refreshRes.ok) {
        applyServerPayload(refreshData, data.classItem?.id || '');
      }
    } catch (err) {
      console.error('Помилка створення класу:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsCreatingTarget(false);
    }
  };

  const handleCreateSubgroup = async (e) => {
    e.preventDefault();
    if (!selectedClassId) return;
    setStatusMsg('');
    setErrorMsg('');
    setIsCreatingTarget(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/admin/classes/${selectedClassId}/subgroups`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ title: newSubgroupTitle.trim() }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося створити підгрупу');
        return;
      }
      setNewSubgroupTitle('');
      setStatusMsg('Підгрупу створено');
      const refreshRes = await fetch(`${API_BASE_URL}/api/admin/classes`, {
        credentials: 'include',
      });
      const refreshData = await refreshRes.json().catch(() => ({}));
      if (refreshRes.ok) {
        applyServerPayload(refreshData, selectedClassId);
        if (data.subgroup?.id) setSelectedSubgroupId(data.subgroup.id);
      }
    } catch (err) {
      console.error('Помилка створення підгрупи:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsCreatingTarget(false);
    }
  };

  const handleAddSelected = async () => {
    if (!selectedClassId || selectedCandidateIds.length === 0) return;
    setStatusMsg('');
    setErrorMsg('');
    setIsAddingStudents(true);

    const endpoint = selectedSubgroupId
      ? `${API_BASE_URL}/api/admin/classes/${selectedClassId}/subgroups/${selectedSubgroupId}/members`
      : `${API_BASE_URL}/api/admin/classes/${selectedClassId}/members`;

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ addStudentIds: selectedCandidateIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося додати учнів');
        return;
      }
      applyServerPayload(data, selectedClassId);
      setSelectedCandidateIds([]);
      setStatusMsg('Учнів додано');
    } catch (err) {
      console.error('Помилка додавання учнів:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setIsAddingStudents(false);
    }
  };

  const handleRemoveStudent = async (studentId) => {
    if (!selectedClassId) return;
    setStatusMsg('');
    setErrorMsg('');
    setRemovingStudentId(String(studentId));

    const endpoint = selectedSubgroupId
      ? `${API_BASE_URL}/api/admin/classes/${selectedClassId}/subgroups/${selectedSubgroupId}/members`
      : `${API_BASE_URL}/api/admin/classes/${selectedClassId}/members`;

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ removeStudentIds: [studentId] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося видалити учня');
        return;
      }
      applyServerPayload(data, selectedClassId);
      setStatusMsg('Учня видалено');
    } catch (err) {
      console.error('Помилка видалення учня:', err);
      setErrorMsg('Помилка зʼєднання з сервером');
    } finally {
      setRemovingStudentId('');
    }
  };

  if (isLoadingAuth) {
    return <div>Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={() => setActiveItem('/admin')}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="admin-classes-page">
        <button
          type="button"
          className="admin-classes-page__back-btn"
          onClick={() => navigate('/admin')}
        >
          ← Назад в адмінку
        </button>

        <h1 className="admin-classes-page__title">Класи та підгрупи</h1>

        {statusMsg && <p className="admin-classes-page__status">{statusMsg}</p>}
        {errorMsg && <p className="admin-classes-page__error">{errorMsg}</p>}
        {loadError && <p className="admin-classes-page__error">{loadError}</p>}

        {isLoading ? (
          <p>Завантаження...</p>
        ) : (
          <div className="admin-classes-page__grid">
            {/* 1-й блок: вибір і створення класу та підгрупи */}
            <div className="admin-classes-page__col">
              <h2 className="admin-classes-page__col-title">Клас та підгрупа</h2>

              <div className="admin-classes-page__field">
                <label htmlFor="adminSelectClass">Клас</label>
                <select
                  id="adminSelectClass"
                  className="admin-classes-page__control"
                  value={selectedClassId}
                  onChange={(e) => {
                    setSelectedClassId(e.target.value);
                    setSelectedSubgroupId('');
                    setSelectedCandidateIds([]);
                  }}
                >
                  {classesList.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-classes-page__field">
                <label htmlFor="adminSelectSubgroup">Підгрупа (необов&apos;язково)</label>
                <select
                  id="adminSelectSubgroup"
                  className="admin-classes-page__control"
                  value={selectedSubgroupId}
                  onChange={(e) => {
                    setSelectedSubgroupId(e.target.value);
                    setSelectedCandidateIds([]);
                  }}
                >
                  <option value="">Весь клас</option>
                  {classSubgroups.map((sg) => (
                    <option key={sg.id} value={sg.id}>
                      {sg.title}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleCreateClass} className="admin-classes-page__subbox">
                <div className="admin-classes-page__subbox-title">Новий клас</div>
                <input
                  type="text"
                  className="admin-classes-page__control"
                  placeholder="Назва (наприклад, 9-А)"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  disabled={isCreatingTarget}
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  className="admin-classes-page__control"
                  placeholder="Паралель (1–12)"
                  value={newClassGrade}
                  onChange={(e) => setNewClassGrade(e.target.value)}
                  disabled={isCreatingTarget}
                />
                <button
                  type="submit"
                  className="admin-classes-page__btn"
                  disabled={isCreatingTarget || !newClassName.trim()}
                >
                  Створити клас
                </button>
              </form>

              <form onSubmit={handleCreateSubgroup} className="admin-classes-page__subbox">
                <div className="admin-classes-page__subbox-title">Нова підгрупа</div>
                <input
                  type="text"
                  className="admin-classes-page__control"
                  placeholder="Назва підгрупи (наприклад, 1 підгрупа)"
                  value={newSubgroupTitle}
                  onChange={(e) => setNewSubgroupTitle(e.target.value)}
                  disabled={isCreatingTarget || !selectedClassId}
                />
                <button
                  type="submit"
                  className="admin-classes-page__btn"
                  disabled={isCreatingTarget || !selectedClassId || !newSubgroupTitle.trim()}
                >
                  Створити підгрупу
                </button>
              </form>
            </div>

            {/* 2-й блок: учні вже в класі / підгрупі */}
            <div className="admin-classes-page__col">
              <h2 className="admin-classes-page__col-title">
                У складі ({enrolledStudents.length})
              </h2>

              {enrolledStudents.length === 0 ? (
                <p className="admin-classes-page__empty">Учнів ще не додано.</p>
              ) : (
                <ul className="admin-classes-page__list">
                  {enrolledStudents.map((st) => (
                    <li key={st.id} className="admin-classes-page__row">
                      <span className="admin-classes-page__name">{st.fullName}</span>
                      <button
                        type="button"
                        className="admin-classes-page__remove-btn"
                        aria-label={`Видалити ${st.fullName}`}
                        title="Видалити"
                        disabled={removingStudentId === String(st.id)}
                        onClick={() => handleRemoveStudent(st.id)}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 3-й блок: фільтри, пошук та додавання учнів */}
            <div className="admin-classes-page__col">
              <h2 className="admin-classes-page__col-title">Додати учнів</h2>

              <div className="admin-classes-page__field">
                <label htmlFor="candidateRoleSelect">Роль</label>
                <select
                  id="candidateRoleSelect"
                  className="admin-classes-page__control"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setSelectedCandidateIds([]);
                  }}
                >
                  <option value="student">Учень</option>
                </select>
              </div>

              <div className="admin-classes-page__field">
                <label htmlFor="candidateClassFilter">Клас</label>
                <select
                  id="candidateClassFilter"
                  className="admin-classes-page__control"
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

              <div className="admin-classes-page__field">
                <label htmlFor="candidateSubgroupFilter">Підгрупа</label>
                <select
                  id="candidateSubgroupFilter"
                  className="admin-classes-page__control"
                  value={filterSubgroupId}
                  onChange={(e) => setFilterSubgroupId(e.target.value)}
                >
                  <option value="">Усі підгрупи</option>
                  {filterSubgroups.map((sg) => (
                    <option key={sg.id} value={sg.id}>
                      {sg.label || sg.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-classes-page__field">
                <label htmlFor="candidateSearchInput">Пошук за ПІБ</label>
                <input
                  id="candidateSearchInput"
                  type="text"
                  className="admin-classes-page__control"
                  placeholder="Введіть ПІБ..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="admin-classes-page__select-bar">
                <button
                  type="button"
                  className="admin-classes-page__btn"
                  disabled={availableCandidates.length === 0}
                  onClick={handleToggleSelectAll}
                >
                  {allFilteredSelected ? 'Зняти вибір усіх' : 'Вибрати всіх'}
                </button>
                <span className="admin-classes-page__count">
                  Обрано: {selectedCandidateIds.length}
                </span>
              </div>

              <div className="admin-classes-page__candidates">
                {availableCandidates.length === 0 ? (
                  <p className="admin-classes-page__empty">Немає доступних учнів.</p>
                ) : (
                  availableCandidates.map((st) => {
                    const checked = selectedCandidateIds.includes(String(st.id));
                    return (
                      <label key={st.id} className="admin-classes-page__candidate-row">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCandidate(st.id)}
                        />
                        <span className="admin-classes-page__name">{st.fullName}</span>
                        {st.className && (
                          <span className="admin-classes-page__meta">{st.className}</span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                className="admin-classes-page__btn admin-classes-page__btn--primary"
                disabled={selectedCandidateIds.length === 0 || isAddingStudents || !selectedClassId}
                onClick={handleAddSelected}
              >
                {isAddingStudents
                  ? 'Додавання...'
                  : `Додати (${selectedCandidateIds.length})`}
              </button>
            </div>
          </div>
        )}
      </section>
    </MainLayout>
  );
}
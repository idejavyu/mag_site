import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import './CreateActivity.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const ACTIVITY_TYPES = [
  { value: 'course', label: 'Курс' },
  { value: 'olympiad', label: 'Олімпіада' },
  { value: 'event', label: 'Захід' },
  { value: 'club', label: 'Гурток' },
  { value: 'other', label: 'Інше' },
];

const THEME_IDS = ['blue', 'green', 'amber', 'purple', 'rose', 'teal'];

export default function CreateActivityPage() {
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/courses');

  // Дані з БД
  const [subjects, setSubjects] = useState([]);
  const [parallels, setParallels] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [subgroupsList, setSubgroupsList] = useState([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState('');

  // Стан форми
  const [activityType, setActivityType] = useState('course');
  const [subjectId, setSubjectId] = useState('');

  // Для курсу: паралель -> вибір класу або підгрупи
  const [parallel, setParallel] = useState('');
  const [courseTargetKind, setCourseTargetKind] = useState('class'); // 'class' | 'subgroup'
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubgroupId, setSelectedSubgroupId] = useState('');

  // Для олімпіади та заходу
  const [eventTargetKind, setEventTargetKind] = useState('class'); // 'class' | 'subgroup'
  const [eventTargetId, setEventTargetId] = useState('');
  const [hasStartTime, setHasStartTime] = useState(false);
  const [startDateTime, setStartDateTime] = useState('');

  const [description, setDescription] = useState('');
  const [selectedTheme, setSelectedTheme] = useState('blue');

  // Стан відправки
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const role = user?.role || 'student';
  const canManage = isAdmin || role === 'teacher';

  useEffect(() => {
    let isCancelled = false;

    async function loadMeta() {
      setIsLoadingMeta(true);
      setMetaError('');

      try {
        const response = await fetch(`${API_BASE_URL}/api/meta`, {
          credentials: 'include',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (!isCancelled) {
            setMetaError(data.message || 'Не вдалося завантажити дані для форми');
          }
          return;
        }

        if (isCancelled) return;

        const loadedSubjects = data.subjects || [];
        setSubjects(loadedSubjects);
        setParallels(data.parallels || []);
        setClassesList(data.classes || []);
        setSubgroupsList(data.subgroups || []);

        if (loadedSubjects.length > 0) {
          setSubjectId(loadedSubjects[0].id);
        }
      } catch (error) {
        console.error('Помилка запиту метаданих діяльності:', error);
        if (!isCancelled) {
          setMetaError("Помилка з'єднання з сервером");
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingMeta(false);
        }
      }
    }

    if (isAuthenticated && canManage) {
      loadMeta();
    } else {
      setIsLoadingMeta(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated, canManage]);

  const isCourse = activityType === 'course';
  const isOlympiadOrEvent = activityType === 'olympiad' || activityType === 'event';
  const hasSelectedParallel = Boolean(parallel);

  // Класи обраної паралелі з БД
  const availableClasses = useMemo(() => {
    if (!hasSelectedParallel) return [];
    return classesList.filter((cls) => String(cls.grade) === String(parallel));
  }, [classesList, hasSelectedParallel, parallel]);

  // Підгрупи, які належать до класів обраної паралелі
  const availableSubgroups = useMemo(() => {
    if (!hasSelectedParallel) return [];
    const parallelClassIds = new Set(availableClasses.map((cls) => String(cls.id)));
    return subgroupsList.filter((sg) => parallelClassIds.has(String(sg.classId)));
  }, [availableClasses, hasSelectedParallel, subgroupsList]);

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  const resetCourseGroupSelection = () => {
    setCourseTargetKind('class');
    setSelectedClassId('');
    setSelectedSubgroupId('');
  };

  const clearFeedback = () => {
    if (errorMessage) setErrorMessage('');
    if (successMessage) setSuccessMessage('');
  };

  const handleTypeChange = (nextType) => {
    clearFeedback();
    setActivityType(nextType);
    setParallel('');
    resetCourseGroupSelection();
    setEventTargetKind('class');
    setEventTargetId('');

    if (nextType !== 'olympiad' && nextType !== 'event') {
      setHasStartTime(false);
      setStartDateTime('');
    }
  };

  const handleParallelChange = (nextParallel) => {
    clearFeedback();
    setParallel(nextParallel);
    resetCourseGroupSelection();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const payload = {
      type: activityType,
      subjectId: isCourse ? subjectId || null : null,
      parallel: isCourse && hasSelectedParallel ? Number(parallel) : null,
      classId:
        isCourse && hasSelectedParallel && courseTargetKind === 'class'
          ? selectedClassId || null
          : isOlympiadOrEvent && eventTargetKind === 'class'
            ? eventTargetId || null
            : null,
      subgroupId:
        isCourse && hasSelectedParallel && courseTargetKind === 'subgroup'
          ? selectedSubgroupId || null
          : isOlympiadOrEvent && eventTargetKind === 'subgroup'
            ? eventTargetId || null
            : null,
      startDate: isOlympiadOrEvent && hasStartTime ? startDateTime || null : null,
      description: description.trim(),
      theme: selectedTheme,
      isPublished: false,
    };

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/meta`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(data.message || 'Помилка під час створення діяльності');
        return;
      }

      setSuccessMessage(data.message || 'Діяльність успішно створено');
      navigate('/courses', { replace: true });
    } catch (error) {
      console.error('Помилка запиту створення діяльності:', error);
      setErrorMessage("Помилка з'єднання з сервером");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingAuth || isLoadingMeta) {
    return <PageLoader text="Завантаження даних..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!canManage) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="create-activity-page">
        <nav className="create-activity-page__breadcrumbs" aria-label="Навігація шляхом">
          <button
            type="button"
            className="create-activity-page__breadcrumb-btn"
            onClick={() => navigate('/courses')}
          >
            Курси
          </button>
          <span>/</span>
          <span>Створення діяльності</span>
        </nav>

        <h1 className="create-activity-page__title">Створення нової діяльності</h1>
        <p className="create-activity-page__subtitle">Короткий опис діяльності</p>

        {metaError && (
          <div role="alert" className="create-activity-page__subtitle">
            {metaError}
          </div>
        )}

        <form className="create-activity-page__form" onSubmit={handleSubmit}>
          <div className="create-activity-page__field">
            <label htmlFor="activityType">Тип діяльності</label>
            <select
              id="activityType"
              className="create-activity-page__control"
              value={activityType}
              onChange={(e) => handleTypeChange(e.target.value)}
              disabled={isSubmitting}
            >
              {ACTIVITY_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {isCourse && (
            <>
              <div className="create-activity-page__field">
                <label htmlFor="subjectSelect">Дисципліна</label>
                <select
                  id="subjectSelect"
                  className="create-activity-page__control"
                  value={subjectId}
                  onChange={(e) => {
                    clearFeedback();
                    setSubjectId(e.target.value);
                  }}
                  disabled={isSubmitting}
                >
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="create-activity-page__field">
                <label htmlFor="parallelSelect">Паралель</label>
                <select
                  id="parallelSelect"
                  className="create-activity-page__control"
                  value={parallel}
                  onChange={(e) => handleParallelChange(e.target.value)}
                  disabled={isSubmitting}
                >
                  <option value="">Без паралелі групи</option>
                  {parallels.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasSelectedParallel && (
                <div className="create-activity-page__row-2">
                  <div className="create-activity-page__field">
                    <label htmlFor="courseTargetKind">Закріпити за</label>
                    <select
                      id="courseTargetKind"
                      className="create-activity-page__control"
                      value={courseTargetKind}
                      onChange={(e) => {
                        clearFeedback();
                        setCourseTargetKind(e.target.value);
                        setSelectedClassId('');
                        setSelectedSubgroupId('');
                      }}
                      disabled={isSubmitting}
                    >
                      <option value="class">Класом</option>
                      <option value="subgroup">Підгрупою</option>
                    </select>
                  </div>

                  {courseTargetKind === 'class' ? (
                    <div className="create-activity-page__field">
                      <label htmlFor="courseClassSelect">Клас</label>
                      <select
                        id="courseClassSelect"
                        className="create-activity-page__control"
                        value={selectedClassId}
                        onChange={(e) => {
                          clearFeedback();
                          setSelectedClassId(e.target.value);
                        }}
                        disabled={isSubmitting}
                      >
                        <option value="">Оберіть клас...</option>
                        {availableClasses.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="create-activity-page__field">
                      <label htmlFor="courseSubgroupSelect">Підгрупа</label>
                      <select
                        id="courseSubgroupSelect"
                        className="create-activity-page__control"
                        value={selectedSubgroupId}
                        onChange={(e) => {
                          clearFeedback();
                          setSelectedSubgroupId(e.target.value);
                        }}
                        disabled={isSubmitting}
                      >
                        <option value="">Оберіть підгрупу...</option>
                        {availableSubgroups.map((sg) => (
                          <option key={sg.id} value={sg.id}>
                            {sg.label || sg.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {isOlympiadOrEvent && (
            <>
              <div className="create-activity-page__row-2">
                <div className="create-activity-page__field">
                  <label htmlFor="eventTargetKind">Закріпити за</label>
                  <select
                    id="eventTargetKind"
                    className="create-activity-page__control"
                    value={eventTargetKind}
                    onChange={(e) => {
                      clearFeedback();
                      setEventTargetKind(e.target.value);
                      setEventTargetId('');
                    }}
                    disabled={isSubmitting}
                  >
                    <option value="class">Класом</option>
                    <option value="subgroup">Підгрупою</option>
                  </select>
                </div>

                <div className="create-activity-page__field">
                  <label htmlFor="eventTargetSelect">
                    {eventTargetKind === 'class' ? 'Клас' : 'Підгрупа'}
                  </label>
                  <select
                    id="eventTargetSelect"
                    className="create-activity-page__control"
                    value={eventTargetId}
                    onChange={(e) => {
                      clearFeedback();
                      setEventTargetId(e.target.value);
                    }}
                    disabled={isSubmitting}
                  >
                    <option value="">Без закріплення</option>
                    {eventTargetKind === 'class'
                      ? classesList.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))
                      : subgroupsList.map((sg) => (
                          <option key={sg.id} value={sg.id}>
                            {sg.label || sg.title}
                          </option>
                        ))}
                  </select>
                </div>
              </div>

              <div className="create-activity-page__checkbox-row">
                <input
                  id="hasStartTime"
                  type="checkbox"
                  checked={hasStartTime}
                  onChange={(e) => {
                    clearFeedback();
                    setHasStartTime(e.target.checked);
                    if (!e.target.checked) setStartDateTime('');
                  }}
                  disabled={isSubmitting}
                />
                <label htmlFor="hasStartTime" className="create-activity-page__checkbox-label">
                  Призначити час початку
                </label>
              </div>

              {hasStartTime && (
                <div className="create-activity-page__field">
                  <label htmlFor="startDateTime">Дата та час початку</label>
                  <input
                    id="startDateTime"
                    type="datetime-local"
                    className="create-activity-page__control"
                    value={startDateTime}
                    onChange={(e) => {
                      clearFeedback();
                      setStartDateTime(e.target.value);
                    }}
                    disabled={isSubmitting}
                  />
                </div>
              )}
            </>
          )}

          <div className="create-activity-page__field">
            <label htmlFor="activityDescription">Опис</label>
            <textarea
              id="activityDescription"
              className="create-activity-page__control create-activity-page__textarea"
              value={description}
              onChange={(e) => {
                clearFeedback();
                setDescription(e.target.value);
              }}
              placeholder="Короткий опис діяльності..."
              disabled={isSubmitting}
            />
          </div>

          <div className="create-activity-page__field">
            <label>Оформлення</label>
            <div className="create-activity-page__themes" role="group" aria-label="Вибір кольору оформлення">
              {THEME_IDS.map((themeId) => (
                <button
                  key={themeId}
                  type="button"
                  aria-label={`Колір ${themeId}`}
                  className={`create-activity-page__theme-btn ${
                    selectedTheme === themeId ? 'create-activity-page__theme-btn--active' : ''
                  }`}
                  onClick={() => {
                    clearFeedback();
                    setSelectedTheme(themeId);
                  }}
                  disabled={isSubmitting}
                >
                  <span
                    className={`create-activity-page__theme-swatch create-activity-page__theme-swatch--${themeId}`}
                  />
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div role="alert" className="create-activity-page__subtitle">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div role="status" className="create-activity-page__subtitle">
              {successMessage}
            </div>
          )}

          <div className="create-activity-page__actions">
            <button
              type="submit"
              className="create-activity-page__btn create-activity-page__btn--primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Збереження...' : 'Створити'}
            </button>
          </div>
        </form>
      </section>
    </MainLayout>
  );
}
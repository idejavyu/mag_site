// src/pages/Courses.jsx
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import CourseCard from '../components/CourseCard';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import './Courses.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const ASSET_MODULES = import.meta.glob('../assets/*', {
  eager: true,
  import: 'default',
});

const ASSET_BY_FILENAME = Object.entries(ASSET_MODULES).reduce((acc, [path, src]) => {
  const fileName = path.split('/').pop();
  if (fileName) {
    acc[fileName] = src;
  }
  return acc;
}, {});

function resolveAssetSrc(iconValue) {
  if (!iconValue || typeof iconValue !== 'string') {
    return ASSET_BY_FILENAME['another.png'] || '';
  }

  if (
    iconValue.startsWith('http://') ||
    iconValue.startsWith('https://') ||
    iconValue.startsWith('/') ||
    iconValue.startsWith('data:')
  ) {
    return iconValue;
  }

  const fileName = iconValue.split('/').pop();
  return ASSET_BY_FILENAME[fileName] || ASSET_BY_FILENAME['another.png'] || '';
}

export default function CoursesPage() {
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/courses');
  const [coursesList, setCoursesList] = useState([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [coursesError, setCoursesError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [studentProgressFilter, setStudentProgressFilter] = useState('all');
  const [pageTypeFilter, setPageTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated');

  const role = user?.role || 'student';
  const canManage = isAdmin || role === 'teacher';

  useEffect(() => {
    let isCancelled = false;

    async function loadCourses() {
      setIsLoadingCourses(true);
      setCoursesError('');

      try {
        const response = await fetch(`${API_BASE_URL}/api/courses`, {
          credentials: 'include',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (!isCancelled) {
            setCoursesError(data.message || 'Не вдалося завантажити курси та заходи');
          }
          return;
        }

        if (!isCancelled) {
          const items = Array.isArray(data.items) ? data.items : [];
          setCoursesList(
            items.map((item) => ({
              ...item,
              iconSrc: resolveAssetSrc(item.icon),
            }))
          );
        }
      } catch (error) {
        console.error('Помилка завантаження курсів:', error);
        if (!isCancelled) {
          setCoursesError("Помилка з'єднання з сервером");
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingCourses(false);
        }
      }
    }

    if (isAuthenticated) {
      loadCourses();
    } else {
      setIsLoadingCourses(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated]);

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  const formatCardTitle = (item) => {
    if (canManage && item.classLabel) {
      return `${item.title} ${item.classLabel}`;
    }
    return item.title;
  };

  const availableClassOptions = useMemo(() => {
    const classMap = new Map();

    coursesList.forEach((item) => {
      if (item.classLabel) {
        const value = `class:${item.classLabel}`;
        if (!classMap.has(value)) {
          classMap.set(value, {
            value,
            label: item.classLabel,
            grade: item.grade ?? Number.MAX_SAFE_INTEGER,
          });
        }
      }
    });

    return [...classMap.values()].sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      return a.label.localeCompare(b.label, 'uk');
    });
  }, [coursesList]);

  useEffect(() => {
    if (categoryFilter === 'all') return;
    if (
      categoryFilter.startsWith('class:') &&
      !availableClassOptions.some((opt) => opt.value === categoryFilter)
    ) {
      setCategoryFilter('all');
    }
  }, [categoryFilter, availableClassOptions]);

  const filteredAndSortedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = coursesList.filter((item) => {
      if (q) {
        const matchesTitle = (item.title || '').toLowerCase().includes(q);
        const matchesDesc = (item.description || '').toLowerCase().includes(q);
        const matchesSubject = (item.subjectTitle || '').toLowerCase().includes(q);
        const matchesClass = (item.classLabel || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesSubject && !matchesClass) {
          return false;
        }
      }

      if (pageTypeFilter === 'courses' && item.type !== 'course') {
        return false;
      }

      if (
        pageTypeFilter === 'events' &&
        !['olympiad', 'event', 'club', 'other'].includes(item.type)
      ) {
        return false;
      }

      if (canManage && categoryFilter !== 'all') {
        if (categoryFilter.startsWith('class:')) {
          const targetClassLabel = categoryFilter.replace('class:', '');
          if (item.classLabel !== targetClassLabel) return false;
        }
      } else if (!canManage && studentProgressFilter !== 'all') {
        const totalWorks = item.practiceCount ?? 0;
        const completedWorks = item.completedPracticeCount ?? 0;
        if (studentProgressFilter === 'completed' && completedWorks <= 0) {
          return false;
        }
        if (studentProgressFilter === 'uncompleted' && completedWorks >= totalWorks) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'uk'));
    } else if (sortBy === 'works') {
      sorted.sort(
        (a, b) =>
          (b.theoryCount || 0) +
          (b.practiceCount || 0) -
          ((a.theoryCount || 0) + (a.practiceCount || 0))
      );
    }

    return sorted;
  }, [
    coursesList,
    searchQuery,
    pageTypeFilter,
    canManage,
    categoryFilter,
    studentProgressFilter,
    sortBy,
  ]);

  if (isLoadingAuth) {
    return <PageLoader text="Перевірка сесії..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="courses-page">
        <nav className="courses-page__breadcrumbs" aria-label="Навігація шляхом">
          <button
            type="button"
            className="courses-page__breadcrumb-btn"
            onClick={() => navigate('/courses')}
          >
            Курси
          </button>
        </nav>

        <div className="courses-page__header">
          <div className="courses-page__header-text">
            <h1 className="courses-page__title">Курси</h1>
            <p className="courses-page__subtitle">
              Навчальні дисципліни, гуртки, олімпіади та позакласні заходи
            </p>
          </div>

          {canManage && (
            <button
              type="button"
              className="courses-page__btn courses-page__btn--primary"
              onClick={() => navigate('/courses/create')}
            >
              + Створити
            </button>
          )}
        </div>

        <div className="courses-page__toolbar">
          <input
            type="text"
            className="courses-page__control courses-page__control--search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Пошук за назвою..."
          />

          {canManage ? (
            <select
              className="courses-page__control"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Категорії та класи"
            >
              <option value="all">Усі класи</option>
              {availableClassOptions.map((clsOpt) => (
                <option key={clsOpt.value} value={clsOpt.value}>
                  {clsOpt.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              className="courses-page__control"
              value={studentProgressFilter}
              onChange={(e) => setStudentProgressFilter(e.target.value)}
              aria-label="Фільтр завдань учня"
            >
              <option value="all">Усі сторінки</option>
              <option value="uncompleted">З невиконаними завданнями</option>
              <option value="completed">З виконаними завданнями</option>
            </select>
          )}

          <div className="courses-page__type-pills" role="group" aria-label="Тип сторінки">
            <button
              type="button"
              className={`courses-page__pill ${
                pageTypeFilter === 'all' ? 'courses-page__pill--active' : ''
              }`}
              onClick={() => setPageTypeFilter('all')}
            >
              Усі
            </button>
            <button
              type="button"
              className={`courses-page__pill ${
                pageTypeFilter === 'courses' ? 'courses-page__pill--active' : ''
              }`}
              onClick={() => setPageTypeFilter('courses')}
            >
              Курси
            </button>
            <button
              type="button"
              className={`courses-page__pill ${
                pageTypeFilter === 'events' ? 'courses-page__pill--active' : ''
              }`}
              onClick={() => setPageTypeFilter('events')}
            >
              Заходи
            </button>
          </div>

          <select
            className="courses-page__control"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Сортування"
          >
            <option value="updated">Сортування: за оновленням</option>
            <option value="title">Сортування: за назвою</option>
            <option value="works">Сортування: за кількістю робіт</option>
          </select>
        </div>

        {isLoadingCourses ? (
          <PageLoader text="Завантаження курсів..." />
        ) : coursesError ? (
          <div role="alert" className="courses-page__subtitle">
            {coursesError}
          </div>
        ) : filteredAndSortedItems.length === 0 ? (
          <p className="courses-page__subtitle">Доступних курсів або заходів поки немає.</p>
        ) : (
          <div className="courses-page__grid">
            {filteredAndSortedItems.map((item) => (
              <CourseCard
                key={item.id}
                item={item}
                displayTitle={formatCardTitle(item)}
                canManage={canManage}
                onOpen={(clickedItem) => navigate(`/courses/${clickedItem.id}`)}
                onEdit={(clickedItem) => navigate(`/courses/${clickedItem.id}?edit=1`)}
              />
            ))}
          </div>
        )}
      </section>
    </MainLayout>
  );
}
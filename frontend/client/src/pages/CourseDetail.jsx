import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import CourseCard from '../components/CourseCard';
import CourseProgramSection from '../components/CourseProgramSection';
import CourseItemViewer from '../components/CourseItemViewer';
import CourseSidebarActions from '../components/CourseSidebarActions';
import SectionEditorPanel from '../components/SectionEditorPanel';
import CourseEditorPanel from '../components/CourseEditorPanel';
import CourseJournalPanel from '../components/CourseJournalPanel';
import CourseAttendancePanel from '../components/CourseAttendancePanel';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import './CourseDetail.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const ASSET_MODULES = import.meta.glob('../assets/*', {
  eager: true,
  import: 'default',
});

const ICONS = Object.entries(ASSET_MODULES).reduce((acc, [filePath, url]) => {
  const fileName = filePath.split('/').pop();
  if (fileName) {
    acc[fileName] = url;
  }
  return acc;
}, {});

function getAssetUrl(fileName, fallbackName = 'another.png') {
  if (!fileName || typeof fileName !== 'string') {
    return ICONS[fallbackName] || '';
  }
  if (
    fileName.startsWith('http://') ||
    fileName.startsWith('https://') ||
    fileName.startsWith('/') ||
    fileName.startsWith('data:')
  ) {
    return fileName;
  }
  const cleanName = fileName.split('/').pop();
  return ICONS[cleanName] || ICONS[fallbackName] || '';
}

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/courses');
  const [course, setCourse] = useState(null);
  const [sections, setSections] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [collapsedSections, setCollapsedSections] = useState({});
  const [activeContentItem, setActiveContentItem] = useState(null);
  const [editingSectionId, setEditingSectionId] = useState(null);
  const [editingLessonItem, setEditingLessonItem] = useState(false);
  const [isJournalOpen, setIsJournalOpen] = useState(false);
  const [isAttendanceOpen, setIsAttendanceOpen] = useState(false);
  const [isEditingCourse, setIsEditingCourse] = useState(
    searchParams.get('edit') === '1'
  );

  const role = user?.role || 'student';
  const canManage = isAdmin || role === 'teacher';
  const isStudent = role === 'student';
  const isViewer = role === 'student' || role === 'parent';

  useEffect(() => {
    setIsEditingCourse(searchParams.get('edit') === '1');
  }, [searchParams]);

  useEffect(() => {
    let isCancelled = false;

    async function loadCourseDetail() {
      setIsLoading(true);
      setErrorMsg('');

      try {
        const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (!isCancelled) {
            setErrorMsg(data.message || 'Діяльність не знайдено');
            setCourse(null);
            setSections([]);
          }
          return;
        }

        if (!isCancelled) {
          setCourse(data.course || null);
          setSections(Array.isArray(data.sections) ? data.sections : []);
        }
      } catch (err) {
        console.error('Помилка завантаження сторінки діяльності:', err);
        if (!isCancelled) {
          setErrorMsg('Не вдалося завантажити дані діяльності');
          setCourse(null);
          setSections([]);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    if (isAuthenticated && courseId) {
      loadCourseDetail();
    } else {
      setIsLoading(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated, courseId]);

  const allAssignments = useMemo(() => {
    const list = [];
    sections.forEach((sec) => {
      (sec.items || []).forEach((it) => {
        if (it.kind !== 'lecture') {
          list.push({ ...it, sectionTitle: sec.title });
        }
      });
    });
    return list;
  }, [sections]);

  const stats = useMemo(() => {
    let lessonsCount = 0;
    let tasksCount = 0;
    let completedCount = 0;

    sections.forEach((sec) => {
      (sec.items || []).forEach((it) => {
        if (it.kind === 'lecture') {
          lessonsCount += 1;
        } else {
          tasksCount += 1;
          if (it.status === 'completed') completedCount += 1;
        }
      });
    });

    return {
      lessonsCount: course?.theoryCount ?? lessonsCount,
      tasksCount: course?.practiceCount ?? tasksCount,
      completedCount: course?.completedPracticeCount ?? completedCount,
    };
  }, [sections, course]);

  const editingSectionIndex = useMemo(() => {
    if (!editingSectionId) return -1;
    return sections.findIndex((s) => String(s.id || s._id) === String(editingSectionId));
  }, [sections, editingSectionId]);

  const editingSection = editingSectionIndex >= 0 ? sections[editingSectionIndex] : null;
  const editingSectionNumber =
    editingSection?.number ?? (editingSectionIndex >= 0 ? editingSectionIndex + 1 : 1);

  const clearEditQueryParam = () => {
    if (searchParams.get('edit')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('edit');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const resetSubViews = () => {
    setActiveContentItem(null);
    setEditingSectionId(null);
    setEditingLessonItem(false);
    setIsJournalOpen(false);
    setIsAttendanceOpen(false);
  };

  const openCourseEditor = () => {
    if (!canManage) return;
    resetSubViews();
    setIsEditingCourse(true);
    setSearchParams({ edit: '1' }, { replace: true });
  };

  const closeCourseEditor = () => {
    setIsEditingCourse(false);
    clearEditQueryParam();
  };

  const openCourseJournal = () => {
    if (!canManage) return;
    setActiveContentItem(null);
    setEditingSectionId(null);
    setEditingLessonItem(false);
    setIsEditingCourse(false);
    setIsAttendanceOpen(false);
    clearEditQueryParam();
    setIsJournalOpen(true);
  };

  const openCourseAttendance = () => {
    if (!canManage) return;
    setActiveContentItem(null);
    setEditingSectionId(null);
    setEditingLessonItem(false);
    setIsEditingCourse(false);
    setIsJournalOpen(false);
    clearEditQueryParam();
    setIsAttendanceOpen(true);
  };

  const toggleSection = (secId) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [secId]: !prev[secId],
    }));
  };

  const handleAddSection = async () => {
    const nextNumber = sections.length + 1;
    const defaultTitle = `Тема ${nextNumber}`;

    try {
      const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/sections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: defaultTitle, description: '', order: nextNumber }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.section) {
        setSections((prev) => [...prev, { items: [], ...data.section }]);
        return;
      }
      setErrorMsg(data.message || 'Не вдалося створити тему');
    } catch (err) {
      console.error('Помилка створення теми:', err);
      setErrorMsg('Не вдалося створити тему');
    }
  };

  const handleSaveSection = async (updatedSection) => {
    const targetId = updatedSection.id || updatedSection._id;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/courses/${courseId}/sections/${targetId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            title: updatedSection.title,
            description: updatedSection.description,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setSections((prev) =>
          prev.map((sec) =>
            String(sec.id || sec._id) === String(targetId)
              ? {
                  ...sec,
                  title: data.section?.title ?? updatedSection.title,
                  description: data.section?.description ?? updatedSection.description,
                }
              : sec
          )
        );
        setEditingSectionId(null);
        return;
      }
      setErrorMsg(data.message || 'Не вдалося зберегти тему');
    } catch (err) {
      console.error('Помилка збереження теми:', err);
      setErrorMsg('Не вдалося зберегти тему');
    }
  };

  const handleActivityCreated = (createdActivity, targetSecId) => {
    if (!createdActivity) return;

    const isLecture = createdActivity.kind === 'lecture';

    setSections((prev) =>
      prev.map((sec) => {
        const sId = String(sec.id || sec._id);
        if (sId !== String(targetSecId)) return sec;
        const newItem = {
          deadline: '',
          status: isLecture ? 'completed' : 'pending',
          blocks: [],
          ...createdActivity,
          id: createdActivity.id || createdActivity._id,
          order: createdActivity.order ?? (sec.items?.length || 0) + 1,
        };
        return {
          ...sec,
          items: [...(sec.items || []), newItem],
        };
      })
    );

    setCourse((prev) =>
      prev
        ? {
            ...prev,
            theoryCount: isLecture
              ? (prev.theoryCount || 0) + 1
              : prev.theoryCount ?? 0,
            practiceCount: isLecture
              ? prev.practiceCount ?? 0
              : (prev.practiceCount || 0) + 1,
          }
        : prev
    );

    setEditingSectionId(null);
  };

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  if (isLoadingAuth || isLoading) {
    return <PageLoader text="Завантаження сторінки..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (errorMsg || !course) {
    return (
      <MainLayout
        activeItem={activeItem}
        onSelectItem={setActiveItem}
        onGoHome={handleGoHome}
        isAdmin={isAdmin}
        isAuthenticated={isAuthenticated}
      >
        <section className="course-detail">
          <p className="course-detail__error">{errorMsg || 'Діяльність не знайдено'}</p>
          <button
            type="button"
            className="course-detail__back-btn"
            onClick={() => navigate('/courses')}
          >
            Повернутися до курсів
          </button>
        </section>
      </MainLayout>
    );
  }

  const courseTitle =
    canManage && course.classLabel ? `${course.title} ${course.classLabel}` : course.title;

  const sidebarCourseCardItem = {
    ...course,
    iconSrc: getAssetUrl(course.icon, 'another.png'),
    bannerTheme: course.bannerTheme || course.theme || 'blue',
    theoryCount: stats.lessonsCount,
    practiceCount: stats.tasksCount,
    completedPracticeCount: stats.completedCount,
  };

  const sidebarIcons = {
    plus: getAssetUrl('plus.png', ''),
    journal: getAssetUrl('course_journal.png', ''),
    attendance: getAssetUrl('commit_attendence.png', ''),
    settings: getAssetUrl('course_setting.png', ''),
    practical: getAssetUrl('practical.png', ''),
  };

  const programIcons = {
    edit: getAssetUrl('edit.png', ''),
    arrow: getAssetUrl('arrow.png', ''),
    lections: getAssetUrl('lections.png', ''),
    practical: getAssetUrl('practical.png', ''),
    success: getAssetUrl('success.png', ''),
  };

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="course-detail">
        <nav className="course-detail__breadcrumbs" aria-label="Навігація шляхом">
          <button
            type="button"
            className="course-detail__crumb-link"
            onClick={() => {
              resetSubViews();
              setIsEditingCourse(false);
              navigate('/courses');
            }}
          >
            Курси
          </button>
          <span className="course-detail__crumb-sep">/</span>
          {activeContentItem ? (
            <>
              <button
                type="button"
                className="course-detail__crumb-link"
                onClick={() => {
                  setActiveContentItem(null);
                  setEditingLessonItem(false);
                }}
              >
                {courseTitle}
              </button>
              <span className="course-detail__crumb-sep">/</span>
              <span className="course-detail__crumb-current">{activeContentItem.title}</span>
            </>
          ) : editingSection ? (
            <>
              <button
                type="button"
                className="course-detail__crumb-link"
                onClick={() => setEditingSectionId(null)}
              >
                {courseTitle}
              </button>
              <span className="course-detail__crumb-sep">/</span>
              <span className="course-detail__crumb-current">
                #{editingSectionNumber} {editingSection.title}
              </span>
            </>
          ) : isJournalOpen && canManage ? (
            <>
              <button
                type="button"
                className="course-detail__crumb-link"
                onClick={() => setIsJournalOpen(false)}
              >
                {courseTitle}
              </button>
              <span className="course-detail__crumb-sep">/</span>
              <span className="course-detail__crumb-current">Журнал</span>
            </>
          ) : isAttendanceOpen && canManage ? (
            <>
              <button
                type="button"
                className="course-detail__crumb-link"
                onClick={() => setIsAttendanceOpen(false)}
              >
                {courseTitle}
              </button>
              <span className="course-detail__crumb-sep">/</span>
              <span className="course-detail__crumb-current">Відмічення присутності</span>
            </>
          ) : isEditingCourse && canManage ? (
            <>
              <button
                type="button"
                className="course-detail__crumb-link"
                onClick={closeCourseEditor}
              >
                {courseTitle}
              </button>
              <span className="course-detail__crumb-sep">/</span>
              <span className="course-detail__crumb-current">Редагування діяльності</span>
            </>
          ) : (
            <span className="course-detail__crumb-current">{courseTitle}</span>
          )}
        </nav>

        <div className="course-detail__layout">
          <div className="course-detail__main">
            {isEditingCourse && canManage ? (
              <CourseEditorPanel
                courseId={course.id}
                initialCourse={course}
                onClose={closeCourseEditor}
                onCourseUpdated={(updatedCourse) => {
                  setCourse((prev) => ({
                    ...prev,
                    ...updatedCourse,
                    bannerTheme:
                      updatedCourse?.bannerTheme ||
                      updatedCourse?.theme ||
                      prev?.bannerTheme ||
                      'blue',
                  }));
                }}
              />
            ) : isJournalOpen && canManage ? (
              <CourseJournalPanel
                courseId={course.id}
                onClose={() => setIsJournalOpen(false)}
              />
            ) : isAttendanceOpen && canManage ? (
              <CourseAttendancePanel
                courseId={course.id}
                onClose={() => setIsAttendanceOpen(false)}
              />
            ) : activeContentItem ? (
              <CourseItemViewer
                item={activeContentItem}
                canManage={canManage}
                isStudent={isStudent}
                initialEditing={editingLessonItem}
                onSubmitWork={(it) => console.log('Здати роботу:', it.id)}
                onLessonUpdated={(updatedItem) => {
                  setActiveContentItem(updatedItem);
                  setEditingLessonItem(false);
                  setSections((prev) =>
                    prev.map((sec) => ({
                      ...sec,
                      items: (sec.items || []).map((it) =>
                        String(it.id) === String(updatedItem.id)
                          ? { ...it, ...updatedItem }
                          : it
                      ),
                    }))
                  );
                }}
              />
            ) : editingSection ? (
              <SectionEditorPanel
                courseId={course.id}
                section={editingSection}
                sectionNumber={editingSectionNumber}
                plusIconUrl={sidebarIcons.plus}
                onSaveSection={handleSaveSection}
                onActivityCreated={handleActivityCreated}
              />
            ) : (
              <CourseProgramSection
                sections={sections}
                collapsedSections={collapsedSections}
                canManage={canManage}
                isViewer={isViewer}
                lessonsCount={stats.lessonsCount}
                tasksCount={stats.tasksCount}
                icons={programIcons}
                onToggleSection={toggleSection}
                onSelectItem={(it) => {
                  resetSubViews();
                  setIsEditingCourse(false);
                  setActiveContentItem(it);
                }}
                onEditSection={(sec) => {
                  resetSubViews();
                  setIsEditingCourse(false);
                  setEditingSectionId(sec.id || sec._id);
                }}
                onEditItem={(it) => {
                  resetSubViews();
                  setIsEditingCourse(false);
                  setEditingLessonItem(true);
                  setActiveContentItem(it);
                }}
              />
            )}
          </div>

          <aside className="course-detail__sidebar">
            <div className="course-detail__card-preview">
              <CourseCard
                item={sidebarCourseCardItem}
                displayTitle={courseTitle}
                canManage={false}
                showCompletedCount={isViewer}
                onOpen={() => {
                  resetSubViews();
                  closeCourseEditor();
                }}
              />
            </div>

            <CourseSidebarActions
              canManage={canManage}
              assignments={allAssignments}
              icons={sidebarIcons}
              onAddSection={handleAddSection}
              onEditCourse={openCourseEditor}
              onOpenJournal={openCourseJournal}
              onOpenAttendance={openCourseAttendance}
              onOpenSettings={() => console.log('Налаштування курсу:', course.id)}
              onSelectTask={(task) => {
                resetSubViews();
                setIsEditingCourse(false);
                setActiveContentItem(task);
              }}
            />
          </aside>
        </div>
      </section>
    </MainLayout>
  );
}
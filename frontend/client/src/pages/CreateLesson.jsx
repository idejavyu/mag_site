import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../context/AuthContext';
import { parseMediaUrl } from '../utils/mediaParser';
import './CreateLesson.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const BLOCK_TYPES = [
  { value: 'text', label: 'Текст' },
  { value: 'note', label: 'Примітка' },
  { value: 'code', label: 'Код' },
  { value: 'image', label: 'Зображення / GIF' },
  { value: 'video', label: 'Відео (YouTube / Drive)' },
  { value: 'document', label: 'Документ (Drive)' },
  { value: 'presentation', label: 'Презентація (Drive)' },
  { value: 'link', label: 'Покликання' },
  { value: 'table', label: 'Таблиця' },
  { value: 'divider', label: 'Розділювач' },
];

const DEFAULT_SECTIONS = [
  { id: 'sec-1', title: 'Якась тема' },
  { id: 'sec-2', title: 'Якась тема' },
  { id: 'sec-3', title: 'Якась тема' },
];

function createBlock(type = 'text') {
  const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    type,
    title: '',
    content: '',
    variant: type === 'note' ? 'info' : type === 'code' ? 'python' : '',
    url: '',
    embedUrl: '',
    source: 'none',
    table:
      type === 'table'
        ? {
            headers: ['Стовпець 1', 'Стовпець 2'],
            rows: [['', '']],
          }
        : { headers: [], rows: [] },
  };
}

export default function CreateLessonPage() {
  const { courseId, sectionId } = useParams();
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/courses');
  const [courseTitle, setCourseTitle] = useState('Курс');
  const [sections, setSections] = useState(DEFAULT_SECTIONS);
  const [selectedSectionId, setSelectedSectionId] = useState(sectionId || 'sec-1');
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [isCreatingSection, setIsCreatingSection] = useState(false);

  const [lessonTitle, setLessonTitle] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [blocks, setBlocks] = useState([createBlock('text')]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const role = user?.role || 'student';
  const canManage = isAdmin || role === 'teacher';

  useEffect(() => {
    if (sectionId) {
      setSelectedSectionId(sectionId);
    }
  }, [sectionId]);

  useEffect(() => {
    let isCancelled = false;

    async function loadCourseAndSections() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (isCancelled) return;

        if (data.course?.title) {
          setCourseTitle(
            canManage && data.course.classLabel
              ? `${data.course.title} ${data.course.classLabel}`
              : data.course.title
          );
        }

        if (Array.isArray(data.sections) && data.sections.length > 0) {
          setSections(data.sections);

          const hasParamSection =
            sectionId &&
            data.sections.some((sec) => String(sec.id || sec._id) === String(sectionId));

          if (hasParamSection) {
            setSelectedSectionId(sectionId);
          } else if (!sectionId) {
            setSelectedSectionId(data.sections[0].id || data.sections[0]._id || 'sec-1');
          }
        }
      } catch {
        // Залишаємо дефолтні теми, якщо ендпоінт ще не готовий
      }
    }

    if (isAuthenticated && courseId) {
      loadCourseAndSections();
    }

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated, courseId, sectionId, canManage]);

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  const handleAddSection = async () => {
    const cleanTitle = newSectionTitle.trim();
    if (!cleanTitle) return;

    setIsCreatingSection(true);
    setErrorMsg('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/sections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: cleanTitle }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const created = data.section || {
          id: `sec-${Date.now()}`,
          title: cleanTitle,
        };
        setSections((prev) => [...prev, created]);
        setSelectedSectionId(created.id || created._id);
        setNewSectionTitle('');
        return;
      }
    } catch {
      // Якщо бекенд ще не підключений — додаємо тему локально
    } finally {
      setIsCreatingSection(false);
    }

    const localSec = { id: `sec-${Date.now()}`, title: cleanTitle };
    setSections((prev) => [...prev, localSec]);
    setSelectedSectionId(localSec.id);
    setNewSectionTitle('');
  };

  const updateBlock = (blockId, patch) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const nextBlock = { ...blk, ...patch };

        if ('url' in patch || 'type' in patch) {
          const parsed = parseMediaUrl(nextBlock.url, nextBlock.type);
          nextBlock.source = parsed.source;
          nextBlock.embedUrl = parsed.embedUrl;
        }

        if (patch.type === 'table' && !nextBlock.table?.headers?.length) {
          nextBlock.table = {
            headers: ['Стовпець 1', 'Стовпець 2'],
            rows: [['', '']],
          };
        }

        return nextBlock;
      })
    );
  };

  const handleAddBlock = (type = 'text') => {
    setBlocks((prev) => [...prev, createBlock(type)]);
  };

  const handleRemoveBlock = (blockId) => {
    setBlocks((prev) => (prev.length > 1 ? prev.filter((b) => b.id !== blockId) : prev));
  };

  const handleMoveBlock = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleTableHeaderChange = (blockId, colIdx, val) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const headers = [...(blk.table?.headers || [])];
        headers[colIdx] = val;
        return { ...blk, table: { ...(blk.table || {}), headers } };
      })
    );
  };

  const handleTableCellChange = (blockId, rowIdx, colIdx, val) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const rows = (blk.table?.rows || []).map((r, rI) =>
          rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? val : c)) : r
        );
        return { ...blk, table: { ...(blk.table || {}), rows } };
      })
    );
  };

  const handleAddTableRow = (blockId) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const colsCount = Math.max(1, blk.table?.headers?.length || 2);
        const nextRows = [...(blk.table?.rows || []), Array(colsCount).fill('')];
        return { ...blk, table: { ...(blk.table || {}), rows: nextRows } };
      })
    );
  };

  const handleAddTableCol = (blockId) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const colNum = (blk.table?.headers?.length || 0) + 1;
        const headers = [...(blk.table?.headers || []), `Стовпець ${colNum}`];
        const rows = (blk.table?.rows || []).map((r) => [...r, '']);
        return { ...blk, table: { headers, rows } };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanTitle = lessonTitle.trim();
    if (!cleanTitle) {
      setErrorMsg('Введіть назву уроку');
      return;
    }

    const normalizedBlocks = blocks.map((blk, idx) => {
      const parsed = parseMediaUrl(blk.url, blk.type);
      return {
        order: idx,
        type: blk.type,
        title: (blk.title || '').trim(),
        content: blk.content || '',
        variant: blk.variant || '',
        source: parsed.source,
        url: (blk.url || '').trim(),
        embedUrl: parsed.embedUrl,
        table: blk.type === 'table' ? blk.table : { headers: [], rows: [] },
      };
    });

    const payload = {
      courseId,
      sectionId: selectedSectionId,
      title: cleanTitle,
      isPublished,
      blocks: normalizedBlocks,
    };

    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        navigate(`/courses/${courseId}`);
        return;
      }

      if (res.status === 404) {
        console.log('Чернетка уроку (POST /api/lessons ще не створено):', payload);
        setInfoMsg('Ендпоінт /api/lessons ще не підключено — дані уроку сформовано в консолі.');
      } else {
        setErrorMsg(data.message || 'Не вдалося зберегти урок');
      }
    } catch {
      console.log('Чернетка уроку:', payload);
      setInfoMsg(
        'Сервер недоступний або ще не має роута /api/lessons — payload виведено в консоль.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingAuth) {
    return <PageLoader text="Перевірка сесії..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!canManage) {
    return <Navigate to={`/courses/${courseId}`} replace />;
  }

  const activeSectionObj = sections.find(
    (sec) => String(sec.id || sec._id) === String(selectedSectionId)
  );

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="create-lesson">
        <nav className="create-lesson__breadcrumbs" aria-label="Навігація шляхом">
          <button
            type="button"
            className="create-lesson__crumb-btn"
            onClick={() => navigate('/courses')}
          >
            Курси
          </button>
          <span>/</span>
          <button
            type="button"
            className="create-lesson__crumb-btn"
            onClick={() => navigate(`/courses/${courseId}`)}
          >
            {courseTitle}
          </button>
          {activeSectionObj && (
            <>
              <span>/</span>
              <span>{activeSectionObj.title}</span>
            </>
          )}
          <span>/</span>
          <span>Новий урок</span>
        </nav>

        <form className="create-lesson__card" onSubmit={handleSubmit}>
          <div className="create-lesson__header">
            <h1 className="create-lesson__title">Створення уроку</h1>
            <label className="create-lesson__publish-toggle">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>Опубліковано для учнів</span>
            </label>
          </div>

          <div className="create-lesson__meta-grid">
            <div className="create-lesson__field">
              <label className="create-lesson__label" htmlFor="lesson-title">
                Назва уроку
              </label>
              <input
                id="lesson-title"
                type="text"
                className="create-lesson__input"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Наприклад: Лекційний матеріал №1"
              />
            </div>

            <div className="create-lesson__field">
              <label className="create-lesson__label" htmlFor="lesson-section">
                Тема (секція курсу)
              </label>
              <select
                id="lesson-section"
                className="create-lesson__select"
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
              >
                {sections.map((sec, idx) => {
                  const id = sec.id || sec._id;
                  return (
                    <option key={id} value={id}>
                      #{idx + 1} {sec.title}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="create-lesson__new-section">
            <input
              type="text"
              className="create-lesson__input"
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="Або введіть назву нової теми..."
            />
            <button
              type="button"
              className="create-lesson__secondary-btn"
              disabled={isCreatingSection || !newSectionTitle.trim()}
              onClick={handleAddSection}
            >
              + Додати тему
            </button>
          </div>

          <div className="create-lesson__blocks-section">
            <div className="create-lesson__blocks-toolbar">
              <h2 className="create-lesson__subtitle">Елементи уроку</h2>
              <div className="create-lesson__add-buttons">
                {BLOCK_TYPES.map((bt) => (
                  <button
                    key={bt.value}
                    type="button"
                    className="create-lesson__type-btn"
                    onClick={() => handleAddBlock(bt.value)}
                  >
                    + {bt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="create-lesson__blocks-list">
              {blocks.map((blk, idx) => {
                const mediaCheck = parseMediaUrl(blk.url, blk.type);

                return (
                  <div key={blk.id} className="create-lesson__block-card">
                    <div className="create-lesson__block-top">
                      <div className="create-lesson__block-index">
                        <span>Елемент #{idx + 1}</span>
                        <select
                          className="create-lesson__select create-lesson__select--sm"
                          value={blk.type}
                          onChange={(e) => updateBlock(blk.id, { type: e.target.value })}
                        >
                          {BLOCK_TYPES.map((bt) => (
                            <option key={bt.value} value={bt.value}>
                              {bt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="create-lesson__block-actions">
                        <button
                          type="button"
                          className="create-lesson__mini-btn"
                          disabled={idx === 0}
                          onClick={() => handleMoveBlock(idx, -1)}
                          title="Вгору"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="create-lesson__mini-btn"
                          disabled={idx === blocks.length - 1}
                          onClick={() => handleMoveBlock(idx, 1)}
                          title="Вниз"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="create-lesson__mini-btn create-lesson__mini-btn--danger"
                          disabled={blocks.length === 1}
                          onClick={() => handleRemoveBlock(blk.id)}
                          title="Видалити блок"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {blk.type !== 'divider' && (
                      <div className="create-lesson__field">
                        <label className="create-lesson__label">
                          Заголовок {blk.type === 'text' ? '(необовʼязково)' : ''}
                        </label>
                        <input
                          type="text"
                          className="create-lesson__input"
                          value={blk.title}
                          onChange={(e) => updateBlock(blk.id, { title: e.target.value })}
                          placeholder="Наприклад: Основні поняття"
                        />
                      </div>
                    )}

                    {['text', 'note', 'code', 'link'].includes(blk.type) && (
                      <div className="create-lesson__field">
                        <label className="create-lesson__label">
                          {blk.type === 'code'
                            ? 'Фрагмент коду'
                            : blk.type === 'link'
                            ? 'Короткий опис покликання'
                            : 'Текст'}
                        </label>
                        <textarea
                          rows={blk.type === 'code' ? 6 : 4}
                          className={`create-lesson__textarea ${
                            blk.type === 'code' ? 'create-lesson__textarea--code' : ''
                          }`}
                          value={blk.content}
                          onChange={(e) => updateBlock(blk.id, { content: e.target.value })}
                          placeholder="Введіть вміст..."
                        />
                      </div>
                    )}

                    {['image', 'video', 'document', 'presentation', 'link'].includes(
                      blk.type
                    ) && (
                      <div className="create-lesson__field">
                        <label className="create-lesson__label">
                          Посилання (YouTube або Google Диск / URL)
                        </label>
                        <input
                          type="url"
                          className="create-lesson__input"
                          value={blk.url}
                          onChange={(e) => updateBlock(blk.id, { url: e.target.value })}
                          placeholder="https://..."
                        />
                        {blk.url && !mediaCheck.isValid && (
                          <span className="create-lesson__field-error">
                            Перевірте формат посилання
                          </span>
                        )}
                      </div>
                    )}

                    {blk.type === 'table' && (
                      <div className="create-lesson__table-editor">
                        <div className="create-lesson__table-controls">
                          <button
                            type="button"
                            className="create-lesson__mini-btn"
                            onClick={() => handleAddTableCol(blk.id)}
                          >
                            + Стовпець
                          </button>
                          <button
                            type="button"
                            className="create-lesson__mini-btn"
                            onClick={() => handleAddTableRow(blk.id)}
                          >
                            + Рядок
                          </button>
                        </div>

                        <div className="create-lesson__table-wrap">
                          <table className="create-lesson__table">
                            <thead>
                              <tr>
                                {(blk.table?.headers || []).map((h, cIdx) => (
                                  <th key={cIdx}>
                                    <input
                                      type="text"
                                      className="create-lesson__input create-lesson__input--sm"
                                      value={h}
                                      onChange={(e) =>
                                        handleTableHeaderChange(blk.id, cIdx, e.target.value)
                                      }
                                    />
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {(blk.table?.rows || []).map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx}>
                                      <input
                                        type="text"
                                        className="create-lesson__input create-lesson__input--sm"
                                        value={cell}
                                        onChange={(e) =>
                                          handleTableCellChange(
                                            blk.id,
                                            rIdx,
                                            cIdx,
                                            e.target.value
                                          )
                                        }
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Живе прев'ю вбудованого елемента */}
                    {['image', 'video', 'document', 'presentation'].includes(blk.type) &&
                      mediaCheck.embedUrl && (
                        <div className="create-lesson__preview">
                          <div className="create-lesson__preview-label">
                            Попередній перегляд ({mediaCheck.source})
                          </div>
                          {blk.type === 'image' ? (
                            <img
                              src={mediaCheck.embedUrl}
                              alt={blk.title || 'Зображення'}
                              className="create-lesson__preview-img"
                            />
                          ) : (
                            <iframe
                              src={mediaCheck.embedUrl}
                              title={blk.title || 'Вбудований матеріал'}
                              className={`create-lesson__preview-iframe ${
                                blk.type === 'document'
                                  ? 'create-lesson__preview-iframe--doc'
                                  : ''
                              }`}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          )}
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          </div>

          {errorMsg && <p className="create-lesson__error">{errorMsg}</p>}
          {infoMsg && <p className="create-lesson__info">{infoMsg}</p>}

          <div className="create-lesson__footer">
            <button
              type="button"
              className="create-lesson__secondary-btn"
              onClick={() => navigate(`/courses/${courseId}`)}
            >
              Скасувати
            </button>
            <button
              type="submit"
              className="create-lesson__primary-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Збереження...' : 'Зберегти урок'}
            </button>
          </div>
        </form>
      </section>
    </MainLayout>
  );
}
import { useEffect, useState } from 'react';
import { parseMediaUrl } from '../utils/mediaParser';
import PracticeStudentRunner from './PracticeStudentRunner';
import PracticeSubmissionsReview from './PracticeSubmissionsReview';
import QuizStudentRunner from './QuizStudentRunner';
import QuizSubmissionsReview from './QuizSubmissionsReview';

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

const QUESTION_TYPES = [
  { value: 'single', label: 'Один варіант із багатьох' },
  { value: 'multiple', label: 'Декілька варіантів із багатьох' },
  { value: 'text', label: 'Текстова відповідь (перевіряє викладач)' },
  { value: 'matching', label: 'Відповідність' },
  { value: 'true_false', label: 'Правда / Неправда' },
  { value: 'ordering', label: 'Впорядкування' },
  { value: 'fill_blank', label: 'Пропуск у тексті' },
  { value: 'numeric', label: 'Числове значення' },
];

function createEditableBlock(raw = {}) {
  const type = raw.type || 'text';
  const parsed = parseMediaUrl(raw.url || '', type);
  return {
    id: raw.id || raw._id || `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    title: raw.title || '',
    content: raw.content || '',
    variant: raw.variant || '',
    url: raw.url || '',
    embedUrl: raw.embedUrl || parsed.embedUrl || '',
    source: raw.source || parsed.source || 'none',
    table:
      type === 'table'
        ? {
            headers:
              Array.isArray(raw.table?.headers) && raw.table.headers.length
                ? [...raw.table.headers]
                : ['Стовпець 1', 'Стовпець 2'],
            rows:
              Array.isArray(raw.table?.rows) && raw.table.rows.length
                ? raw.table.rows.map((r) => [...r])
                : [['', '']],
          }
        : { headers: [], rows: [] },
  };
}

function createEditableQuestion(raw = {}) {
  const type = raw.type || 'single';
  return {
    id: raw.id || raw._id || `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    prompt: raw.prompt || '',
    points: raw.points ?? 1,
    options:
      Array.isArray(raw.options) && raw.options.length > 0
        ? [...raw.options]
        : ['Варіант 1', 'Варіант 2'],
    correctOptionIndex: Number(raw.correctOptionIndex) || 0,
    correctOptionIndices: Array.isArray(raw.correctOptionIndices)
      ? [...raw.correctOptionIndices]
      : [0],
    correctBoolean: Boolean(raw.correctBoolean),
    matchingPairs:
      Array.isArray(raw.matchingPairs) && raw.matchingPairs.length > 0
        ? raw.matchingPairs.map((p) => ({
            left: p?.left || '',
            right: p?.right || '',
          }))
        : [{ left: '', right: '' }],
    orderedItems:
      Array.isArray(raw.orderedItems) && raw.orderedItems.length > 0
        ? [...raw.orderedItems]
        : ['Крок 1', 'Крок 2'],
    blankText: raw.blankText || 'Столиця України — ___',
    blankMode: raw.blankMode === 'select' ? 'select' : 'input',
    correctBlankAnswer: raw.correctBlankAnswer || '',
    correctNumber:
      raw.correctNumber !== undefined && raw.correctNumber !== null
        ? raw.correctNumber
        : 0,
    numericTolerance: raw.numericTolerance ?? 0,
  };
}

function renderBlockContent(blk, idx) {
  const type = blk.type || 'text';
  const media = parseMediaUrl(blk.url || '', type);
  const embedSrc = blk.embedUrl || media.embedUrl;

  if (type === 'divider') {
    return (
      <div key={blk.id || idx} className="course-detail__block-divider-wrap">
        <hr className="course-detail__block-divider" />
      </div>
    );
  }

  return (
    <div
      key={blk.id || idx}
      className={`course-detail__content-block course-detail__content-block--${type}`}
    >
      {blk.title && (
        <div className="course-detail__content-block-title">{blk.title}</div>
      )}

      {(type === 'text' || type === 'note') && blk.content && (
        <p className="course-detail__content-block-text">{blk.content}</p>
      )}

      {type === 'code' && (
        <pre className="course-detail__code-block">
          <code>{blk.content || ''}</code>
        </pre>
      )}

      {type === 'image' && embedSrc && (
        <div className="course-detail__media-preview">
          <img
            src={embedSrc}
            alt={blk.title || 'Зображення уроку'}
            className="course-detail__preview-image"
          />
        </div>
      )}

      {(type === 'video' || type === 'document' || type === 'presentation') &&
        embedSrc && (
          <div className="course-detail__media-preview">
            <iframe
              src={embedSrc}
              title={blk.title || 'Матеріал уроку'}
              className={`course-detail__preview-frame ${
                type === 'document' ? 'course-detail__preview-frame--doc' : ''
              }`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

      {type === 'link' && (
        <div className="course-detail__link-block">
          {blk.content && (
            <p className="course-detail__content-block-text">{blk.content}</p>
          )}
          {blk.url && (
            <a
              href={blk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="course-detail__external-link"
            >
              {blk.url}
            </a>
          )}
        </div>
      )}

      {type === 'table' && (
        <div className="course-detail__table-scroll">
          <table className="course-detail__viewer-table">
            {(blk.table?.headers || []).length > 0 && (
              <thead>
                <tr>
                  {blk.table.headers.map((h, cIdx) => (
                    <th key={cIdx}>{h}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {(blk.table?.rows || []).map((row, rIdx) => (
                <tr key={rIdx}>
                  {(row || []).map((cell, cIdx) => (
                    <td key={cIdx}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {type !== 'divider' &&
        !blk.title &&
        !blk.content &&
        !blk.url &&
        type !== 'table' && (
          <p className="course-detail__content-block-text">
            {blk.content || 'Блок без вмісту.'}
          </p>
        )}
    </div>
  );
}

export default function CourseItemViewer({
  item,
  canManage = false,
  isStudent = false,
  initialEditing = false,
  onLessonUpdated,
}) {
  const isLecture = item?.kind === 'lecture';
  const isQuiz = item?.kind === 'quiz';
  const canEditItem = canManage && (isLecture || isQuiz);

  const [isEditing, setIsEditing] = useState(Boolean(initialEditing && canEditItem));
  const [title, setTitle] = useState(item?.title || '');
  const [description, setDescription] = useState(item?.description || '');
  const [isPublished, setIsPublished] = useState(item?.isPublished ?? true);
  const [maxAttempts, setMaxAttempts] = useState(item?.maxAttempts ?? 1);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(item?.timeLimitMinutes ?? 0);
  const [shuffleOptions, setShuffleOptions] = useState(Boolean(item?.shuffleOptions));
  const [questions, setQuestions] = useState(() =>
    Array.isArray(item?.questions) && item.questions.length > 0
      ? item.questions.map((q) => createEditableQuestion(q))
      : [createEditableQuestion()]
  );
  const [blocks, setBlocks] = useState(() =>
    Array.isArray(item?.blocks) && item.blocks.length > 0
      ? item.blocks.map((b) => createEditableBlock(b))
      : [createEditableBlock({ type: 'text' })]
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  useEffect(() => {
    setIsReviewing(false);
    setIsEditing(Boolean(initialEditing && canEditItem));
    setTitle(item?.title || '');
    setDescription(item?.description || '');
    setIsPublished(item?.isPublished ?? true);
    setMaxAttempts(item?.maxAttempts ?? 1);
    setTimeLimitMinutes(item?.timeLimitMinutes ?? 0);
    setShuffleOptions(Boolean(item?.shuffleOptions));
    setQuestions(
      Array.isArray(item?.questions) && item.questions.length > 0
        ? item.questions.map((q) => createEditableQuestion(q))
        : [createEditableQuestion()]
    );
    setBlocks(
      Array.isArray(item?.blocks) && item.blocks.length > 0
        ? item.blocks.map((b) => createEditableBlock(b))
        : [createEditableBlock({ type: 'text' })]
    );
    setErrorMsg('');
  }, [item, initialEditing, canEditItem]);

  if (!item) return null;

  const getItemSubtitle = () => {
    if (isLecture) return 'Лекційний матеріал';
    if (item.deadline) return `Термін здачі: ${item.deadline}`;
    return isQuiz ? 'Тестування' : 'Практичне завдання';
  };

  const updateQuestion = (qId, patch) => {
    setQuestions((prev) => prev.map((q) => (q.id === qId ? { ...q, ...patch } : q)));
  };

  const handleAddQuestion = (type = 'single') => {
    setQuestions((prev) => [...prev, createEditableQuestion({ type })]);
  };

  const handleRemoveQuestion = (qId) => {
    setQuestions((prev) =>
      prev.length > 1 ? prev.filter((q) => q.id !== qId) : prev
    );
  };

  const handleMoveQuestion = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const tmp = copy[index];
      copy[index] = copy[target];
      copy[target] = tmp;
      return copy;
    });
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
    setBlocks((prev) => [...prev, createEditableBlock({ type })]);
  };

  const handleRemoveBlock = (blockId) => {
    setBlocks((prev) => (prev.length > 1 ? prev.filter((b) => b.id !== blockId) : prev));
  };

  const handleMoveBlock = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const tmp = copy[index];
      copy[index] = copy[target];
      copy[target] = tmp;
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
        const cols = Math.max(1, blk.table?.headers?.length || 2);
        return {
          ...blk,
          table: {
            ...(blk.table || {}),
            rows: [...(blk.table?.rows || []), Array(cols).fill('')],
          },
        };
      })
    );
  };

  const handleAddTableCol = (blockId) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId) return blk;
        const num = (blk.table?.headers?.length || 0) + 1;
        const headers = [...(blk.table?.headers || []), `Стовпець ${num}`];
        const rows = (blk.table?.rows || []).map((r) => [...r, '']);
        return { ...blk, table: { headers, rows } };
      })
    );
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg(isQuiz ? 'Введіть назву тесту' : 'Введіть назву уроку');
      return;
    }

    if (isQuiz) {
      const cleanQuestions = questions
        .map((q, idx) => ({
          ...q,
          order: idx,
          prompt: String(q.prompt || '').trim(),
          points: Math.max(0.5, Number(q.points) || 1),
        }))
        .filter((q) => q.prompt.length > 0);

      if (cleanQuestions.length === 0) {
        setErrorMsg('Тест має містити хоча б одне питання');
        return;
      }

      setIsSaving(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/quizzes/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            title: cleanTitle,
            description: description.trim(),
            isPublished,
            maxAttempts: Math.max(0, Number(maxAttempts) || 0),
            timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
            shuffleOptions,
            questions: cleanQuestions,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMsg(data.message || 'Не вдалося оновити тест');
          return;
        }

        const updatedQuiz = data.quiz || {
          ...item,
          title: cleanTitle,
          description: description.trim(),
          isPublished,
          maxAttempts: Math.max(0, Number(maxAttempts) || 0),
          timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
          shuffleOptions,
          questions: cleanQuestions,
        };

        setIsEditing(false);
        onLessonUpdated?.({
          ...item,
          title: updatedQuiz.title,
          description: updatedQuiz.description,
          isPublished: updatedQuiz.isPublished,
          maxAttempts: updatedQuiz.maxAttempts,
          timeLimitMinutes: updatedQuiz.timeLimitMinutes,
          shuffleOptions: updatedQuiz.shuffleOptions,
          questions: updatedQuiz.questions || [],
        });
      } catch (err) {
        console.error('Помилка оновлення тесту:', err);
        setErrorMsg('Не вдалося зʼєднатися із сервером');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const normalizedBlocks = blocks.map((blk, idx) => {
      const parsed = parseMediaUrl(blk.url || '', blk.type);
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

    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/lessons/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: cleanTitle,
          isPublished,
          blocks: normalizedBlocks,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося оновити урок');
        return;
      }

      const updatedLesson = data.lesson || {
        ...item,
        title: cleanTitle,
        isPublished,
        blocks: normalizedBlocks,
      };

      setIsEditing(false);
      onLessonUpdated?.({
        ...item,
        title: updatedLesson.title,
        isPublished: updatedLesson.isPublished,
        blocks: updatedLesson.blocks || [],
      });
    } catch (err) {
      console.error('Помилка оновлення уроку:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="course-detail__program-card">
      <div className="course-detail__item-viewer-header">
        <div>
          <h1 className="course-detail__program-title">{item.title}</h1>
          <p className="course-detail__program-meta">{getItemSubtitle()}</p>
        </div>

        <div className="course-detail__editor-block-controls">
          {!isLecture && canManage && !isEditing && (
            <button
              type="button"
              className="course-detail__sidebar-btn course-detail__save-btn"
              onClick={() => setIsReviewing((prev) => !prev)}
            >
              {isReviewing
                ? isQuiz
                  ? 'Повернутися до тесту'
                  : 'Повернутися до завдання'
                : 'Перевірити результати'}
            </button>
          )}

          {canEditItem && (
            <button
              type="button"
              className="course-detail__back-btn"
              onClick={() => {
                setErrorMsg('');
                setIsReviewing(false);
                setIsEditing((prev) => !prev);
              }}
            >
              {isEditing ? 'Скасувати редагування' : 'Редагувати'}
            </button>
          )}
        </div>
      </div>

      {isEditing && isQuiz ? (
        <form className="course-detail__lecture-form" onSubmit={handleSaveEdit}>
          <div className="course-detail__lecture-topbar">
            <h2 className="course-detail__lecture-heading">Редагування тесту</h2>
            <label className="course-detail__publish-label">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>Опубліковано</span>
            </label>
          </div>

          <div className="course-detail__field-group">
            <span className="course-detail__field-label">Назва тесту</span>
            <input
              type="text"
              className="course-detail__field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="course-detail__field-group">
            <span className="course-detail__field-label">Опис тесту</span>
            <textarea
              rows={2}
              className="course-detail__field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="course-detail__practice-settings-grid">
            <label className="course-detail__field-group">
              <span className="course-detail__field-label">
                Кількість спроб (0 — без обмежень)
              </span>
              <input
                type="number"
                min={0}
                className="course-detail__field-input"
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
              />
            </label>

            <label className="course-detail__field-group">
              <span className="course-detail__field-label">
                Обмеження часу, хв (0 — без обмеження)
              </span>
              <input
                type="number"
                min={0}
                className="course-detail__field-input"
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value)}
              />
            </label>
          </div>

          <label className="course-detail__publish-label">
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
            />
            <span>Перемішувати варіанти відповідей / пари для учня</span>
          </label>

          <div className="course-detail__blocks-section">
            <div className="course-detail__blocks-toolbar">
              <span className="course-detail__field-label">
                Питання тесту ({questions.length})
              </span>
              <div className="course-detail__block-type-buttons">
                {QUESTION_TYPES.map((qt) => (
                  <button
                    key={qt.value}
                    type="button"
                    className="course-detail__block-add-btn"
                    onClick={() => handleAddQuestion(qt.value)}
                  >
                    + {qt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="course-detail__editor-blocks">
              {questions.map((q, idx) => (
                <div key={q.id} className="course-detail__editor-block">
                  <div className="course-detail__editor-block-head">
                    <div className="course-detail__editor-block-meta">
                      <strong>Питання #{idx + 1}</strong>
                      <select
                        className="course-detail__field-input course-detail__select-inline"
                        value={q.type}
                        onChange={(e) => updateQuestion(q.id, { type: e.target.value })}
                      >
                        {QUESTION_TYPES.map((qt) => (
                          <option key={qt.value} value={qt.value}>
                            {qt.label}
                          </option>
                        ))}
                      </select>
                      <label className="course-detail__publish-label">
                        <span>Бали:</span>
                        <input
                          type="number"
                          min={0.5}
                          step="0.5"
                          className="course-detail__field-input course-detail__points-input"
                          value={q.points}
                          onChange={(e) =>
                            updateQuestion(q.id, { points: e.target.value })
                          }
                        />
                      </label>
                    </div>

                    <div className="course-detail__editor-block-controls">
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        disabled={idx === 0}
                        onClick={() => handleMoveQuestion(idx, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        disabled={idx === questions.length - 1}
                        onClick={() => handleMoveQuestion(idx, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        disabled={questions.length === 1}
                        onClick={() => handleRemoveQuestion(q.id)}
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="course-detail__field-group">
                    <span className="course-detail__field-label">Формулювання питання</span>
                    <textarea
                      rows={2}
                      className="course-detail__field-textarea"
                      value={q.prompt}
                      onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                    />
                  </div>

                  {(q.type === 'single' || q.type === 'multiple') && (
                    <div className="course-detail__field-group">
                      <span className="course-detail__field-label">
                        Варіанти відповіді (позначте правильні)
                      </span>
                      {(q.options || []).map((opt, oIdx) => {
                        const isChecked =
                          q.type === 'single'
                            ? Number(q.correctOptionIndex) === oIdx
                            : (q.correctOptionIndices || []).includes(oIdx);

                        return (
                          <div key={oIdx} className="course-detail__quiz-option-row">
                            <input
                              type={q.type === 'single' ? 'radio' : 'checkbox'}
                              name={`edit-q-correct-${q.id}`}
                              checked={isChecked}
                              onChange={() => {
                                if (q.type === 'single') {
                                  updateQuestion(q.id, { correctOptionIndex: oIdx });
                                } else {
                                  const curr = q.correctOptionIndices || [];
                                  const next = curr.includes(oIdx)
                                    ? curr.filter((x) => x !== oIdx)
                                    : [...curr, oIdx];
                                  updateQuestion(q.id, { correctOptionIndices: next });
                                }
                              }}
                            />
                            <input
                              type="text"
                              className="course-detail__field-input"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...(q.options || [])];
                                nextOpts[oIdx] = e.target.value;
                                updateQuestion(q.id, { options: nextOpts });
                              }}
                            />
                            {(q.options || []).length > 2 && (
                              <button
                                type="button"
                                className="course-detail__back-btn"
                                onClick={() => {
                                  const nextOpts = (q.options || []).filter(
                                    (_, i) => i !== oIdx
                                  );
                                  updateQuestion(q.id, { options: nextOpts });
                                }}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        onClick={() =>
                          updateQuestion(q.id, {
                            options: [
                              ...(q.options || []),
                              `Варіант ${(q.options?.length || 0) + 1}`,
                            ],
                          })
                        }
                      >
                        + Додати варіант
                      </button>
                    </div>
                  )}

                  {q.type === 'true_false' && (
                    <div className="course-detail__field-group">
                      <span className="course-detail__field-label">Правильна відповідь</span>
                      <select
                        className="course-detail__field-input course-detail__select-inline"
                        value={q.correctBoolean ? 'true' : 'false'}
                        onChange={(e) =>
                          updateQuestion(q.id, {
                            correctBoolean: e.target.value === 'true',
                          })
                        }
                      >
                        <option value="true">Правда</option>
                        <option value="false">Неправда</option>
                      </select>
                    </div>
                  )}

                  {q.type === 'matching' && (
                    <div className="course-detail__field-group">
                      <span className="course-detail__field-label">Пари відповідностей</span>
                      {(q.matchingPairs || []).map((pair, pIdx) => (
                        <div key={pIdx} className="course-detail__quiz-pair-row">
                          <input
                            type="text"
                            className="course-detail__field-input"
                            value={pair.left}
                            placeholder="Ліва частина"
                            onChange={(e) => {
                              const nextPairs = [...(q.matchingPairs || [])];
                              nextPairs[pIdx] = {
                                ...nextPairs[pIdx],
                                left: e.target.value,
                              };
                              updateQuestion(q.id, { matchingPairs: nextPairs });
                            }}
                          />
                          <input
                            type="text"
                            className="course-detail__field-input"
                            value={pair.right}
                            placeholder="Правильна пара справа"
                            onChange={(e) => {
                              const nextPairs = [...(q.matchingPairs || [])];
                              nextPairs[pIdx] = {
                                ...nextPairs[pIdx],
                                right: e.target.value,
                              };
                              updateQuestion(q.id, { matchingPairs: nextPairs });
                            }}
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        onClick={() =>
                          updateQuestion(q.id, {
                            matchingPairs: [
                              ...(q.matchingPairs || []),
                              { left: '', right: '' },
                            ],
                          })
                        }
                      >
                        + Додати пару
                      </button>
                    </div>
                  )}

                  {q.type === 'ordering' && (
                    <div className="course-detail__field-group">
                      <span className="course-detail__field-label">
                        Правильний порядок елементів (зверху вниз)
                      </span>
                      {(q.orderedItems || []).map((itemText, oIdx) => (
                        <div key={oIdx} className="course-detail__quiz-option-row">
                          <strong>{oIdx + 1}.</strong>
                          <input
                            type="text"
                            className="course-detail__field-input"
                            value={itemText}
                            onChange={(e) => {
                              const nextList = [...(q.orderedItems || [])];
                              nextList[oIdx] = e.target.value;
                              updateQuestion(q.id, { orderedItems: nextList });
                            }}
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        className="course-detail__back-btn"
                        onClick={() =>
                          updateQuestion(q.id, {
                            orderedItems: [
                              ...(q.orderedItems || []),
                              `Крок ${(q.orderedItems?.length || 0) + 1}`,
                            ],
                          })
                        }
                      >
                        + Додати крок
                      </button>
                    </div>
                  )}

                  {q.type === 'fill_blank' && (
                    <div className="course-detail__field-group">
                      <span className="course-detail__field-label">
                        Текст із пропуском (використовуйте ___)
                      </span>
                      <input
                        type="text"
                        className="course-detail__field-input"
                        value={q.blankText}
                        onChange={(e) =>
                          updateQuestion(q.id, { blankText: e.target.value })
                        }
                      />
                      <span className="course-detail__field-label">Еталонна відповідь</span>
                      <input
                        type="text"
                        className="course-detail__field-input"
                        value={q.correctBlankAnswer}
                        onChange={(e) =>
                          updateQuestion(q.id, { correctBlankAnswer: e.target.value })
                        }
                      />
                    </div>
                  )}

                  {q.type === 'numeric' && (
                    <div className="course-detail__practice-settings-grid">
                      <div className="course-detail__field-group">
                        <span className="course-detail__field-label">Правильне число</span>
                        <input
                          type="number"
                          step="any"
                          className="course-detail__field-input"
                          value={q.correctNumber}
                          onChange={(e) =>
                            updateQuestion(q.id, { correctNumber: e.target.value })
                          }
                        />
                      </div>
                      <div className="course-detail__field-group">
                        <span className="course-detail__field-label">
                          Допустима похибка (±)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          className="course-detail__field-input"
                          value={q.numericTolerance}
                          onChange={(e) =>
                            updateQuestion(q.id, { numericTolerance: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}

          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={isSaving}
            >
              {isSaving ? 'Збереження...' : 'Зберегти зміни'}
            </button>
          </div>
        </form>
      ) : isEditing ? (
        <form className="course-detail__lecture-form" onSubmit={handleSaveEdit}>
          <div className="course-detail__lecture-topbar">
            <h2 className="course-detail__lecture-heading">Редагування уроку</h2>
            <label className="course-detail__publish-label">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span>Опубліковано</span>
            </label>
          </div>

          <div className="course-detail__field-group">
            <span className="course-detail__field-label">Назва уроку</span>
            <input
              type="text"
              className="course-detail__field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="course-detail__blocks-section">
            <div className="course-detail__blocks-toolbar">
              <span className="course-detail__field-label">Блоки матеріалу</span>
              <div className="course-detail__block-type-buttons">
                {BLOCK_TYPES.map((bt) => (
                  <button
                    key={bt.value}
                    type="button"
                    className="course-detail__block-add-btn"
                    onClick={() => handleAddBlock(bt.value)}
                  >
                    + {bt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="course-detail__editor-blocks">
              {blocks.map((blk, idx) => {
                const mediaInfo = parseMediaUrl(blk.url || '', blk.type);
                const previewSrc = blk.embedUrl || mediaInfo.embedUrl;

                return (
                  <div key={blk.id} className="course-detail__editor-block">
                    <div className="course-detail__editor-block-head">
                      <div className="course-detail__editor-block-meta">
                        <strong>#{idx + 1}</strong>
                        <select
                          className="course-detail__field-input course-detail__select-inline"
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

                      <div className="course-detail__editor-block-controls">
                        <button
                          type="button"
                          className="course-detail__back-btn"
                          disabled={idx === 0}
                          onClick={() => handleMoveBlock(idx, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="course-detail__back-btn"
                          disabled={idx === blocks.length - 1}
                          onClick={() => handleMoveBlock(idx, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="course-detail__back-btn"
                          disabled={blocks.length === 1}
                          onClick={() => handleRemoveBlock(blk.id)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {blk.type !== 'divider' && (
                      <div className="course-detail__field-group">
                        <span className="course-detail__field-label">Заголовок</span>
                        <input
                          type="text"
                          className="course-detail__field-input"
                          value={blk.title}
                          onChange={(e) => updateBlock(blk.id, { title: e.target.value })}
                        />
                      </div>
                    )}

                    {['text', 'note', 'code', 'link'].includes(blk.type) && (
                      <div className="course-detail__field-group">
                        <span className="course-detail__field-label">
                          {blk.type === 'code'
                            ? 'Код'
                            : blk.type === 'link'
                            ? 'Опис покликання'
                            : 'Текст'}
                        </span>
                        <textarea
                          rows={blk.type === 'code' ? 5 : 3}
                          className={`course-detail__field-textarea ${
                            blk.type === 'code' ? 'course-detail__textarea--code' : ''
                          }`}
                          value={blk.content}
                          onChange={(e) => updateBlock(blk.id, { content: e.target.value })}
                        />
                      </div>
                    )}

                    {['image', 'video', 'document', 'presentation', 'link'].includes(
                      blk.type
                    ) && (
                      <div className="course-detail__field-group">
                        <span className="course-detail__field-label">Посилання</span>
                        <input
                          type="url"
                          className="course-detail__field-input"
                          value={blk.url}
                          onChange={(e) => updateBlock(blk.id, { url: e.target.value })}
                        />
                      </div>
                    )}

                    {['image', 'video', 'document', 'presentation'].includes(blk.type) &&
                      previewSrc && (
                        <div className="course-detail__media-preview">
                          {blk.type === 'image' ? (
                            <img
                              src={previewSrc}
                              alt={blk.title || 'Зображення'}
                              className="course-detail__preview-image"
                            />
                          ) : (
                            <iframe
                              src={previewSrc}
                              title={blk.title || 'Вбудований матеріал'}
                              className={`course-detail__preview-frame ${
                                blk.type === 'document'
                                  ? 'course-detail__preview-frame--doc'
                                  : ''
                              }`}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          )}
                        </div>
                      )}

                    {blk.type === 'table' && (
                      <div className="course-detail__table-box">
                        <div className="course-detail__table-actions">
                          <button
                            type="button"
                            className="course-detail__back-btn"
                            onClick={() => handleAddTableCol(blk.id)}
                          >
                            + Стовпець
                          </button>
                          <button
                            type="button"
                            className="course-detail__back-btn"
                            onClick={() => handleAddTableRow(blk.id)}
                          >
                            + Рядок
                          </button>
                        </div>
                        <div className="course-detail__table-scroll">
                          <table className="course-detail__mini-table">
                            <thead>
                              <tr>
                                {(blk.table?.headers || []).map((h, cIdx) => (
                                  <th key={cIdx}>
                                    <input
                                      type="text"
                                      className="course-detail__field-input course-detail__input-cell"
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
                                        className="course-detail__field-input course-detail__input-cell"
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
                  </div>
                );
              })}
            </div>
          </div>

          {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}

          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={isSaving}
            >
              {isSaving ? 'Збереження...' : 'Зберегти зміни'}
            </button>
          </div>
        </form>
      ) : isLecture ? (
        <div className="course-detail__blocks-list">
          {Array.isArray(item.blocks) && item.blocks.length > 0 ? (
            item.blocks.map((blk, idx) => renderBlockContent(blk, idx))
          ) : (
            <div className="course-detail__content-block">
              <p className="course-detail__content-block-text">
                Матеріали поки що не додано.
              </p>
            </div>
          )}
        </div>
      ) : isReviewing ? (
        isQuiz ? (
          <QuizSubmissionsReview quiz={item} />
        ) : (
          <PracticeSubmissionsReview exercise={item} />
        )
      ) : isStudent ? (
        isQuiz ? (
          <QuizStudentRunner quiz={item} />
        ) : (
          <PracticeStudentRunner exercise={item} />
        )
      ) : (
        <div className="course-detail__blocks-list">
          {(item.summary || item.description) && (
            <div className="course-detail__content-block">
              <div className="course-detail__content-block-title">Короткий опис</div>
              <p className="course-detail__content-block-text">
                {item.summary || item.description}
              </p>
            </div>
          )}

          {isQuiz && Array.isArray(item.questions) && item.questions.length > 0 && (
            <div className="course-detail__content-block">
              <div className="course-detail__content-block-title">
                Питання тесту ({item.questions.length})
              </div>
              <ul className="course-detail__tasks-preview-list">
                {item.questions.map((q, idx) => (
                  <li key={q.id || idx}>
                    <strong>#{idx + 1}</strong> ({q.points ?? 1} б.): {q.prompt}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isQuiz && Array.isArray(item.tasks) && item.tasks.length > 0 && (
            <div className="course-detail__content-block">
              <div className="course-detail__content-block-title">
                Підзавдання ({item.tasks.length})
              </div>
              <ul className="course-detail__tasks-preview-list">
                {item.tasks.map((t, idx) => (
                  <li key={t.id || idx}>
                    <strong>#{idx + 1}</strong> ({t.answerType === 'url' ? 'URL' : 'Текст'}):{' '}
                    {t.prompt}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(item.blocks) &&
            item.blocks.map((blk, idx) => renderBlockContent(blk, idx))}
        </div>
      )}
    </div>
  );
}
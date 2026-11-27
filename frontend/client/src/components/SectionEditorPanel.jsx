import { useEffect, useState } from 'react';
import { parseMediaUrl } from '../utils/mediaParser';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const ACTIVITY_OPTIONS = [
  { value: 'lecture', label: 'Лекційне заняття' },
  { value: 'practice', label: 'Практичне завдання' },
  { value: 'quiz', label: 'Тестування' },
];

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

function createTask(answerType = 'text') {
  const id = `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    prompt: '',
    hint: '',
    answerType,
    placeholder: '',
  };
}

function createQuestion(type = 'single') {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    type,
    prompt: '',
    points: 1,
    options: ['Варіант 1', 'Варіант 2'],
    correctOptionIndex: 0,
    correctOptionIndices: [0],
    correctBoolean: true,
    matchingPairs: [{ left: '', right: '' }],
    orderedItems: ['Крок 1', 'Крок 2'],
    blankText: 'Столиця України — ___',
    blankMode: 'input',
    correctBlankAnswer: 'Київ',
    correctNumber: 0,
    numericTolerance: 0,
  };
}

export default function SectionEditorPanel({
  courseId,
  section,
  sectionNumber,
  plusIconUrl,
  onSaveSection,
  onActivityCreated,
}) {
  const [title, setTitle] = useState(section?.title || '');
  const [description, setDescription] = useState(section?.description || '');
  const [sectionStatus, setSectionStatus] = useState('');

  const [isActivityEditorOpen, setIsActivityEditorOpen] = useState(false);
  const [activityType, setActivityType] = useState('');

  const [activityTitle, setActivityTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [dueDate, setDueDate] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(0);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  const [tasks, setTasks] = useState([createTask('text')]);
  const [blocks, setBlocks] = useState([createBlock('text')]);
  const [questions, setQuestions] = useState([createQuestion('single')]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activityError, setActivityError] = useState('');

  const resetActivityForm = () => {
    setActivityTitle('');
    setSummary('');
    setIsPublished(true);
    setDueDate('');
    setMaxAttempts(1);
    setTimeLimitMinutes(0);
    setShuffleOptions(false);
    setTasks([createTask('text')]);
    setBlocks([createBlock('text')]);
    setQuestions([createQuestion('single')]);
    setActivityError('');
  };

  useEffect(() => {
    setTitle(section?.title || '');
    setDescription(section?.description || '');
    setSectionStatus('');
    setIsActivityEditorOpen(false);
    setActivityType('');
    resetActivityForm();
  }, [section]);

  const handleSaveSectionSubmit = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setSectionStatus('');

    await onSaveSection?.({
      ...section,
      title: cleanTitle,
      description: description.trim(),
    });
    setSectionStatus('Зміни теми збережено');
  };

  const handleOpenActivityEditor = () => {
    setIsActivityEditorOpen((prev) => {
      const next = !prev;
      if (!next) {
        setActivityType('');
        resetActivityForm();
      }
      return next;
    });
  };

  const updateTask = (taskId, patch) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
  };

  const handleAddTask = (answerType = 'text') => {
    setTasks((prev) => [...prev, createTask(answerType)]);
  };

  const handleRemoveTask = (taskId) => {
    setTasks((prev) => (prev.length > 1 ? prev.filter((t) => t.id !== taskId) : prev));
  };

  const handleMoveTask = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= tasks.length) return;
    setTasks((prev) => {
      const copy = [...prev];
      const tmp = copy[index];
      copy[index] = copy[target];
      copy[target] = tmp;
      return copy;
    });
  };

  const updateQuestion = (qId, patch) => {
    setQuestions((prev) => prev.map((q) => (q.id === qId ? { ...q, ...patch } : q)));
  };

  const handleAddQuestion = (type = 'single') => {
    setQuestions((prev) => [...prev, createQuestion(type)]);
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
        return {
          ...blk,
          table: {
            ...(blk.table || {}),
            rows: [...(blk.table?.rows || []), Array(colsCount).fill('')],
          },
        };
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

  const buildNormalizedBlocks = () =>
    blocks.map((blk, idx) => {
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

  const handleSubmitActivity = async (e) => {
    e.preventDefault();
    setActivityError('');

    const cleanTitle = activityTitle.trim();
    if (!cleanTitle) {
      setActivityError('Введіть назву діяльності');
      return;
    }

    const targetSectionId = section?.id || section?._id;

    if (activityType === 'quiz') {
      const cleanQuestions = questions
        .map((q, idx) => ({
          ...q,
          order: idx,
          prompt: String(q.prompt || '').trim(),
          points: Math.max(0.5, Number(q.points) || 1),
        }))
        .filter((q) => q.prompt.length > 0);

      if (cleanQuestions.length === 0) {
        setActivityError('Додайте формулювання хоча б для одного питання тесту');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/quizzes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            courseId,
            sectionId: targetSectionId,
            title: cleanTitle,
            description: summary.trim(),
            isPublished,
            dueDate: dueDate ? new Date(dueDate).toISOString() : null,
            maxAttempts: Math.max(0, Number(maxAttempts) || 0),
            timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
            shuffleOptions,
            questions: cleanQuestions,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActivityError(data.message || 'Не вдалося створити тест');
          return;
        }

        const createdQuiz = data.quiz;
        setActivityType('');
        setIsActivityEditorOpen(false);
        resetActivityForm();
        await onActivityCreated?.(
          {
            id: createdQuiz?.id || createdQuiz?._id,
            kind: 'quiz',
            title: createdQuiz?.title || cleanTitle,
            description: createdQuiz?.description || summary.trim(),
            isPublished: createdQuiz?.isPublished ?? isPublished,
            dueDate: createdQuiz?.dueDate || (dueDate ? new Date(dueDate).toISOString() : null),
            maxAttempts: createdQuiz?.maxAttempts ?? (Number(maxAttempts) || 0),
            timeLimitMinutes: createdQuiz?.timeLimitMinutes ?? (Number(timeLimitMinutes) || 0),
            shuffleOptions: createdQuiz?.shuffleOptions ?? shuffleOptions,
            questions: createdQuiz?.questions || cleanQuestions,
            order: createdQuiz?.order ?? (section?.items?.length || 0) + 1,
            status: 'pending',
          },
          targetSectionId
        );
      } catch (err) {
        console.error('Помилка створення тесту:', err);
        setActivityError('Не вдалося зʼєднатися із сервером');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (activityType === 'practice') {
      const cleanTasks = tasks
        .map((t, idx) => ({
          order: idx,
          prompt: (t.prompt || '').trim(),
          hint: (t.hint || '').trim(),
          answerType: t.answerType === 'url' ? 'url' : 'text',
          placeholder: (t.placeholder || '').trim(),
        }))
        .filter((t) => t.prompt.length > 0);

      if (cleanTasks.length === 0) {
        setActivityError('Додайте опис хоча б для одного завдання');
        return;
      }

      const normalizedBlocks = buildNormalizedBlocks();
      setIsSubmitting(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/exercises`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            courseId,
            sectionId: targetSectionId,
            title: cleanTitle,
            summary: summary.trim(),
            isPublished,
            dueDate: dueDate ? new Date(dueDate).toISOString() : null,
            maxAttempts: Math.max(0, Number(maxAttempts) || 0),
            timeLimitMinutes: Math.max(0, Number(timeLimitMinutes) || 0),
            tasks: cleanTasks,
            blocks: normalizedBlocks,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActivityError(data.message || 'Не вдалося створити практичне завдання');
          return;
        }

        const createdEx = data.exercise;
        setActivityType('');
        setIsActivityEditorOpen(false);
        resetActivityForm();
        await onActivityCreated?.(
          {
            id: createdEx?.id || createdEx?._id,
            kind: 'practice',
            title: createdEx?.title || cleanTitle,
            summary: createdEx?.summary || summary.trim(),
            isPublished: createdEx?.isPublished ?? isPublished,
            dueDate: createdEx?.dueDate || (dueDate ? new Date(dueDate).toISOString() : null),
            maxAttempts: createdEx?.maxAttempts ?? (Number(maxAttempts) || 0),
            timeLimitMinutes: createdEx?.timeLimitMinutes ?? (Number(timeLimitMinutes) || 0),
            tasks: createdEx?.tasks || cleanTasks,
            blocks: createdEx?.blocks || normalizedBlocks,
            order: createdEx?.order ?? (section?.items?.length || 0) + 1,
            status: 'pending',
          },
          targetSectionId
        );
      } catch (err) {
        console.error('Помилка створення практичного завдання:', err);
        setActivityError('Не вдалося зʼєднатися із сервером');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const normalizedBlocks = buildNormalizedBlocks();
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          courseId,
          sectionId: targetSectionId,
          title: cleanTitle,
          isPublished,
          blocks: normalizedBlocks,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActivityError(data.message || 'Не вдалося створити лекційне заняття');
        return;
      }

      const createdLesson = data.lesson;
      setActivityType('');
      setIsActivityEditorOpen(false);
      resetActivityForm();
      await onActivityCreated?.(
        {
          id: createdLesson?.id || createdLesson?._id,
          kind: 'lecture',
          title: createdLesson?.title || cleanTitle,
          isPublished: createdLesson?.isPublished ?? isPublished,
          blocks: createdLesson?.blocks || normalizedBlocks,
          order: createdLesson?.order ?? (section?.items?.length || 0) + 1,
          status: 'completed',
        },
        targetSectionId
      );
    } catch (err) {
      console.error('Помилка створення лекційного заняття:', err);
      setActivityError('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderBlocksEditor = () => (
    <div className="course-detail__blocks-section">
      <div className="course-detail__blocks-toolbar">
        <span className="course-detail__field-label">
          {activityType === 'practice'
            ? 'Додаткові матеріали та пояснення (необовʼязково)'
            : 'Блоки матеріалу'}
        </span>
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
          const mediaInfo = parseMediaUrl(blk.url, blk.type);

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

              {['image', 'video', 'document', 'presentation', 'link'].includes(blk.type) && (
                <div className="course-detail__field-group">
                  <span className="course-detail__field-label">Посилання</span>
                  <input
                    type="url"
                    className="course-detail__field-input"
                    value={blk.url}
                    onChange={(e) => updateBlock(blk.id, { url: e.target.value })}
                    placeholder="https://..."
                  />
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
                                    handleTableCellChange(blk.id, rIdx, cIdx, e.target.value)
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

              {['image', 'video', 'document', 'presentation'].includes(blk.type) &&
                mediaInfo.embedUrl && (
                  <div className="course-detail__media-preview">
                    {blk.type === 'image' ? (
                      <img
                        src={mediaInfo.embedUrl}
                        alt={blk.title || 'Зображення'}
                        className="course-detail__preview-image"
                      />
                    ) : (
                      <iframe
                        src={mediaInfo.embedUrl}
                        title={blk.title || 'Вбудований матеріал'}
                        className={`course-detail__preview-frame ${
                          blk.type === 'document' ? 'course-detail__preview-frame--doc' : ''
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
  );

  const renderQuizQuestionsEditor = () => (
    <div className="course-detail__blocks-section">
      <div className="course-detail__blocks-toolbar">
        <span className="course-detail__field-label">Питання тесту</span>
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
                    onChange={(e) => updateQuestion(q.id, { points: e.target.value })}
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
                placeholder="Введіть текст питання..."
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
                        name={`q-correct-${q.id}`}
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
                            const nextOpts = (q.options || []).filter((_, i) => i !== oIdx);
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
                      options: [...(q.options || []), `Варіант ${(q.options?.length || 0) + 1}`],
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
                    updateQuestion(q.id, { correctBoolean: e.target.value === 'true' })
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
                        nextPairs[pIdx] = { ...nextPairs[pIdx], left: e.target.value };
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
                        nextPairs[pIdx] = { ...nextPairs[pIdx], right: e.target.value };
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
                      matchingPairs: [...(q.matchingPairs || []), { left: '', right: '' }],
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
                  onChange={(e) => updateQuestion(q.id, { blankText: e.target.value })}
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
                    onChange={(e) => updateQuestion(q.id, { correctNumber: e.target.value })}
                  />
                </div>
                <div className="course-detail__field-group">
                  <span className="course-detail__field-label">Допустима похибка (±)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="course-detail__field-input"
                    value={q.numericTolerance}
                    onChange={(e) => updateQuestion(q.id, { numericTolerance: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="course-detail__program-card">
      <div className="course-detail__item-viewer-header">
        <div>
          <h1 className="course-detail__program-title">
            <span className="course-detail__section-hash">#{sectionNumber}</span>{' '}
            {section?.title || 'Тема'}
          </h1>
          <p className="course-detail__program-meta">
            Редагування теми та створення активностей
          </p>
        </div>

        <button
          type="button"
          className="course-detail__sidebar-btn course-detail__activity-trigger"
          onClick={handleOpenActivityEditor}
        >
          {plusIconUrl && (
            <img src={plusIconUrl} alt="" className="course-detail__sidebar-btn-icon" />
          )}
          <span>{isActivityEditorOpen ? 'Закрити редактор' : 'Створити діяльність'}</span>
        </button>
      </div>

      {isActivityEditorOpen ? (
        <div className="course-detail__activity-editor">
          <div className="course-detail__field-group">
            <label className="course-detail__field-label" htmlFor="activity-kind-select">
              Вид діяльності
            </label>
            <select
              id="activity-kind-select"
              className="course-detail__field-input"
              value={activityType}
              onChange={(e) => {
                setActivityType(e.target.value);
                setActivityError('');
              }}
            >
              <option value="">Оберіть вид діяльності...</option>
              {ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {activityType && (
            <form className="course-detail__lecture-form" onSubmit={handleSubmitActivity}>
              <div className="course-detail__lecture-topbar">
                <h2 className="course-detail__lecture-heading">
                  {activityType === 'quiz'
                    ? 'Новий тест'
                    : activityType === 'practice'
                    ? 'Нове практичне завдання'
                    : 'Нове лекційне заняття'}
                </h2>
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
                <label className="course-detail__field-label">Назва</label>
                <input
                  type="text"
                  className="course-detail__field-input"
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder="Введіть назву..."
                />
              </div>

              {activityType !== 'lecture' && (
                <>
                  <div className="course-detail__field-group">
                    <label className="course-detail__field-label">Короткий опис</label>
                    <textarea
                      rows={2}
                      className="course-detail__field-textarea"
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                    />
                  </div>

                  <div className="course-detail__practice-settings-grid">
                    <div className="course-detail__field-group">
                      <label className="course-detail__field-label">
                        Дата та час закінчення (формально)
                      </label>
                      <input
                        type="datetime-local"
                        className="course-detail__field-input"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    </div>

                    <div className="course-detail__field-group">
                      <label className="course-detail__field-label">
                        Кількість спроб (0 — без обмежень)
                      </label>
                      <input
                        type="number"
                        min={0}
                        className="course-detail__field-input"
                        value={maxAttempts}
                        onChange={(e) => setMaxAttempts(e.target.value)}
                      />
                    </div>

                    <div className="course-detail__field-group">
                      <label className="course-detail__field-label">
                        Обмеження часу, хв (0 — без обмеження)
                      </label>
                      <input
                        type="number"
                        min={0}
                        className="course-detail__field-input"
                        value={timeLimitMinutes}
                        onChange={(e) => setTimeLimitMinutes(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              )}

              {activityType === 'quiz' && (
                <>
                  <label className="course-detail__publish-label">
                    <input
                      type="checkbox"
                      checked={shuffleOptions}
                      onChange={(e) => setShuffleOptions(e.target.checked)}
                    />
                    <span>Перемішувати варіанти відповідей / пари для учня</span>
                  </label>
                  {renderQuizQuestionsEditor()}
                </>
              )}

              {activityType === 'practice' && (
                <div className="course-detail__blocks-section">
                  <div className="course-detail__blocks-toolbar">
                    <span className="course-detail__field-label">Завдання для учня</span>
                    <div className="course-detail__block-type-buttons">
                      <button
                        type="button"
                        className="course-detail__block-add-btn"
                        onClick={() => handleAddTask('text')}
                      >
                        + Текстове завдання
                      </button>
                      <button
                        type="button"
                        className="course-detail__block-add-btn"
                        onClick={() => handleAddTask('url')}
                      >
                        + Завдання з покликанням
                      </button>
                    </div>
                  </div>

                  <div className="course-detail__editor-blocks">
                    {tasks.map((tsk, idx) => (
                      <div key={tsk.id} className="course-detail__editor-block">
                        <div className="course-detail__editor-block-head">
                          <div className="course-detail__editor-block-meta">
                            <strong>Завдання #{idx + 1}</strong>
                            <select
                              className="course-detail__field-input course-detail__select-inline"
                              value={tsk.answerType}
                              onChange={(e) =>
                                updateTask(tsk.id, { answerType: e.target.value })
                              }
                            >
                              <option value="text">Відповідь: Текст</option>
                              <option value="url">Відповідь: Покликання (URL)</option>
                            </select>
                          </div>
                          <div className="course-detail__editor-block-controls">
                            <button
                              type="button"
                              className="course-detail__back-btn"
                              disabled={idx === 0}
                              onClick={() => handleMoveTask(idx, -1)}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="course-detail__back-btn"
                              disabled={idx === tasks.length - 1}
                              onClick={() => handleMoveTask(idx, 1)}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="course-detail__back-btn"
                              disabled={tasks.length === 1}
                              onClick={() => handleRemoveTask(tsk.id)}
                            >
                              ✕
                            </button>
                          </div>
                        </div>

                        <div className="course-detail__field-group">
                          <span className="course-detail__field-label">Опис завдання</span>
                          <textarea
                            rows={2}
                            className="course-detail__field-textarea"
                            value={tsk.prompt}
                            onChange={(e) => updateTask(tsk.id, { prompt: e.target.value })}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activityType !== 'quiz' && renderBlocksEditor()}

              {activityError && <p className="course-detail__inline-error">{activityError}</p>}

              <div className="course-detail__form-actions">
                <button
                  type="button"
                  className="course-detail__back-btn"
                  onClick={() => {
                    setActivityType('');
                    setIsActivityEditorOpen(false);
                    resetActivityForm();
                  }}
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="course-detail__sidebar-btn course-detail__save-btn"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Збереження...' : 'Зберегти'}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <form className="course-detail__section-form" onSubmit={handleSaveSectionSubmit}>
          <label className="course-detail__field-group">
            <span className="course-detail__field-label">Назва теми</span>
            <input
              type="text"
              className="course-detail__field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="course-detail__field-group">
            <span className="course-detail__field-label">Опис теми</span>
            <textarea
              rows={3}
              className="course-detail__field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          {sectionStatus && <p className="course-detail__inline-status">{sectionStatus}</p>}
          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
            >
              Зберегти тему
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
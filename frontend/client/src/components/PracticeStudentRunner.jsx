import { useEffect, useMemo, useState } from 'react';
import { parseMediaUrl } from '../utils/mediaParser';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(remSec)}` : `${pad(mins)}:${pad(remSec)}`;
}

function formatDueDate(dueDateStr) {
  if (!dueDateStr) return 'Не вказано (здати можна будь-коли)';
  const d = new Date(dueDateStr);
  if (Number.isNaN(d.getTime())) return 'Не вказано';
  return d.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderHelperBlock(blk, idx) {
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
      {blk.title && <div className="course-detail__content-block-title">{blk.title}</div>}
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
            alt={blk.title || 'Зображення'}
            className="course-detail__preview-image"
          />
        </div>
      )}
      {(type === 'video' || type === 'document' || type === 'presentation') && embedSrc && (
        <div className="course-detail__media-preview">
          <iframe
            src={embedSrc}
            title={blk.title || 'Матеріал'}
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
          {blk.content && <p className="course-detail__content-block-text">{blk.content}</p>}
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
    </div>
  );
}

export default function PracticeStudentRunner({ exercise, onSubmitted }) {
  const [submissions, setSubmissions] = useState([]);
  const [activeSubmission, setActiveSubmission] = useState(null);
  const [isLoadingSubs, setIsLoadingSubs] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Відповіді по taskId: { [taskId]: { textAnswer: '', urlAnswer: '' } }
  const [answersMap, setAnswersMap] = useState({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const tasks = useMemo(
    () => (Array.isArray(exercise?.tasks) ? exercise.tasks : []),
    [exercise]
  );

  const maxAttempts = Number(exercise?.maxAttempts) || 0;
  const timeLimitMinutes = Number(exercise?.timeLimitMinutes) || 0;
  const timeLimitSeconds = timeLimitMinutes > 0 ? timeLimitMinutes * 60 : 0;

  const completedAttempts = useMemo(
    () => submissions.filter((s) => s.status !== 'in_progress'),
    [submissions]
  );

  const remainingAttempts =
    maxAttempts > 0 ? Math.max(0, maxAttempts - completedAttempts.length) : null;

  const canStartNewAttempt =
    !activeSubmission && (maxAttempts === 0 || completedAttempts.length < maxAttempts);

  const initAnswersForTasks = (existingAnswers = []) => {
    const initial = {};
    tasks.forEach((t, idx) => {
      const key = String(t.id || t._id || idx);
      const found = existingAnswers.find((a) => String(a.taskId) === key);
      initial[key] = {
        textAnswer: found?.textAnswer || '',
        urlAnswer: found?.urlAnswer || '',
      };
    });
    setAnswersMap(initial);
  };

  useEffect(() => {
    let cancelled = false;

    async function loadMySubmissions() {
      if (!exercise?.id) return;
      setIsLoadingSubs(true);
      setErrorMsg('');
      setSuccessMsg('');

      try {
        const res = await fetch(`${API_BASE_URL}/api/exercises/${exercise.id}/my-submissions`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) {
            setErrorMsg(data.message || 'Не вдалося завантажити дані спроб');
          }
          return;
        }

        if (!cancelled) {
          const list = Array.isArray(data.submissions) ? data.submissions : [];
          setSubmissions(list);
          const inProg = data.activeSubmission || null;
          setActiveSubmission(inProg);
          initAnswersForTasks(inProg?.answers || []);
          if (inProg?.startedAt) {
            const diff = Math.max(
              0,
              Math.floor((Date.now() - new Date(inProg.startedAt).getTime()) / 1000)
            );
            setElapsedSeconds(diff);
          } else {
            setElapsedSeconds(0);
          }
        }
      } catch (err) {
        console.error('Помилка завантаження спроб:', err);
        if (!cancelled) {
          setErrorMsg('Не вдалося зʼєднатися із сервером');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSubs(false);
        }
      }
    }

    loadMySubmissions();
    return () => {
      cancelled = true;
    };
  }, [exercise?.id]);

  // Таймер витраченого часу під час активної спроби
  useEffect(() => {
    if (!activeSubmission || activeSubmission.status !== 'in_progress') return;

    const startTime = activeSubmission.startedAt
      ? new Date(activeSubmission.startedAt).getTime()
      : Date.now();

    const updateTimer = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 1000);
    return () => clearInterval(intervalId);
  }, [activeSubmission]);

  const handleStartAttempt = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsStarting(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/exercises/${exercise.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося розпочати виконання');
        return;
      }

      const sub = data.submission;
      setActiveSubmission(sub);
      setSubmissions((prev) => {
        const filtered = prev.filter((s) => s.id !== sub.id);
        return [sub, ...filtered];
      });
      initAnswersForTasks(sub?.answers || []);
      setElapsedSeconds(0);
    } catch (err) {
      console.error('Помилка старту спроби:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsStarting(false);
    }
  };

  const handleAnswerChange = (taskKey, field, value) => {
    setAnswersMap((prev) => ({
      ...prev,
      [taskKey]: {
        textAnswer: prev[taskKey]?.textAnswer || '',
        urlAnswer: prev[taskKey]?.urlAnswer || '',
        [field]: value,
      },
    }));
  };

  const handleSubmitAttempt = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const payloadAnswers = tasks.map((t, idx) => {
      const key = String(t.id || t._id || idx);
      const ansType = t.answerType === 'url' ? 'url' : 'text';
      const current = answersMap[key] || { textAnswer: '', urlAnswer: '' };

      return {
        taskId: t.id || t._id,
        answerType: ansType,
        textAnswer: ansType === 'text' ? current.textAnswer : '',
        urlAnswer: ansType === 'url' ? current.urlAnswer.trim() : '',
      };
    });

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/exercises/${exercise.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          answers: payloadAnswers,
          durationSeconds: elapsedSeconds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося відправити відповідь');
        return;
      }

      const finishedSub = data.submission;
      setActiveSubmission(null);
      setSubmissions((prev) => {
        const filtered = prev.filter((s) => s.id !== finishedSub.id);
        return [finishedSub, ...filtered];
      });
      setSuccessMsg(
        `Спробу №${finishedSub.attemptNumber} успішно здано! Витрачено часу: ${formatDuration(
          finishedSub.durationSeconds
        )}.`
      );
      onSubmitted?.(exercise.id, finishedSub);
    } catch (err) {
      console.error('Помилка відправки відповіді:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingSubs) {
    return (
      <div className="course-detail__content-block">
        <p className="course-detail__content-block-text">Завантаження даних завдання...</p>
      </div>
    );
  }

  const isTimeOver = timeLimitSeconds > 0 && elapsedSeconds >= timeLimitSeconds;
  const remainingSeconds =
    timeLimitSeconds > 0 ? Math.max(0, timeLimitSeconds - elapsedSeconds) : 0;

  return (
    <div className="course-detail__practice-student">
      {/* Картка з умовами до старту або під час виконання */}
      <div className="course-detail__practice-meta-card">
        <div className="course-detail__practice-meta-row">
          <div>
            <strong>Термін закінчення:</strong> {formatDueDate(exercise.dueDate)}
          </div>
          <div>
            <strong>Обмеження часу:</strong>{' '}
            {timeLimitMinutes > 0 ? `${timeLimitMinutes} хв` : 'Без обмеження'}
          </div>
          <div>
            <strong>Спроби:</strong>{' '}
            {maxAttempts > 0
              ? `${completedAttempts.length} / ${maxAttempts} використано`
              : `${completedAttempts.length} здано (без обмежень)`}
          </div>
        </div>

        {exercise.summary && (
          <p className="course-detail__practice-summary">{exercise.summary}</p>
        )}
      </div>

      {successMsg && <p className="course-detail__inline-status">{successMsg}</p>}
      {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}

      {/* Якщо спроба ще не розпочата — показуємо прев'ю та кнопку «Розпочати» */}
      {!activeSubmission ? (
        <div className="course-detail__practice-start-box">
          {Array.isArray(exercise.blocks) && exercise.blocks.length > 0 && (
            <div className="course-detail__blocks-list">
              {exercise.blocks.map((blk, idx) => renderHelperBlock(blk, idx))}
            </div>
          )}

          <div className="course-detail__form-actions">
            {canStartNewAttempt ? (
              <button
                type="button"
                className="course-detail__sidebar-btn course-detail__save-btn"
                onClick={handleStartAttempt}
                disabled={isStarting}
              >
                {isStarting
                  ? 'Запуск...'
                  : completedAttempts.length > 0
                  ? 'Розпочати нову спробу'
                  : 'Розпочати'}
              </button>
            ) : (
              <span className="course-detail__inline-error">
                Ліміт спроб вичерпано ({remainingAttempts ?? 0} залишилось)
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Активне виконання практичного завдання */
        <form className="course-detail__lecture-form" onSubmit={handleSubmitAttempt}>
          <div className="course-detail__runner-topbar">
            <span className="course-detail__runner-badge">
              Спроба №{activeSubmission.attemptNumber}
            </span>
            <div className="course-detail__runner-timers">
              <span>Витрачено: {formatDuration(elapsedSeconds)}</span>
              {timeLimitSeconds > 0 && (
                <span
                  className={
                    isTimeOver ? 'course-detail__inline-error' : 'course-detail__inline-status'
                  }
                >
                  Залишилось: {formatDuration(remainingSeconds)}
                </span>
              )}
            </div>
          </div>

          {isTimeOver && (
            <p className="course-detail__inline-error">
              Відведений час сплив, але ви все ще можете завершити та відправити відповідь.
            </p>
          )}

          {Array.isArray(exercise.blocks) && exercise.blocks.length > 0 && (
            <div className="course-detail__blocks-list">
              {exercise.blocks.map((blk, idx) => renderHelperBlock(blk, idx))}
            </div>
          )}

          <div className="course-detail__tasks-runner-list">
            {tasks.map((tsk, idx) => {
              const key = String(tsk.id || tsk._id || idx);
              const isUrl = tsk.answerType === 'url';
              const current = answersMap[key] || { textAnswer: '', urlAnswer: '' };

              return (
                <div key={key} className="course-detail__runner-task-card">
                  <div className="course-detail__runner-task-title">
                    Завдання #{idx + 1}: {tsk.prompt}
                  </div>
                  <div className="course-detail__field-group">
                    <span className="course-detail__field-label">
                      {isUrl ? 'Покликання на роботу (URL)' : 'Текстова відповідь'}
                    </span>
                    {isUrl ? (
                      <input
                        type="url"
                        className="course-detail__field-input"
                        value={current.urlAnswer}
                        onChange={(e) => handleAnswerChange(key, 'urlAnswer', e.target.value)}
                        placeholder={tsk.placeholder || 'https://...'}
                      />
                    ) : (
                      <textarea
                        rows={4}
                        className="course-detail__field-textarea"
                        value={current.textAnswer}
                        onChange={(e) => handleAnswerChange(key, 'textAnswer', e.target.value)}
                        placeholder={tsk.placeholder || 'Введіть вашу відповідь...'}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="course-detail__form-actions">
            <button
              type="submit"
              className="course-detail__sidebar-btn course-detail__save-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Відправка...' : 'Відправити відповідь'}
            </button>
          </div>
        </form>
      )}

      {/* Історія завершених спроб учня */}
      {completedAttempts.length > 0 && (
        <div className="course-detail__submissions-history">
          <h3 className="course-detail__lecture-heading">Мої здані спроби</h3>
          <div className="course-detail__history-list">
            {completedAttempts.map((sub) => (
              <div key={sub.id} className="course-detail__history-item">
                <div className="course-detail__history-head">
                  <strong>Спроба №{sub.attemptNumber}</strong>
                  <span>Час: {formatDuration(sub.durationSeconds)}</span>
                  <span>
                    Статус:{' '}
                    {sub.status === 'graded'
                      ? `Оцінено (${sub.grade ?? '—'})`
                      : 'Відправлено'}
                  </span>
                </div>
                {sub.teacherComment && (
                  <p className="course-detail__content-block-text">
                    Коментар викладача: {sub.teacherComment}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
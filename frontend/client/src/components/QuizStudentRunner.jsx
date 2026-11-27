import { useEffect, useMemo, useRef, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(remSec)}` : `${pad(mins)}:${pad(remSec)}`;
}

function shuffledArray(arr = []) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function QuizStudentRunner({ quiz }) {
  const [attempts, setAttempts] = useState([]);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState({});
  const [questionDurations, setQuestionDurations] = useState({});
  const [questionChanges, setQuestionChanges] = useState({});
  const [eventLogs, setEventLogs] = useState([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const answersRef = useRef({});
  const durationsRef = useRef({});
  const changesRef = useRef({});
  const logsRef = useRef([]);

  answersRef.current = answersMap;
  durationsRef.current = questionDurations;
  changesRef.current = questionChanges;
  logsRef.current = eventLogs;

  const questions = useMemo(
    () => (Array.isArray(quiz?.questions) ? quiz.questions : []),
    [quiz?.id, quiz?.questions]
  );

  // Фіксуємо перемішування на старті/завантаженні спроби, щоб воно не перераховувалось при кожному рендері
  const shuffleSeedKey = `${quiz?.id || ''}-${activeAttempt?.id || 'idle'}`;

  const preparedQuestions = useMemo(() => {
    void shuffleSeedKey;
    return questions.map((q) => {
      const optionEntries = (q.options || []).map((label, origIndex) => ({
        label,
        origIndex,
      }));
      const displayedOptions = quiz?.shuffleOptions
        ? shuffledArray(optionEntries)
        : optionEntries;

      const rightChoices = quiz?.shuffleOptions
        ? shuffledArray((q.matchingPairs || []).map((p) => p.right))
        : (q.matchingPairs || []).map((p) => p.right);

      const initialOrder =
        q.type === 'ordering'
          ? quiz?.shuffleOptions
            ? shuffledArray(q.orderedItems || [])
            : [...(q.orderedItems || [])]
          : [];

      return {
        ...q,
        displayedOptions,
        rightChoices,
        initialOrder,
      };
    });
  }, [questions, quiz?.shuffleOptions, shuffleSeedKey]);

  const maxAttempts = Number(quiz?.maxAttempts) || 0;
  const timeLimitMinutes = Number(quiz?.timeLimitMinutes) || 0;
  const timeLimitSeconds = timeLimitMinutes > 0 ? timeLimitMinutes * 60 : 0;

  const completedAttempts = useMemo(
    () => attempts.filter((a) => a.status !== 'in_progress'),
    [attempts]
  );

  const canStart =
    !activeAttempt && (maxAttempts === 0 || completedAttempts.length < maxAttempts);

  const pushLog = (eventType, qIdx, details = '') => {
    const entry = {
      timestamp: new Date().toISOString(),
      eventType,
      questionIndex: qIdx,
      details,
    };
    logsRef.current = [...logsRef.current, entry];
    setEventLogs((prev) => [...prev, entry]);
  };

  const initRunnerState = (existingAnswers = [], sourceQuestions = preparedQuestions) => {
    const nextAns = {};
    const nextDur = {};
    const nextChg = {};

    sourceQuestions.forEach((q, idx) => {
      const key = String(q.id || q._id || idx);
      const found = existingAnswers.find((a) => String(a.questionId) === key);

      const defaultMatching = {};
      (q.matchingPairs || []).forEach((p) => {
        defaultMatching[p.left] = found?.matchingAnswers?.[p.left] ?? '';
      });

      nextAns[key] = {
        textAnswer: found?.textAnswer ?? '',
        selectedOptionIndex:
          found?.selectedOptionIndex !== undefined ? found.selectedOptionIndex : null,
        selectedOptionIndices: Array.isArray(found?.selectedOptionIndices)
          ? found.selectedOptionIndices
          : [],
        booleanAnswer:
          found?.booleanAnswer !== undefined ? found.booleanAnswer : null,
        matchingAnswers: defaultMatching,
        orderedAnswers:
          Array.isArray(found?.orderedAnswers) && found.orderedAnswers.length > 0
            ? found.orderedAnswers
            : q.initialOrder || q.orderedItems || [],
        blankAnswer: found?.blankAnswer ?? '',
        numericAnswer:
          found?.numericAnswer !== undefined && found?.numericAnswer !== null
            ? String(found.numericAnswer)
            : '',
      };
      nextDur[key] = Number(found?.timeSpentSeconds) || 0;
      nextChg[key] = Number(found?.answerChangesCount) || 0;
    });

    answersRef.current = nextAns;
    durationsRef.current = nextDur;
    changesRef.current = nextChg;
    logsRef.current = [];

    setAnswersMap(nextAns);
    setQuestionDurations(nextDur);
    setQuestionChanges(nextChg);
    setCurrentIdx(0);
    setEventLogs([]);
  };

  useEffect(() => {
    let cancelled = false;
    async function loadMyAttempts() {
      if (!quiz?.id) return;
      setIsLoading(true);
      setErrorMsg('');
      setSuccessMsg('');

      try {
        const res = await fetch(`${API_BASE_URL}/api/quizzes/${quiz.id}/my-attempts`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) setErrorMsg(data.message || 'Не вдалося завантажити спроби');
          return;
        }
        if (!cancelled) {
          const list = Array.isArray(data.attempts) ? data.attempts : [];
          setAttempts(list);
          const active = data.activeAttempt || null;
          setActiveAttempt(active);
          initRunnerState(active?.answers || []);
          if (active?.startedAt) {
            setElapsedSeconds(
              Math.max(
                0,
                Math.floor((Date.now() - new Date(active.startedAt).getTime()) / 1000)
              )
            );
          } else {
            setElapsedSeconds(0);
          }
        }
      } catch (err) {
        console.error('Помилка завантаження спроб тесту:', err);
        if (!cancelled) setErrorMsg('Не вдалося зʼєднатися із сервером');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadMyAttempts();
    return () => {
      cancelled = true;
    };
  }, [quiz?.id]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== 'in_progress') return;
    const startMs = activeAttempt.startedAt
      ? new Date(activeAttempt.startedAt).getTime()
      : Date.now();
    const activeQ = preparedQuestions[currentIdx];
    const activeKey = activeQ ? String(activeQ.id || activeQ._id || currentIdx) : '';

    const interval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      if (activeKey) {
        setQuestionDurations((prev) => {
          const next = {
            ...prev,
            [activeKey]: (prev[activeKey] || 0) + 1,
          };
          durationsRef.current = next;
          return next;
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeAttempt, currentIdx, preparedQuestions]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== 'in_progress') return;

    const handleVisibility = () => {
      if (document.hidden) {
        pushLog('tab_blur', currentIdx, 'Вкладка прихована або втрачено фокус');
      } else {
        pushLog('tab_focus', currentIdx, 'Повернення до вкладки тесту');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [activeAttempt, currentIdx]);

  const handleStartQuiz = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsStarting(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/quizzes/${quiz.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося розпочати тест');
        return;
      }
      setActiveAttempt(data.attempt);
      initRunnerState(data.attempt?.answers || []);
      setElapsedSeconds(0);
    } catch (err) {
      console.error('Помилка старту тесту:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsStarting(false);
    }
  };

  const recordAnswerChange = (qKey, qIdx, patch) => {
    const updatedAns = {
      ...answersRef.current,
      [qKey]: {
        ...(answersRef.current[qKey] || {}),
        ...patch,
      },
    };
    answersRef.current = updatedAns;
    setAnswersMap(updatedAns);

    const updatedChanges = {
      ...changesRef.current,
      [qKey]: (changesRef.current[qKey] || 0) + 1,
    };
    changesRef.current = updatedChanges;
    setQuestionChanges(updatedChanges);

    pushLog('answer_changed', qIdx, `Змінено відповідь на питання #${qIdx + 1}`);
  };

  const handlePrev = () => {
    if (currentIdx <= 0) return;
    const nextIdx = currentIdx - 1;
    pushLog('nav_prev', currentIdx, `Перехід назад до питання #${nextIdx + 1}`);
    setCurrentIdx(nextIdx);
  };

  const handleNext = () => {
    if (currentIdx >= preparedQuestions.length - 1) return;
    const nextIdx = currentIdx + 1;
    pushLog('nav_next', currentIdx, `Перехід далі до питання #${nextIdx + 1}`);
    setCurrentIdx(nextIdx);
  };

  const executeFinishQuiz = async () => {
    if (isSubmitting) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);

    const latestAnswers = answersRef.current;
    const latestDurations = durationsRef.current;
    const latestChanges = changesRef.current;
    const latestLogs = logsRef.current;

    const payloadAnswers = preparedQuestions.map((q, idx) => {
      const key = String(q.id || q._id || idx);
      const curr = latestAnswers[key] || {};
      return {
        questionId: q.id || q._id,
        type: q.type,
        textAnswer: curr.textAnswer ?? '',
        selectedOptionIndex: curr.selectedOptionIndex,
        selectedOptionIndices: curr.selectedOptionIndices || [],
        booleanAnswer: curr.booleanAnswer,
        matchingAnswers: curr.matchingAnswers || {},
        orderedAnswers: curr.orderedAnswers || [],
        blankAnswer: curr.blankAnswer ?? '',
        numericAnswer: curr.numericAnswer,
        timeSpentSeconds: latestDurations[key] || 0,
        answerChangesCount: latestChanges[key] || 0,
      };
    });

    try {
      const res = await fetch(`${API_BASE_URL}/api/quizzes/${quiz.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          answers: payloadAnswers,
          durationSeconds: elapsedSeconds,
          logs: latestLogs,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося завершити тест');
        return;
      }

      const finished = data.attempt;
      setActiveAttempt(null);
      setAttempts((prev) => [
        finished,
        ...prev.filter((a) => a.id !== finished.id),
      ]);
      setSuccessMsg(
        finished.formattedGrade
          ? `Тест завершено! Оцінка: ${finished.formattedGrade}`
          : 'Тест завершено та відправлено на перевірку.'
      );
    } catch (err) {
      console.error('Помилка завершення тесту:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinishQuiz = async (e) => {
    e.preventDefault();
    await executeFinishQuiz();
  };

  if (isLoading) {
    return (
      <div className="course-detail__content-block">
        <p className="course-detail__content-block-text">Завантаження тесту...</p>
      </div>
    );
  }

  const isLastQuestion = currentIdx === preparedQuestions.length - 1;
  const q = preparedQuestions[currentIdx];
  const qKey = q ? String(q.id || q._id || currentIdx) : '';
  const qAns = answersMap[qKey] || {};

  return (
    <div className="course-detail__practice-student">
      <div className="course-detail__practice-meta-card">
        <div className="course-detail__practice-meta-row">
          <div>
            <strong>Питань:</strong> {preparedQuestions.length}
          </div>
          <div>
            <strong>Обмеження часу:</strong>{' '}
            {timeLimitMinutes > 0 ? `${timeLimitMinutes} хв` : 'Без обмеження'}
          </div>
          <div>
            <strong>Спроби:</strong>{' '}
            {maxAttempts > 0
              ? `${completedAttempts.length} / ${maxAttempts}`
              : `${completedAttempts.length} (без обмежень)`}
          </div>
        </div>
        {quiz.description && (
          <p className="course-detail__practice-summary">{quiz.description}</p>
        )}
      </div>

      {successMsg && <p className="course-detail__inline-status">{successMsg}</p>}
      {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}

      {!activeAttempt ? (
        <div className="course-detail__form-actions">
          {canStart ? (
            <button
              type="button"
              className="course-detail__sidebar-btn course-detail__save-btn"
              onClick={handleStartQuiz}
              disabled={isStarting}
            >
              {isStarting ? 'Запуск...' : 'Розпочати тест'}
            </button>
          ) : (
            <span className="course-detail__inline-error">Ліміт спроб вичерпано</span>
          )}
        </div>
      ) : q ? (
        <form
          className="course-detail__lecture-form"
          onSubmit={handleFinishQuiz}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && !isLastQuestion) {
              e.preventDefault();
              handleNext();
            }
          }}
        >
          <div className="course-detail__runner-topbar">
            <span className="course-detail__runner-badge">
              Питання {currentIdx + 1} з {preparedQuestions.length} · Спроба #
              {activeAttempt.attemptNumber}
            </span>
            <div className="course-detail__runner-timers">
              <span>Час: {formatDuration(elapsedSeconds)}</span>
              {timeLimitSeconds > 0 && (
                <span>
                  Залишилось:{' '}
                  {formatDuration(Math.max(0, timeLimitSeconds - elapsedSeconds))}
                </span>
              )}
            </div>
          </div>

          <div className="course-detail__runner-task-card">
            <div className="course-detail__runner-task-title">
              #{currentIdx + 1}. {q.prompt} ({q.points} б.)
            </div>

            {q.type === 'text' && (
              <textarea
                rows={4}
                className="course-detail__field-textarea"
                value={qAns.textAnswer || ''}
                onChange={(e) =>
                  recordAnswerChange(qKey, currentIdx, { textAnswer: e.target.value })
                }
                placeholder="Введіть текстову відповідь..."
              />
            )}

            {q.type === 'single' && (
              <div className="course-detail__quiz-answer-options">
                {(q.displayedOptions || []).map((opt) => (
                  <label key={opt.origIndex} className="course-detail__publish-label">
                    <input
                      type="radio"
                      name={`ans-single-${qKey}`}
                      checked={Number(qAns.selectedOptionIndex) === opt.origIndex}
                      onChange={() =>
                        recordAnswerChange(qKey, currentIdx, {
                          selectedOptionIndex: opt.origIndex,
                        })
                      }
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            )}

            {q.type === 'multiple' && (
              <div className="course-detail__quiz-answer-options">
                {(q.displayedOptions || []).map((opt) => {
                  const sel = qAns.selectedOptionIndices || [];
                  const checked = sel.includes(opt.origIndex);
                  return (
                    <label key={opt.origIndex} className="course-detail__publish-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? sel.filter((x) => x !== opt.origIndex)
                            : [...sel, opt.origIndex];
                          recordAnswerChange(qKey, currentIdx, {
                            selectedOptionIndices: next,
                          });
                        }}
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {q.type === 'true_false' && (
              <div className="course-detail__quiz-answer-options">
                <label className="course-detail__publish-label">
                  <input
                    type="radio"
                    name={`ans-tf-${qKey}`}
                    checked={qAns.booleanAnswer === true}
                    onChange={() =>
                      recordAnswerChange(qKey, currentIdx, { booleanAnswer: true })
                    }
                  />
                  <span>Правда</span>
                </label>
                <label className="course-detail__publish-label">
                  <input
                    type="radio"
                    name={`ans-tf-${qKey}`}
                    checked={qAns.booleanAnswer === false}
                    onChange={() =>
                      recordAnswerChange(qKey, currentIdx, { booleanAnswer: false })
                    }
                  />
                  <span>Неправда</span>
                </label>
              </div>
            )}

            {q.type === 'matching' && (
              <div className="course-detail__quiz-answer-options">
                {(q.matchingPairs || []).map((pair, pIdx) => (
                  <div key={pIdx} className="course-detail__quiz-pair-row">
                    <strong>{pair.left}</strong>
                    <select
                      className="course-detail__field-input"
                      value={qAns.matchingAnswers?.[pair.left] ?? ''}
                      onChange={(e) =>
                        recordAnswerChange(qKey, currentIdx, {
                          matchingAnswers: {
                            ...(qAns.matchingAnswers || {}),
                            [pair.left]: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="">Оберіть відповідність...</option>
                      {(q.rightChoices || []).map((rOpt, rIdx) => (
                        <option key={rIdx} value={rOpt}>
                          {rOpt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'ordering' && (
              <div className="course-detail__quiz-answer-options">
                {(qAns.orderedAnswers || []).map((itemLabel, oIdx) => (
                  <div key={oIdx} className="course-detail__quiz-option-row">
                    <strong>{oIdx + 1}.</strong>
                    <span className="course-detail__flex-grow">{itemLabel}</span>
                    <button
                      type="button"
                      className="course-detail__back-btn"
                      disabled={oIdx === 0}
                      onClick={() => {
                        const copy = [...(qAns.orderedAnswers || [])];
                        [copy[oIdx - 1], copy[oIdx]] = [copy[oIdx], copy[oIdx - 1]];
                        recordAnswerChange(qKey, currentIdx, { orderedAnswers: copy });
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="course-detail__back-btn"
                      disabled={oIdx === (qAns.orderedAnswers || []).length - 1}
                      onClick={() => {
                        const copy = [...(qAns.orderedAnswers || [])];
                        [copy[oIdx], copy[oIdx + 1]] = [copy[oIdx + 1], copy[oIdx]];
                        recordAnswerChange(qKey, currentIdx, { orderedAnswers: copy });
                      }}
                    >
                      ↓
                    </button>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'fill_blank' && (
              <div className="course-detail__field-group">
                <p className="course-detail__content-block-text">{q.blankText || q.prompt}</p>
                <input
                  type="text"
                  className="course-detail__field-input"
                  value={qAns.blankAnswer || ''}
                  onChange={(e) =>
                    recordAnswerChange(qKey, currentIdx, { blankAnswer: e.target.value })
                  }
                  placeholder="Впишіть значення для пропуску..."
                />
              </div>
            )}

            {q.type === 'numeric' && (
              <input
                type="number"
                step="any"
                className="course-detail__field-input"
                value={qAns.numericAnswer ?? ''}
                onChange={(e) =>
                  recordAnswerChange(qKey, currentIdx, { numericAnswer: e.target.value })
                }
                placeholder="Введіть число..."
              />
            )}
          </div>

          <div className="course-detail__quiz-nav-actions">
            <button
              type="button"
              className="course-detail__back-btn"
              disabled={currentIdx === 0}
              onClick={handlePrev}
            >
              Назад
            </button>

            {!isLastQuestion ? (
              <button
                type="button"
                className="course-detail__sidebar-btn course-detail__save-btn"
                onClick={handleNext}
              >
                Далі
              </button>
            ) : (
              <button
                type="button"
                className="course-detail__sidebar-btn course-detail__save-btn"
                disabled={isSubmitting}
                onClick={executeFinishQuiz}
              >
                {isSubmitting ? 'Завершення...' : 'Завершити'}
              </button>
            )}
          </div>
        </form>
      ) : null}

      {completedAttempts.length > 0 && (
        <div className="course-detail__submissions-history">
          <h3 className="course-detail__lecture-heading">Мої спроби тестування</h3>
          <div className="course-detail__history-list">
            {completedAttempts.map((att) => (
              <div key={att.id} className="course-detail__history-item">
                <div className="course-detail__history-head">
                  <strong>Спроба #{att.attemptNumber}</strong>
                  <span>Час: {formatDuration(att.durationSeconds)}</span>
                  <span>
                    Оцінка:{' '}
                    {att.grade !== null && att.grade !== undefined
                      ? `${att.grade} / 12 (${att.formattedGrade})`
                      : att.formattedGrade || 'Очікує перевірки'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
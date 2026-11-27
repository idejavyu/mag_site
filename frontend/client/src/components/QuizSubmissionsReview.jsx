import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const REVIEW_FILTERS = [
  { value: 'all', label: 'Усі' },
  { value: 'ungraded', label: 'Неперевірені' },
  { value: 'graded', label: 'Перевірені' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Спочатку новіші' },
  { value: 'oldest', label: 'Спочатку старіші' },
  { value: 'grade_desc', label: 'Оцінка: від вищої' },
  { value: 'grade_asc', label: 'Оцінка: від нижчої' },
  { value: 'duration_asc', label: 'Час: швидші спочатку' },
];

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(remSec)}` : `${pad(mins)}:${pad(remSec)}`;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatLogTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('uk-UA', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function computeNonTextScore(answers = []) {
  let earned = 0;
  let max = 0;

  for (const ans of answers) {
    if (ans?.type === 'text') continue;
    earned += Number(ans?.earnedPoints) || 0;
    max += Number(ans?.maxPoints) || 0;
  }

  const ratio = max > 0 ? Math.max(0, earned) / max : 0;
  const grade12 =
    max <= 0 || earned <= 0 ? 0 : Math.min(12, Math.max(1, Math.round(ratio * 12)));

  return {
    earned,
    max,
    grade12,
  };
}

function AttemptReviewCard({ attempt, onGraded }) {
  const [grade, setGrade] = useState(
    attempt.grade !== null && attempt.grade !== undefined ? String(attempt.grade) : ''
  );
  const [teacherComment, setTeacherComment] = useState(attempt.teacherComment || '');
  const [showLogs, setShowLogs] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setGrade(
      attempt.grade !== null && attempt.grade !== undefined ? String(attempt.grade) : ''
    );
    setTeacherComment(attempt.teacherComment || '');
    setStatusMsg('');
    setErrorMsg('');
  }, [attempt]);

  const nonTextScore = useMemo(
    () => computeNonTextScore(attempt.answers || []),
    [attempt.answers]
  );

  const handleGradeSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    const num = grade === '' ? null : Number(grade);
    if (num !== null && (!Number.isFinite(num) || num < 1 || num > 12)) {
      setErrorMsg('Оцінка має бути від 1 до 12');
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/quizzes/attempts/${attempt.id}/grade`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ grade: num, teacherComment }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося зберегти оцінку');
        return;
      }
      setStatusMsg('Оцінку збережено');
      onGraded?.(attempt.id, data.attempt);
    } catch (err) {
      console.error('Помилка оцінювання:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="course-detail__review-card">
      <div className="course-detail__review-card-head">
        <div>
          <strong className="course-detail__review-student">{attempt.studentName}</strong>
          <span className="course-detail__review-attempt">
            · Спроба #{attempt.attemptNumber}
          </span>
        </div>
        <div className="course-detail__review-meta">
          <span>Час: {formatDuration(attempt.durationSeconds)}</span>
          <span>Здано: {formatDateTime(attempt.submittedAt)}</span>
          <span>
            Бали: {attempt.earnedPoints} / {attempt.totalPoints}
          </span>
          <span
            className={
              attempt.status === 'graded'
                ? 'course-detail__inline-status'
                : 'course-detail__review-badge-pending'
            }
          >
            {attempt.grade !== null && attempt.grade !== undefined
              ? `Оцінка: ${attempt.grade} / 12${
                  attempt.formattedGrade ? ` (${attempt.formattedGrade})` : ''
                }`
              : attempt.formattedGrade || 'Неперевірено'}
          </span>
        </div>
      </div>

      <div className="course-detail__review-answers">
        {(attempt.answers || []).map((ans, idx) => (
          <div key={ans.questionId || idx} className="course-detail__review-answer-box">
            <div className="course-detail__runner-task-title">
              #{idx + 1}. {ans.prompt} ({ans.earnedPoints}/{ans.maxPoints} б. ·{' '}
              {formatDuration(ans.timeSpentSeconds)} · змін: {ans.answerChangesCount})
            </div>

            {ans.type === 'text' && (
              <pre className="course-detail__review-text-pre">
                {ans.textAnswer || 'Порожня текстова відповідь'}
              </pre>
            )}
            {ans.type === 'single' && (
              <p className="course-detail__content-block-text">
                Обрано: {(ans.options || [])[ans.selectedOptionIndex] ?? 'Не обрано'}
              </p>
            )}
            {ans.type === 'multiple' && (
              <p className="course-detail__content-block-text">
                Обрано:{' '}
                {(ans.selectedOptionIndices || [])
                  .map((i) => (ans.options || [])[i])
                  .filter(Boolean)
                  .join(', ') || 'Не обрано'}
              </p>
            )}
            {ans.type === 'true_false' && (
              <p className="course-detail__content-block-text">
                Відповідь:{' '}
                {ans.booleanAnswer === true
                  ? 'Правда'
                  : ans.booleanAnswer === false
                  ? 'Неправда'
                  : 'Не обрано'}
              </p>
            )}
            {ans.type === 'matching' && (
              <ul className="course-detail__tasks-preview-list">
                {Object.entries(ans.matchingAnswers || {}).map(([k, v]) => (
                  <li key={k}>
                    {k} → {v || '—'}
                  </li>
                ))}
              </ul>
            )}
            {ans.type === 'ordering' && (
              <p className="course-detail__content-block-text">
                Порядок: {(ans.orderedAnswers || []).join(' → ') || '—'}
              </p>
            )}
            {ans.type === 'fill_blank' && (
              <p className="course-detail__content-block-text">
                Вписано: {ans.blankAnswer || '—'}
              </p>
            )}
            {ans.type === 'numeric' && (
              <p className="course-detail__content-block-text">
                Число: {ans.numericAnswer ?? '—'}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="course-detail__review-logs-section">
        <div className="course-detail__editor-block-controls">
          <button
            type="button"
            className="course-detail__back-btn"
            onClick={() => setShowLogs((prev) => !prev)}
          >
            {showLogs
              ? 'Сховати логи проходження'
              : `Показати логи дій (${(attempt.logs || []).length})`}
          </button>

          <span className="course-detail__content-block-text">
            Без коротких текстових: {nonTextScore.earned} / {nonTextScore.max} б. ·{' '}
            {nonTextScore.grade12} / 12
          </span>
        </div>

        {showLogs && (
          <div className="course-detail__review-answer-box">
            {(attempt.logs || []).length === 0 ? (
              <span className="course-detail__content-block-text">
                Записів дій немає.
              </span>
            ) : (
              (attempt.logs || []).map((lg, lIdx) => (
                <div key={lIdx} className="course-detail__review-log-row">
                  <span>{lg.details || lg.eventType}</span>
                  <span>{formatLogTime(lg.timestamp)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <form className="course-detail__review-grade-form" onSubmit={handleGradeSubmit}>
        <div className="course-detail__review-grade-row">
          <label className="course-detail__field-group course-detail__review-grade-input">
            <span className="course-detail__field-label">Оцінка (1–12)</span>
            <input
              type="number"
              min={1}
              max={12}
              step="any"
              className="course-detail__field-input"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
            />
          </label>
          <label className="course-detail__field-group course-detail__review-comment-input">
            <span className="course-detail__field-label">Коментар</span>
            <input
              type="text"
              className="course-detail__field-input"
              value={teacherComment}
              onChange={(e) => setTeacherComment(e.target.value)}
            />
          </label>
        </div>
        {statusMsg && <p className="course-detail__inline-status">{statusMsg}</p>}
        {errorMsg && <p className="course-detail__inline-error">{errorMsg}</p>}
        <div className="course-detail__form-actions">
          <button
            type="submit"
            className="course-detail__sidebar-btn course-detail__save-btn"
            disabled={isSaving}
          >
            {isSaving ? 'Збереження...' : 'Зберегти оцінку'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function QuizSubmissionsReview({ quiz }) {
  const [attempts, setAttempts] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadAttempts() {
      if (!quiz?.id) return;
      setIsLoading(true);
      setErrorMsg('');

      try {
        const res = await fetch(`${API_BASE_URL}/api/quizzes/${quiz.id}/attempts`, {
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) setErrorMsg(data.message || 'Не вдалося завантажити спроби');
          return;
        }
        if (!cancelled) {
          setAttempts(Array.isArray(data.attempts) ? data.attempts : []);
        }
      } catch (err) {
        console.error('Помилка завантаження спроб тесту:', err);
        if (!cancelled) setErrorMsg('Не вдалося зʼєднатися із сервером');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadAttempts();
    return () => {
      cancelled = true;
    };
  }, [quiz?.id]);

  const counts = useMemo(() => {
    const graded = attempts.filter((a) => a.status === 'graded').length;
    const ungraded = attempts.length - graded;
    return {
      all: attempts.length,
      ungraded,
      graded,
    };
  }, [attempts]);

  const visibleAttempts = useMemo(() => {
    const filtered = attempts.filter((a) => {
      if (filterStatus === 'graded') return a.status === 'graded';
      if (filterStatus === 'ungraded') return a.status !== 'graded';
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
      }
      if (sortBy === 'grade_desc') {
        return (b.grade ?? -1) - (a.grade ?? -1);
      }
      if (sortBy === 'grade_asc') {
        return (a.grade ?? 999) - (b.grade ?? 999);
      }
      if (sortBy === 'duration_asc') {
        return (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0);
      }
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    });

    return sorted;
  }, [attempts, filterStatus, sortBy]);

  const handleGraded = (attemptId, updated) => {
    setAttempts((prev) =>
      prev.map((a) =>
        a.id === attemptId
          ? {
              ...a,
              status: 'graded',
              grade: updated?.grade ?? a.grade,
              formattedGrade: updated?.formattedGrade ?? a.formattedGrade,
              teacherComment: updated?.teacherComment ?? a.teacherComment,
            }
          : a
      )
    );
  };

  return (
    <div className="course-detail__review-panel">
      <div className="course-detail__review-toolbar">
        <h2 className="course-detail__lecture-heading">
          Результати тестування ({visibleAttempts.length})
        </h2>

        <div className="course-detail__review-filters">
          {REVIEW_FILTERS.map((flt) => {
            const isActive = filterStatus === flt.value;
            return (
              <button
                key={flt.value}
                type="button"
                className={`course-detail__review-filter-btn ${
                  isActive ? 'course-detail__review-filter-btn--active' : ''
                }`}
                onClick={() => setFilterStatus(flt.value)}
              >
                {flt.label} ({counts[flt.value] ?? 0})
              </button>
            );
          })}

          <select
            className="course-detail__field-input course-detail__select-inline"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Сортування спроб"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="course-detail__content-block">
          <p className="course-detail__content-block-text">Завантаження результатів...</p>
        </div>
      ) : errorMsg ? (
        <p className="course-detail__inline-error">{errorMsg}</p>
      ) : visibleAttempts.length === 0 ? (
        <div className="course-detail__content-block">
          <p className="course-detail__content-block-text">
            За обраними параметрами спроб тестування немає.
          </p>
        </div>
      ) : (
        <div className="course-detail__review-list">
          {visibleAttempts.map((att) => (
            <AttemptReviewCard key={att.id} attempt={att} onGraded={handleGraded} />
          ))}
        </div>
      )}
    </div>
  );
}
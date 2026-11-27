import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

const REVIEW_FILTERS = [
  { value: 'all', label: 'Усі' },
  { value: 'ungraded', label: 'Неперевірені' },
  { value: 'graded', label: 'Перевірені' },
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

function SubmissionGradingCard({ submission, onSaved }) {
  const [grade, setGrade] = useState(
    submission.grade !== null && submission.grade !== undefined ? String(submission.grade) : ''
  );
  const [teacherComment, setTeacherComment] = useState(submission.teacherComment || '');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setGrade(
      submission.grade !== null && submission.grade !== undefined ? String(submission.grade) : ''
    );
    setTeacherComment(submission.teacherComment || '');
    setStatusMsg('');
    setErrorMsg('');
  }, [submission]);

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    const parsedGrade = grade === '' ? null : Number(grade);
    if (
      parsedGrade !== null &&
      (!Number.isFinite(parsedGrade) || parsedGrade < 1 || parsedGrade > 12)
    ) {
      setErrorMsg('Оцінка має бути від 1 до 12');
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/exercises/submissions/${submission.id}/grade`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            grade: parsedGrade,
            teacherComment,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Не вдалося зберегти оцінку');
        return;
      }

      setStatusMsg('Оцінку збережено');
      onSaved?.(submission.id, data.submission);
    } catch (err) {
      console.error('Помилка збереження оцінки:', err);
      setErrorMsg('Не вдалося зʼєднатися із сервером');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="course-detail__review-card">
      <div className="course-detail__review-card-head">
        <div>
          <strong className="course-detail__review-student">{submission.studentName}</strong>
          <span className="course-detail__review-attempt">
            · Спроба #{submission.attemptNumber}
          </span>
        </div>

        <div className="course-detail__review-meta">
          <span>Час: {formatDuration(submission.durationSeconds)}</span>
          <span>Здано: {formatDateTime(submission.submittedAt)}</span>
          <span
            className={
              submission.status === 'graded'
                ? 'course-detail__inline-status'
                : 'course-detail__review-badge-pending'
            }
          >
            {submission.status === 'graded'
              ? `Оцінено: ${submission.grade ?? '—'} / 12`
              : 'Неперевірено'}
          </span>
        </div>
      </div>

      <div className="course-detail__review-answers">
        {(submission.answers || []).map((ans, idx) => {
          const isUrl = ans.answerType === 'url';
          const cleanUrl = (ans.urlAnswer || '').trim();
          const hrefUrl =
            cleanUrl && /^https?:\/\//i.test(cleanUrl)
              ? cleanUrl
              : cleanUrl
              ? `https://${cleanUrl}`
              : '';

          return (
            <div key={ans.taskId || idx} className="course-detail__review-answer-box">
              <div className="course-detail__runner-task-title">
                #{idx + 1}. {ans.prompt}
              </div>

              {isUrl ? (
                <div className="course-detail__review-url-row">
                  <span className="course-detail__field-label">Покликання:</span>
                  {hrefUrl ? (
                    <a
                      href={hrefUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="course-detail__external-link"
                    >
                      {cleanUrl}
                    </a>
                  ) : (
                    <span className="course-detail__content-block-text">
                      Покликання не вказано
                    </span>
                  )}
                </div>
              ) : (
                <div className="course-detail__review-text-wrap">
                  <span className="course-detail__field-label">Текстова відповідь:</span>
                  {ans.textAnswer ? (
                    <pre className="course-detail__review-text-pre">{ans.textAnswer}</pre>
                  ) : (
                    <p className="course-detail__content-block-text">Відповідь порожня</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form className="course-detail__review-grade-form" onSubmit={handleSaveGrade}>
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
              placeholder="1–12"
            />
          </label>

          <label className="course-detail__field-group course-detail__review-comment-input">
            <span className="course-detail__field-label">Коментар викладача</span>
            <input
              type="text"
              className="course-detail__field-input"
              value={teacherComment}
              onChange={(e) => setTeacherComment(e.target.value)}
              placeholder="Короткий коментар до роботи..."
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

export default function PracticeSubmissionsReview({ exercise }) {
  const [submissions, setSubmissions] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadSubmissions() {
      if (!exercise?.id) return;
      setIsLoading(true);
      setErrorMsg('');

      try {
        const res = await fetch(
          `${API_BASE_URL}/api/exercises/${exercise.id}/submissions`,
          { credentials: 'include' }
        );
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (!cancelled) {
            setErrorMsg(data.message || 'Не вдалося завантажити здані роботи');
          }
          return;
        }

        if (!cancelled) {
          setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
        }
      } catch (err) {
        console.error('Помилка завантаження спроб:', err);
        if (!cancelled) {
          setErrorMsg('Не вдалося зʼєднатися із сервером');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadSubmissions();
    return () => {
      cancelled = true;
    };
  }, [exercise?.id]);

  const counts = useMemo(() => {
    const graded = submissions.filter((s) => s.status === 'graded').length;
    const ungraded = submissions.length - graded;
    return {
      all: submissions.length,
      ungraded,
      graded,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    if (filterStatus === 'graded') {
      return submissions.filter((s) => s.status === 'graded');
    }
    if (filterStatus === 'ungraded') {
      return submissions.filter((s) => s.status !== 'graded');
    }
    return submissions;
  }, [submissions, filterStatus]);

  const handleSubmissionUpdated = (subId, updated) => {
    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === subId
          ? {
              ...s,
              status: updated?.status || 'graded',
              grade: updated?.grade ?? s.grade,
              teacherComment: updated?.teacherComment ?? s.teacherComment,
              gradedAt: updated?.gradedAt ?? new Date().toISOString(),
            }
          : s
      )
    );
  };

  return (
    <div className="course-detail__review-panel">
      <div className="course-detail__review-toolbar">
        <h2 className="course-detail__lecture-heading">
          Здані роботи ({filteredSubmissions.length})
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
        </div>
      </div>

      {isLoading ? (
        <div className="course-detail__content-block">
          <p className="course-detail__content-block-text">Завантаження робіт учнів...</p>
        </div>
      ) : errorMsg ? (
        <p className="course-detail__inline-error">{errorMsg}</p>
      ) : filteredSubmissions.length === 0 ? (
        <div className="course-detail__content-block">
          <p className="course-detail__content-block-text">
            {filterStatus === 'graded'
              ? 'Перевірених робіт за цим фільтром поки немає.'
              : filterStatus === 'ungraded'
              ? 'Неперевірених робіт за цим фільтром поки немає.'
              : 'Поки що жоден учень не здав це практичне завдання.'}
          </p>
        </div>
      ) : (
        <div className="course-detail__review-list">
          {filteredSubmissions.map((sub) => (
            <SubmissionGradingCard
              key={sub.id}
              submission={sub}
              onSaved={handleSubmissionUpdated}
            />
          ))}
        </div>
      )}
    </div>
  );
}
export default function CourseSidebarActions({
  canManage,
  assignments,
  icons,
  onAddSection,
  onOpenJournal,
  onOpenAttendance,
  onEditCourse,
  onSelectTask,
}) {
  if (canManage) {
    return (
      <div className="course-detail__actions-stack">
        <button
          type="button"
          className="course-detail__sidebar-btn"
          onClick={onAddSection}
        >
          {icons.plus && (
            <img src={icons.plus} alt="" className="course-detail__sidebar-btn-icon" />
          )}
          <span>Додати тему</span>
        </button>

        <button
          type="button"
          className="course-detail__sidebar-btn"
          onClick={onOpenJournal}
        >
          {icons.journal && (
            <img src={icons.journal} alt="" className="course-detail__sidebar-btn-icon" />
          )}
          <span>Журнал</span>
        </button>

        <button
          type="button"
          className="course-detail__sidebar-btn"
          onClick={onOpenAttendance}
        >
          {icons.attendance && (
            <img src={icons.attendance} alt="" className="course-detail__sidebar-btn-icon" />
          )}
          <span>Відмітити присутність</span>
        </button>

        <button
          type="button"
          className="course-detail__sidebar-btn"
          onClick={onEditCourse}
        >
          {icons.settings && (
            <img src={icons.settings} alt="" className="course-detail__sidebar-btn-icon" />
          )}
          <span>Налаштування курсу</span>
        </button>
      </div>
    );
  }

  const pendingAssignments = (assignments || []).filter(
    (task) => task.status !== 'completed'
  );

  return (
    <div className="course-detail__tasks-card">
      <h3 className="course-detail__tasks-heading">Список завдань</h3>

      {pendingAssignments.length === 0 ? (
        <p className="course-detail__section-desc">Невиконаних завдань немає.</p>
      ) : (
        <div className="course-detail__tasks-list">
          {pendingAssignments.map((task) => (
            <div
              key={task.id}
              className="course-detail__task-row"
              onClick={() => onSelectTask(task)}
            >
              <div>
                <div className="course-detail__task-title">{task.title}</div>
                {task.deadline && (
                  <div className="course-detail__task-deadline">
                    Виконати до {task.deadline}
                  </div>
                )}
              </div>

              {icons.practical && (
                <img
                  src={icons.practical}
                  alt="Не виконано"
                  className="course-detail__task-icon"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
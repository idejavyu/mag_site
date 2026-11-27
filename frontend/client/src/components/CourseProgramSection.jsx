export default function CourseProgramSection({
  sections,
  collapsedSections,
  canManage,
  isViewer,
  lessonsCount,
  tasksCount,
  icons,
  onToggleSection,
  onSelectItem,
  onEditSection,
  onEditItem,
}) {
  const resolveViewerItemIcon = (item, isCompleted) => {
    if (item.kind === 'lecture') {
      return {
        src: icons?.lections || '',
        alt: 'Лекційний матеріал',
        title: 'Лекційний матеріал',
      };
    }

    if (isCompleted) {
      return {
        src: icons?.success || '',
        alt: 'Виконано',
        title: 'Виконано',
      };
    }

    return {
      src: icons?.practical || '',
      alt: 'Не виконано',
      title: 'Не виконано',
    };
  };

  return (
    <div className="course-detail__program-card">
      <h1 className="course-detail__program-title">Програма курсу</h1>
      <p className="course-detail__program-meta">
        {lessonsCount} уроків / {tasksCount} завдань
      </p>

      <div className="course-detail__sections">
        {sections.map((sec, index) => {
          const isCollapsed = Boolean(collapsedSections[sec.id]);
          const secNumber = sec.number ?? index + 1;

          return (
            <div key={sec.id} className="course-detail__section">
              <div className="course-detail__section-header">
                <button
                  type="button"
                  className="course-detail__section-title-btn"
                  onClick={() => onToggleSection(sec.id)}
                >
                  <span className="course-detail__section-hash">#{secNumber}</span>
                  <span>{sec.title}</span>
                </button>

                <div className="course-detail__section-controls">
                  {canManage && (
                    <button
                      type="button"
                      className="course-detail__icon-btn"
                      title="Редагувати тему"
                      onClick={() => onEditSection?.(sec)}
                    >
                      {icons?.edit && <img src={icons.edit} alt="Редагувати тему" />}
                    </button>
                  )}

                  <button
                    type="button"
                    className="course-detail__chevron-btn"
                    aria-expanded={!isCollapsed}
                    title={isCollapsed ? 'Розгорнути тему' : 'Згорнути тему'}
                    onClick={() => onToggleSection(sec.id)}
                  >
                    {icons?.arrow ? (
                      <img
                        src={icons.arrow}
                        alt=""
                        className={`course-detail__chevron-img ${
                          isCollapsed ? 'course-detail__chevron-img--collapsed' : ''
                        }`}
                      />
                    ) : isCollapsed ? (
                      '›'
                    ) : (
                      '⌄'
                    )}
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="course-detail__section-body">
                  {sec.description && (
                    <p className="course-detail__section-desc">{sec.description}</p>
                  )}

                  <div className="course-detail__items-list">
                    {(sec.items || []).map((it) => {
                      const isCompleted = it.status === 'completed';
                      const viewerIcon = resolveViewerItemIcon(it, isCompleted);

                      return (
                        <div
                          key={it.id}
                          className="course-detail__row-item"
                          onClick={() => onSelectItem(it)}
                        >
                          <div className="course-detail__row-main">
                            <span className="course-detail__row-title">{it.title}</span>
                            {it.deadline && (
                              <span className="course-detail__row-deadline">
                                Виконати до {it.deadline}
                              </span>
                            )}
                          </div>

                          {canManage ? (
                            <button
                              type="button"
                              className="course-detail__icon-btn"
                              title="Редагувати елемент"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditItem?.(it, sec);
                              }}
                            >
                              {icons?.edit && <img src={icons.edit} alt="Редагувати" />}
                            </button>
                          ) : isViewer && viewerIcon.src ? (
                            <img
                              src={viewerIcon.src}
                              alt={viewerIcon.alt}
                              title={viewerIcon.title}
                              className="course-detail__row-icon"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
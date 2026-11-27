import './CourseCard.css';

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

export default function CourseCard({
  item,
  displayTitle,
  canManage,
  showCompletedCount,
  onOpen,
  onEdit,
}) {
  const bannerClass = `course-card__banner course-card__banner--${item.bannerTheme || 'blue'}`;
  const titleText = displayTitle || item.title;
  const shouldShowCompleted =
    typeof showCompletedCount === 'boolean' ? showCompletedCount : !canManage;

  const courseIconSrc = item.iconSrc || getAssetUrl(item.icon, 'another.png');
  const updatedIconSrc = getAssetUrl('updated.png', '');
  const lectionsIconSrc = getAssetUrl('lections.png', '');
  const practicalIconSrc = getAssetUrl('practical.png', '');
  const successIconSrc = getAssetUrl('success.png', '');
  const editIconSrc = getAssetUrl('edit.png', '');

  const completedPracticeCount = item.completedPracticeCount ?? 0;

  return (
    <article className="course-card">
      <div>
        <div className={bannerClass}>
          <div className="course-card__icon-box" aria-hidden="true">
            {courseIconSrc && (
              <img
                src={courseIconSrc}
                alt={titleText}
                className="course-card__icon-img"
              />
            )}
          </div>
        </div>

        <div className="course-card__body">
          <div className="course-card__meta-top">
            <span>{item.typeLabel}</span>
            <span className="course-card__updated">
              {updatedIconSrc && (
                <img
                  src={updatedIconSrc}
                  alt=""
                  className="course-card__meta-icon"
                />
              )}
              <span>{item.updatedAt}</span>
            </span>
          </div>

          <h2 className="course-card__title" onClick={() => onOpen?.(item)}>
            {titleText}
          </h2>

          <p className="course-card__description">{item.description}</p>
        </div>
      </div>

      <div className="course-card__footer">
        <div className="course-card__stats">
          <span className="course-card__stat" title="Кількість теорії / лекцій">
            {lectionsIconSrc && (
              <img
                src={lectionsIconSrc}
                alt="Лекції"
                className="course-card__stat-icon"
              />
            )}
            <span>{item.theoryCount ?? 0}</span>
          </span>

          <span className="course-card__stat" title="Кількість практичних та тестових завдань">
            {practicalIconSrc && (
              <img
                src={practicalIconSrc}
                alt="Практичні та тестові завдання"
                className="course-card__stat-icon"
              />
            )}
            <span>{item.practiceCount ?? 0}</span>
          </span>

          {shouldShowCompleted && (
            <span
              className="course-card__stat"
              title="Здані практичні та тестові завдання"
            >
              {successIconSrc && (
                <img
                  src={successIconSrc}
                  alt="Здані завдання"
                  className="course-card__stat-icon"
                />
              )}
              <span>{completedPracticeCount}</span>
            </span>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            className="course-card__edit-btn"
            title="Редагувати діяльність"
            onClick={() => onEdit?.(item)}
          >
            {editIconSrc && (
              <img
                src={editIconSrc}
                alt="Редагувати"
                className="course-card__edit-icon"
              />
            )}
          </button>
        )}
      </div>
    </article>
  );
}
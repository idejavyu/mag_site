import './MainLayout.css';
import logoImg from '../assets/logo.png';
import coursesIcon from '../assets/courses.png';
import scheduleIcon from '../assets/schedule.png';
import journalIcon from '../assets/journal.png';
import statsIcon from '../assets/stats.png';
import adminIcon from '../assets/admin.png';
import profileIcon from '../assets/profile.png';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';



const MAIN_ITEMS = [
  { id: 'courses', label: 'Курси', path: '/courses', icon: coursesIcon },
  { id: 'schedule', label: 'Розклад', path: '/schedule', icon: scheduleIcon },
  { id: 'journal', label: 'Журнал', path: '/journal', icon: journalIcon },
  { id: 'statistics', label: 'Статистика', path: '/statistics', icon: statsIcon },
];

const ROUTE_BY_ITEM = {
  courses: '/courses',
  schedule: '/schedule',
  journal: '/journal',
  statistics: '/statistics',
  admin: '/admin',
  profile: '/profile',
  login: '/login',
};

const getItemByPathname = (pathname) => {
  if (pathname.startsWith('/courses')) return 'courses';
  if (pathname.startsWith('/schedule')) return 'schedule';
  if (pathname.startsWith('/journal')) return 'journal';
  if (pathname.startsWith('/statistics')) return 'statistics';
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/profile')) return 'profile';
  if (pathname.startsWith('/login')) return 'login';
  return null;
};

export default function MainLayout({
  children,
  activeItem = null,
  onSelectItem,
  onGoHome,
  isAdmin = false,
  isAuthenticated = false,
}) {

  const navigate = useNavigate();
  const { pathname } = useLocation();

  const currentActiveItem = getItemByPathname(pathname) ?? activeItem;

  const isAccountActive =
    (isAuthenticated && currentActiveItem === 'profile') ||
    (!isAuthenticated && currentActiveItem === 'login');


  const handleItemClick = (itemId) => {
    if (!isAuthenticated) return;
    onSelectItem?.(itemId);

    const targetPath = ROUTE_BY_ITEM[itemId];
    if (targetPath) {
      navigate(targetPath);
    }
  };

  const handleAccountClick = () => {
    if (!isAuthenticated) {
      navigate('/login');
    }

    onSelectItem?.('profile');
    navigate('/profile');
  };

  const handleLogoClick = () => {
    onGoHome?.();
    if (!isAuthenticated) {
      navigate('/login');
    }
  };

  const formatFullName = (user) => {
    if (!user) return '';
    const fullName = [user.firstName, user.middleName, user.lastName]
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(' ');

    return fullName || user.login || '';
  };

  const ROLE_LABELS = {
    admin: 'Адміністратор',
    teacher: 'Учитель',
    student: 'Учень',
    parent: 'Батько',
  };

  const formatRole = (role) => {
    if (!role) return '';
    return ROLE_LABELS[role] || role;
  };

  const { user } = useAuth();
  const fullName = formatFullName(user);
  const roleLabel = formatRole(user?.role);

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar__top">
          <Link
            to={isAuthenticated ? '/courses' : '/login'}
            className="sidebar__brand"
            onClick={handleLogoClick}
          >
            <img src={logoImg} alt="LMS COLLAPSE" className="sidebar__logo" />
            <div className="sidebar__brand-text">
              <strong className="sidebar__title">LMS COLLAPSE</strong>
              <span className="sidebar__subtitle">Study now.</span>
            </div>
          </Link>

          <nav className="sidebar__nav" aria-label="Основна навігація">
            {MAIN_ITEMS.map((item) => {
              const isSelected = isAuthenticated && currentActiveItem === item.id;

              return (
                <button
                  key={item.id}
                  disabled={!isAuthenticated}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  className={`nav-btn ${isSelected ? 'nav-btn--active' : ''}`}
                  onClick={() => handleItemClick(item.id)}
                >
                  <img src={item.icon} alt="" aria-hidden="true" className="nav-btn__icon" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar__bottom">
          <div className="sidebar__account">
            {isAdmin && isAuthenticated && (
              <button
                type="button"
                aria-current={currentActiveItem === 'admin' ? 'page' : undefined}
                className={`nav-btn nav-btn--admin ${currentActiveItem === 'admin' ? 'nav-btn--active' : ''
                  }`}
                onClick={() => handleItemClick('admin')}
              >
                <img src={adminIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
                <span>Адміністратор</span>
              </button>
            )}

            <button
              type="button"
              aria-current={
                isAccountActive ? 'page' : undefined
              }
              className={`nav-btn ${isAccountActive ? 'nav-btn--active' : ''
                }`}
              onClick={handleAccountClick}
            >
              <img src={profileIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
              <span>{isAuthenticated ? 'Профіль' : 'Увійти'}</span>
            </button>
          </div>

          {isAuthenticated && (fullName || roleLabel) && (
            <div className="sidebar__user-meta">
              {fullName && (
                <div className="sidebar__user-name" title={fullName}>
                  {fullName}
                </div>
              )}
              {roleLabel && (
                <div className="sidebar__user-role" title={roleLabel}>
                  {roleLabel}
                </div>
              )}
            </div>
          )}

          <div className="sidebar__footer">
            <div>Зворотній зв&apos;язок · Якась інформація</div>
            <div className="sidebar__copyright">© LMS COLLAPSE 2026</div>
          </div>
        </div>
      </aside>

      <main className="layout__content">{children}</main>
    </div>
  );
}
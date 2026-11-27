import { useEffect, useState } from 'react';
import './MainLayout.css';
import logoImg from '../assets/logo.png';
import arrowIcon from '../assets/arrow.png';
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

const ROLE_LABELS = {
  admin: 'Адміністратор',
  teacher: 'Учитель',
  student: 'Учень',
  parent: 'Батько',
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
  const { user } = useAuth();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const currentActiveItem = getItemByPathname(pathname) ?? activeItem;

  const isAccountActive =
    (isAuthenticated && currentActiveItem === 'profile') ||
    (!isAuthenticated && currentActiveItem === 'login');

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  const handleItemClick = (itemId) => {
    if (!isAuthenticated) return;
    onSelectItem?.(itemId);
    setIsMobileOpen(false);

    const targetPath = ROUTE_BY_ITEM[itemId];
    if (targetPath) {
      navigate(targetPath);
    }
  };

  const handleAccountClick = () => {
    setIsMobileOpen(false);
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    onSelectItem?.('profile');
    navigate('/profile');
  };

  const handleLogoClick = () => {
    setIsMobileOpen(false);
    onGoHome?.();
    if (!isAuthenticated) {
      navigate('/login');
    }
  };

  const formatFullName = (u) => {
    if (!u) return '';
    const fullName = [u.firstName, u.middleName, u.lastName]
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(' ');

    return fullName || u.login || '';
  };

  const formatRole = (role) => {
    if (!role) return '';
    return ROLE_LABELS[role] || role;
  };

  const fullName = formatFullName(user);
  const roleLabel = formatRole(user?.role);

  return (
    <div className="layout">
      <div className="mobile-topbar">
        <button
          type="button"
          className="mobile-topbar__menu-btn"
          aria-label="Відкрити меню"
          aria-expanded={isMobileOpen}
          onClick={() => setIsMobileOpen((prev) => !prev)}
        >
          ☰
        </button>
        <Link
          to={isAuthenticated ? '/courses' : '/login'}
          className="mobile-topbar__brand"
          onClick={handleLogoClick}
        >
          <img src={logoImg} alt="LMS COLLAPSE" className="mobile-topbar__logo" />
          <span className="mobile-topbar__title">LMS COLLAPSE</span>
        </Link>
      </div>

      {isMobileOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${isCollapsed ? 'sidebar--collapsed' : ''} ${
          isMobileOpen ? 'sidebar--open' : ''
        }`}
      >
        <div className="sidebar__top">
          <div className="sidebar__brand-row">
            <Link
              to={isAuthenticated ? '/courses' : '/login'}
              className="sidebar__brand"
              onClick={handleLogoClick}
            >
              <img src={logoImg} alt="LMS COLLAPSE" className="sidebar__logo" />
              <div className="sidebar__brand-text">
                <strong className="sidebar__title">LMS COLLAPSE</strong>
                <div className="sidebar__subline">
                  <span className="sidebar__subtitle">Study now.</span>
                  <button
                    type="button"
                    className="sidebar__collapse-btn"
                    title={isCollapsed ? 'Розгорнути панель' : 'Згорнути панель'}
                    aria-label={isCollapsed ? 'Розгорнути панель' : 'Згорнути панель'}
                    aria-pressed={isCollapsed}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsCollapsed((prev) => !prev);
                    }}
                  >
                    <img
                      src={arrowIcon}
                      alt=""
                      aria-hidden="true"
                      className="sidebar__collapse-icon"
                    />
                  </button>
                </div>
              </div>
            </Link>
          </div>

          <nav className="sidebar__nav" aria-label="Основна навігація">
            {MAIN_ITEMS.map((item) => {
              const isSelected = isAuthenticated && currentActiveItem === item.id;

              return (
                <button
                  key={item.id}
                  disabled={!isAuthenticated}
                  type="button"
                  title={isCollapsed ? item.label : undefined}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`nav-btn ${isSelected ? 'nav-btn--active' : ''}`}
                  onClick={() => handleItemClick(item.id)}
                >
                  <img src={item.icon} alt="" aria-hidden="true" className="nav-btn__icon" />
                  <span className="nav-btn__label">{item.label}</span>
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
                title={isCollapsed ? 'Адміністратор' : undefined}
                aria-current={currentActiveItem === 'admin' ? 'page' : undefined}
                className={`nav-btn nav-btn--admin ${
                  currentActiveItem === 'admin' ? 'nav-btn--active' : ''
                }`}
                onClick={() => handleItemClick('admin')}
              >
                <img src={adminIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
                <span className="nav-btn__label">Адміністратор</span>
              </button>
            )}

            <button
              type="button"
              title={
                isCollapsed ? (isAuthenticated ? 'Профіль' : 'Увійти') : undefined
              }
              aria-current={isAccountActive ? 'page' : undefined}
              className={`nav-btn ${isAccountActive ? 'nav-btn--active' : ''}`}
              onClick={handleAccountClick}
            >
              <img src={profileIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
              <span className="nav-btn__label">
                {isAuthenticated ? 'Профіль' : 'Увійти'}
              </span>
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
import './MainLayout.css';
import logoImg from '../assets/logo.png';
import coursesIcon from '../assets/courses.png';
import scheduleIcon from '../assets/schedule.png';
import journalIcon from '../assets/journal.png';
import statsIcon from '../assets/stats.png';
import adminIcon from '../assets/admin.png';
import profileIcon from '../assets/profile.png';
import { Link } from 'react-router-dom';

const MAIN_ITEMS = [
  { id: 'courses', label: 'Курси', icon: coursesIcon },
  { id: 'schedule', label: 'Розклад', icon: scheduleIcon },
  { id: 'journal', label: 'Журнал', icon: journalIcon },
  { id: 'statistics', label: 'Статистика', icon: statsIcon },
];

export default function MainLayout({
  children,
  activeItem = 'null',
  onSelectItem,
  onGoHome,
  onLoginClick,
  isAdmin = false,
  isAuthenticated = false,
}) {
    const handleItemClick = (itemId) => {
    if (!isAuthenticated) return;
    onSelectItem?.(itemId);
  };

  const handleAccountClick = () => {
    if (!isAuthenticated) {
      onLoginClick?.();
      return;
    }
    onSelectItem?.('profile');
  };
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar__top">
          <Link 
          to="/" 
          className="sidebar__brand" 
          onClick={() => onGoHome?.()}
          >
            <img src={logoImg} alt="LMS COLLAPSE" className="sidebar__logo" />
            <div className="sidebar__brand-text">
              <strong className="sidebar__title">LMS COLLAPSE</strong>
              <span className="sidebar__subtitle">Study now.</span>
            </div>
          </Link>

          <nav className="sidebar__nav" aria-label="Основна навігація">
            {MAIN_ITEMS.map((item) => (
              <button
                key={item.id}
                disabled={!isAuthenticated}
                type="button"
                className={`nav-btn ${activeItem === item.id ? 'nav-btn--active' : ''}`}
                onClick={() => handleItemClick(item.id)}
              >
                <img src={item.icon} alt="" aria-hidden="true" className="nav-btn__icon" />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar__bottom">
          <div className="sidebar__account">
            {isAdmin && isAuthenticated && (
              <button
                type="button"
                className={`nav-btn nav-btn--admin ${
                  activeItem === 'admin' ? 'nav-btn--active' : ''
                }`}
                onClick={() => handleItemClick('admin')}
              >
                <img src={adminIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
                <span>Адміністратор</span>
              </button>
            )}

            <button
              type="button"
              className={`nav-btn ${activeItem === 'profile' ? 'nav-btn--active' : ''}`}
              onClick={handleAccountClick}
            >
              <img src={profileIcon} alt="" aria-hidden="true" className="nav-btn__icon" />
              <span>{isAuthenticated ? 'Профіль' : 'Увійти'}</span>
            </button>
          </div>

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
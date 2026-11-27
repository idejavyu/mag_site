import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './Profile.css';

const ROLE_LABELS = {
  student: 'Учень',
  parent: 'Батько',
  teacher: 'Учитель',
  admin: 'Адміністратор',
};

function formatFullName(user) {
  if (!user) return '—';
  const fullName = [user.lastName, user.firstName, user.middleName]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(' ');
  return fullName || '—';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('uk-UA');
}

export default function ProfilePage() {
  const { user, isAdmin, isAuthenticated, logout, isLoadingAuth } = useAuth();
  const [activeItem, setActiveItem] = useState('/profile');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  console.log('profile page');

  const handleGoHome = () => {
    setActiveItem('/profile');
  };

  const handleLogoutClick = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isLoadingAuth) {
    return <div>Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const profileData = user || {};

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="profile-page">
        <div className="profile-page__header">
          <h1 className="profile-page__title">LMS Platform</h1>
          <p className="profile-page__subtitle">Профіль користувача</p>
        </div>

        <div className="profile-page__card">
          <div className="profile-page__row">
            <label className="profile-page__label">ПІБ</label>
            <label className="profile-page__value">{formatFullName(profileData)}</label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Роль</label>
            <label className="profile-page__value">
              {ROLE_LABELS[profileData.role] || profileData.role || '—'}
            </label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Логін</label>
            <label className="profile-page__value">{profileData.login || '—'}</label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Email</label>
            <label className="profile-page__value">{profileData.email || '—'}</label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Телефон</label>
            <label className="profile-page__value">{profileData.phone || 'Не вказано'}</label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Статус акаунта</label>
            <label className="profile-page__value">
              {profileData.isActive === false ? 'Неактивний' : 'Активний'}
            </label>
          </div>

          <div className="profile-page__row">
            <label className="profile-page__label">Останній вхід</label>
            <label className="profile-page__value">{formatDate(profileData.lastLoginAt)}</label>
          </div>

          <div className="profile-page__actions">
            <button
              type="button"
              className="profile-page__btn"
              onClick={handleLogoutClick}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? 'Вихід...' : 'Вийти'}
            </button>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
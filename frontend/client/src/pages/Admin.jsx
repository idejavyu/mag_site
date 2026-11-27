import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './Admin.css';

export default function AdminPage() {
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const [activeItem, setActiveItem] = useState('/admin');
  const navigate = useNavigate();
  console.log('admin page');

  const handleGoHome = () => {
    setActiveItem('/admin');
  };

  if (isLoadingAuth) {
    return <div>Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section className="admin-page">
        <div className="admin-page__header">
          <h1 className="admin-page__title">LMS Platform</h1>
          <p className="admin-page__subtitle">admin</p>
        </div>

        <div className="admin-page__actions">
          <button
            type="button"
            className="admin-page__btn admin-page__btn--primary"
            onClick={() => navigate('/admin/create_user')}
          >
            Створити користувача
          </button>

          <button
            type="button"
            className="admin-page__btn"
            onClick={() => navigate('/admin/edit_user')}
          >
            Налаштувати користувача
          </button>

          <button
            type="button"
            className="admin-page__btn"
            onClick={() => navigate('/admin/classes')}
          >
            Класи та підгрупи
          </button>
        </div>
      </section>
    </MainLayout>
  );
}
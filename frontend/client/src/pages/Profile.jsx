import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
    const { user, isAdmin, isAuthenticated, logout, isLoadingAuth } = useAuth();
    const [activeItem, setActiveItem] = useState('/profile');
    console.log('profile page');

    const handleGoHome = () => {
        setActiveItem('/profile');
    };

    const handleLogoutClick = async () => {
    await logout();
    };

    if (isLoadingAuth) {
    return <div>Loading...</div>;
  }

    if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section>
        <h1>LMS Platform</h1>
        <p>Profile</p>
        <button type="button" onClick={handleLogoutClick}>
          Вийти
        </button>
      </section>
    </MainLayout>
  );
}
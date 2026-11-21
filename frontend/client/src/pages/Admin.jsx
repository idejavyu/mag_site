import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';

export default function AdminPage() {
  const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const [activeItem, setActiveItem] = useState('/admin');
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
      <section>
        <h1>LMS Platform</h1>
        <p>admin</p>
      </section>
    </MainLayout>
  );
}
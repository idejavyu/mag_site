import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';

export default function StatisticsPage() {
    const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
    const [activeItem, setActiveItem] = useState('/statistics');
    console.log('statistics page');

    const handleGoHome = () => {
        setActiveItem('/statistics');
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
        <p>Statistics</p>
      </section>
    </MainLayout>
  );
}
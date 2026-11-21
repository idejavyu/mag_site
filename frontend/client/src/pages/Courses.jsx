import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';

export default function CoursesPage() {
    const { user, isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
    const [activeItem, setActiveItem] = useState('/courses');
    console.log('courses page');

    const handleGoHome = () => {
        setActiveItem('/courses');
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
        <p>Courses</p>
      </section>
    </MainLayout>
  );
}
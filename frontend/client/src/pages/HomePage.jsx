import { useState } from 'react';
import MainLayout from '../layouts/MainLayout';

export default function HomePage() {
    const [activeItem, setActiveItem] = useState('null');
    const isAdmin = true;
    const isAuthenticated = false;

    const handleGoHome = () => {
        setActiveItem('null');
    };

    const handleLoginClick = () => {
    console.log('Клік по кнопці Увійти');
  };

  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      onLoginClick={handleLoginClick}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section>
        <h1>LMS Platform</h1>
        <p>Авторизація наразі не налаштована — це головна сторінка.</p>
      </section>
    </MainLayout>
  );
}
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { isAuthenticated, isAdmin, isLoadingAuth, setUser } = useAuth();
  const navigate = useNavigate();
  console.log('login page');

  const [activeItem, setActiveItem] = useState('/login');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  const handleLogin = async () => {
    setErrorMessage('');
    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ login, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.message || 'Помилка при вході');
        return;
      }

      setUser(data.user);
      navigate('/courses', { replace: true });
    } catch (error) {
      console.error('Помилка запиту:', error);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    await handleLogin();
  };

  if (isLoadingAuth) {
    return <div>Loading...</div>;
  }
  if (isAuthenticated) {
    return <Navigate to="/courses" replace />;
  }
  return (
    <MainLayout
      activeItem={activeItem}
      onSelectItem={setActiveItem}
      onGoHome={handleGoHome}
      onLoginClick={handleLogin}
      isAdmin={isAdmin}
      isAuthenticated={isAuthenticated}
    >
      <section>
        <h1>Вхід</h1>
        <form onSubmit={handleFormSubmit}>
        <div>
          <label htmlFor="login">Логін</label>
          <input
            id="login"
            type="text"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="Введіть логін"
          />
        </div>

        <div>
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Введіть пароль"
          />
        </div>
        <div>
          {errorMessage && <label>{errorMessage}</label>}
        </div>
        <button type="button" onClick={handleLogin}>
          Увійти
        </button>
        </form>

      </section>
    </MainLayout>
  );
}
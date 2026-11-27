import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './Login.css';

export default function LoginPage() {
  const { isAuthenticated, isAdmin, isLoadingAuth, setUser } = useAuth();
  const navigate = useNavigate();
  console.log('login page');

  const [activeItem, setActiveItem] = useState('/login');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const API_BASE_URL = import.meta.env.VITE_API_URL;

  const handleGoHome = () => {
    setActiveItem('/courses');
    navigate('/courses');
  };

  const handleLogin = async () => {
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ login, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(data.message || 'Помилка при вході');
        return;
      }

      setUser(data.user);
      navigate('/courses', { replace: true });
    } catch (error) {
      console.error('Помилка запиту:', error);
      setErrorMessage("Помилка з'єднання з сервером");
    } finally {
      setIsSubmitting(false);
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
      <section className="login-page">
        <h1 className="login-page__title">Вхід</h1>
        <form className="login-page__form" onSubmit={handleFormSubmit} noValidate>
          <div className="login-page__field">
            <label htmlFor="login">Логін</label>
            <input
              id="login"
              type="text"
              className="login-page__control"
              value={login}
              onChange={(e) => {
                setLogin(e.target.value);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder="Введіть логін"
              disabled={isSubmitting}
            />
          </div>

          <div className="login-page__field">
            <label htmlFor="password">Пароль</label>
            <input
              id="password"
              type="password"
              className="login-page__control"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder="Введіть пароль"
              disabled={isSubmitting}
            />
          </div>

          {errorMessage && (
            <div role="alert" className="login-page__message login-page__message--error">
              <label>{errorMessage}</label>
            </div>
          )}

          <button type="submit" className="login-page__btn" disabled={isSubmitting}>
            {isSubmitting ? 'Вхід...' : 'Увійти'}
          </button>
        </form>
      </section>
    </MainLayout>
  );
}
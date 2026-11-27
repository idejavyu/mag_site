import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './CreateUser.css';

const API_BASE_URL = import.meta.env.VITE_API_URL;

const INITIAL_FORM = {
  firstName: '',
  middleName: '',
  lastName: '',
  login: '',
  email: '',
  password: '',
  role: 'student',
};

const ROLE_OPTIONS = [
  { value: 'student', label: 'Учень' },
  { value: 'parent', label: 'Батько' },
  { value: 'teacher', label: 'Учитель' },
  { value: 'admin', label: 'Адміністратор' },
];

function validateUserForm(form) {
  const firstName = form.firstName.trim();
  const lastName = form.lastName.trim();
  const middleName = form.middleName.trim();
  const login = form.login.trim();
  const email = form.email.trim();
  const password = form.password;

  if (!firstName) return "Введіть ім'я користувача";
  if (!lastName) return 'Введіть прізвище користувача';
  if (!middleName) return 'Введіть по батькові користувача';
  if (!login) return 'Введіть логін';
  if (/\s/.test(login)) return 'Логін не повинен містити пробілів';
  if (!email) return 'Введіть email';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Введіть коректний email';
  }
  if (!password) return 'Введіть пароль';
  if (password.length < 6) {
    return 'Пароль має містити щонайменше 6 символів';
  }
  if (!ROLE_OPTIONS.some((option) => option.value === form.role)) {
    return 'Оберіть коректну роль';
  }

  return null;
}

export default function CreateUserPage() {
  const { isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  const [activeItem, setActiveItem] = useState('/admin');
  const [form, setForm] = useState(INITIAL_FORM);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  console.log('create user page');

  const handleGoHome = () => {
    setActiveItem('/admin');
  };

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errorMessage) setErrorMessage('');
    if (successMessage) setSuccessMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const validationError = validateUserForm(form);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          lastName: form.lastName.trim(),
          firstName: form.firstName.trim(),
          middleName: form.middleName.trim(),
          login: form.login.trim().toLowerCase(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(data.message || 'Помилка при створенні користувача');
        return;
      }

      setForm(INITIAL_FORM);
      setSuccessMessage('Користувача успішно створено, усі дані коректні');
    } catch (error) {
      console.error('Помилка запиту створення користувача:', error);
      setErrorMessage("Помилка з'єднання з сервером");
    } finally {
      setIsSubmitting(false);
    }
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
      <section className="create-user-page">
        <button
          type="button"
          className="create-user-page__btn create-user-page__back-btn"
          onClick={() => navigate('/admin')}
        >
          ← Назад в адмінку
        </button>

        <h1 className="create-user-page__title">Створення користувача</h1>

        <form className="create-user-page__form" onSubmit={handleSubmit} noValidate>
          <div className="create-user-page__field">
            <label htmlFor="lastName">Прізвище</label>
            <input
              id="lastName"
              type="text"
              className="create-user-page__control"
              value={form.lastName}
              onChange={handleChange('lastName')}
              placeholder="Введіть прізвище"
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="firstName">Ім&apos;я</label>
            <input
              id="firstName"
              type="text"
              className="create-user-page__control"
              value={form.firstName}
              onChange={handleChange('firstName')}
              placeholder="Введіть ім'я"
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="middleName">По батькові</label>
            <input
              id="middleName"
              type="text"
              className="create-user-page__control"
              value={form.middleName}
              onChange={handleChange('middleName')}
              placeholder="Введіть по батькові"
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="login">Логін</label>
            <input
              id="login"
              type="text"
              className="create-user-page__control"
              value={form.login}
              onChange={handleChange('login')}
              placeholder="Введіть логін"
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="create-user-page__control"
              value={form.email}
              onChange={handleChange('email')}
              placeholder="Введіть email"
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="password">Пароль</label>
            <input
              id="password"
              type="text"
              className="create-user-page__control"
              value={form.password}
              onChange={handleChange('password')}
              placeholder="Введіть пароль"
              autoComplete='off'
              disabled={isSubmitting}
            />
          </div>

          <div className="create-user-page__field">
            <label htmlFor="role">Роль</label>
            <select
              id="role"
              className="create-user-page__control"
              value={form.role}
              onChange={handleChange('role')}
              disabled={isSubmitting}
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <div role="alert" className="create-user-page__message create-user-page__message--error">
              <label>{errorMessage}</label>
            </div>
          )}

          {successMessage && (
            <div role="status" className="create-user-page__message create-user-page__message--success">
              <label>{successMessage}</label>
            </div>
          )}

          <button
            type="submit"
            className="create-user-page__btn create-user-page__btn--primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Збереження...' : 'Створити користувача'}
          </button>
        </form>
      </section>
    </MainLayout>
  );
}
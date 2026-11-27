import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import './EditUser.css';

const API_BASE_URL = import.meta.env.VITE_API_URL;

const ROLE_OPTIONS = [
  { value: '', label: 'Усі ролі' },
  { value: 'student', label: 'Учень (student)' },
  { value: 'parent', label: 'Батько (parent)' },
  { value: 'teacher', label: 'Учитель (teacher)' },
  { value: 'admin', label: 'Адміністратор (admin)' },
];

const USER_ROLE_OPTIONS = ROLE_OPTIONS.filter((item) => item.value !== '');

const EMPTY_USER_FORM = {
  lastName: '',
  firstName: '',
  middleName: '',
  login: '',
  email: '',
  phone: '',
  avatarUrl: '',
  role: 'student',
  classId: '',
  isActive: 'true',
};

const TEXT_FIELDS = ['lastName', 'firstName', 'middleName', 'login', 'email', 'phone', 'avatarUrl'];

function formatFullName(user) {
  return [user.lastName, user.firstName, user.middleName]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(' ');
}

function mapUserToForm(user) {
  return {
    lastName: user.lastName || '',
    firstName: user.firstName || '',
    middleName: user.middleName || '',
    login: user.login || '',
    email: user.email || '',
    phone: user.phone || '',
    avatarUrl: user.avatarUrl || '',
    role: user.role || 'student',
    classId: user.classId ? String(user.classId) : '',
    isActive: user.isActive === false ? 'false' : 'true',
  };
}

function isFieldModified(field, currentValue, initialValue) {
  if (TEXT_FIELDS.includes(field)) {
    return (currentValue || '').trim() !== (initialValue || '').trim();
  }
  return currentValue !== initialValue;
}

function getControlClassName(isModified) {
  return isModified
    ? 'edit-user-page__control edit-user-page__control--modified'
    : 'edit-user-page__control';
}

function validateEditForm(form) {
  const firstName = form.firstName.trim();
  const lastName = form.lastName.trim();
  const middleName = form.middleName.trim();
  const login = form.login.trim();
  const email = form.email.trim();

  if (!firstName) return "Введіть ім'я користувача";
  if (!lastName) return 'Введіть прізвище користувача';
  if (!middleName) return 'Введіть по батькові користувача';
  if (!login) return 'Введіть логін';
  if (/\s/.test(login)) return 'Логін не повинен містити пробілів';
  if (!email) return 'Введіть email';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Введіть коректний email';
  }
  if (!USER_ROLE_OPTIONS.some((option) => option.value === form.role)) {
    return 'Оберіть коректну роль';
  }

  return null;
}

export default function EditUserPage() {
  const { isAdmin, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  // Усі хуки — строго до будь-яких умовних return
  const [activeItem, setActiveItem] = useState('/admin');
  const [users, setUsers] = useState([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [selectedUserId, setSelectedUserId] = useState('');
  const [filters, setFilters] = useState({
    role: '',
    lastName: '',
    firstName: '',
    login: '',
    email: '',
    classId: '',
  });
  const [currentSnapshot, setCurrentSnapshot] = useState(EMPTY_USER_FORM);
  const [form, setForm] = useState(EMPTY_USER_FORM);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (isLoadingAuth || !isAuthenticated || !isAdmin) {
      return;
    }

    let isCancelled = false;

    async function fetchUsers() {
      setIsLoadingUsers(true);
      setLoadError('');

      try {
        const response = await fetch(`${API_BASE_URL}/api/users`, {
          method: 'GET',
          credentials: 'include',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.message || 'Помилка завантаження користувачів');
        }

        if (!isCancelled) {
          setUsers(Array.isArray(data.users) ? data.users : []);
        }
      } catch (error) {
        if (!isCancelled) {
          console.error('Помилка завантаження списку користувачів:', error);
          setLoadError(error.message || "Помилка з'єднання з сервером");
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingUsers(false);
        }
      }
    }

    fetchUsers();

    return () => {
      isCancelled = true;
    };
  }, [isLoadingAuth, isAuthenticated, isAdmin]);

  const filterOptions = useMemo(() => {
    const getUniqueSorted = (selector) =>
      Array.from(
        new Set(
          users
            .map(selector)
            .map((v) => (v || '').trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, 'uk'));

    return {
      lastNames: getUniqueSorted((u) => u.lastName),
      firstNames: getUniqueSorted((u) => u.firstName),
      logins: getUniqueSorted((u) => u.login),
      emails: getUniqueSorted((u) => u.email),
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (filters.role && u.role !== filters.role) return false;
      if (filters.lastName && (u.lastName || '').trim() !== filters.lastName) return false;
      if (filters.firstName && (u.firstName || '').trim() !== filters.firstName) return false;
      if (filters.login && (u.login || '').trim() !== filters.login) return false;
      if (filters.email && (u.email || '').trim() !== filters.email) return false;
      return true;
    });
  }, [users, filters]);

  const isUserSelected = Boolean(selectedUserId);

  const modifiedFields = useMemo(() => {
    if (!isUserSelected) {
      return {};
    }
    return Object.keys(EMPTY_USER_FORM).reduce((acc, field) => {
      acc[field] = isFieldModified(field, form[field], currentSnapshot[field]);
      return acc;
    }, {});
  }, [isUserSelected, form, currentSnapshot]);

  const hasChanges = useMemo(
    () => Object.values(modifiedFields).some(Boolean),
    [modifiedFields]
  );

  const handleGoHome = () => {
    setActiveItem('/admin');
  };

  const handleSelectUser = (e) => {
    const userId = e.target.value;
    setSelectedUserId(userId);
    setSaveError('');
    setSuccessMessage('');
    setDeleteError('');
    setIsConfirmingDelete(false);

    if (!userId) {
      setCurrentSnapshot(EMPTY_USER_FORM);
      setForm(EMPTY_USER_FORM);
      return;
    }

    const foundUser = users.find((u) => String(u._id) === String(userId));
    const mapped = foundUser ? mapUserToForm(foundUser) : EMPTY_USER_FORM;
    setCurrentSnapshot(mapped);
    setForm(mapped);
  };

  const handleDeleteUser = async () => {
    if (!selectedUserId) return;

    setDeleteError('');
    setSaveError('');
    setSuccessMessage('');
    setIsDeleting(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${selectedUserId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setDeleteError(data.message || 'Помилка при видаленні профілю');
        return;
      }

      setUsers((prev) => prev.filter((u) => String(u._id) !== String(selectedUserId)));
      setSelectedUserId('');
      setCurrentSnapshot(EMPTY_USER_FORM);
      setForm(EMPTY_USER_FORM);
      setIsConfirmingDelete(false);
      setSuccessMessage(data.message || 'Профіль користувача успішно видалено');
    } catch (error) {
      console.error('Помилка видалення користувача:', error);
      setDeleteError("Помилка з'єднання з сервером");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFilterChange = (field) => (e) => {
    const value = e.target.value;
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleFormChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (saveError) setSaveError('');
    if (successMessage) setSuccessMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;

    setSaveError('');
    setSuccessMessage('');

    const validationError = validateEditForm(form);
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    if (!hasChanges) {
      setSaveError('Немає змін для збереження');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${selectedUserId}`, {
        method: 'PATCH',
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
          phone: form.phone.trim(),
          avatarUrl: form.avatarUrl.trim(),
          role: form.role,
          classId: form.classId || null,
          isActive: form.isActive === 'true',
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setSaveError(data.message || 'Помилка при збереженні змін');
        return;
      }

      const updatedUser = data.user;
      const mappedUpdated = updatedUser ? mapUserToForm(updatedUser) : { ...form };

      if (updatedUser) {
        setUsers((prev) =>
          prev.map((u) => (String(u._id) === String(selectedUserId) ? { ...u, ...updatedUser } : u))
        );
      }

      setCurrentSnapshot(mappedUpdated);
      setForm(mappedUpdated);
      setSuccessMessage(data.message || 'Зміни успішно збережено, усе вийшло');
    } catch (error) {
      console.error('Помилка оновлення користувача:', error);
      setSaveError("Помилка з'єднання з сервером");
    } finally {
      setIsSaving(false);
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
      <section className="edit-user-page">
        <button
          type="button"
          className="edit-user-page__back-btn edit-user-page__btn"
          onClick={() => navigate('/admin')}
        >
          ← Назад в адмінку
        </button>

        <h1 className="edit-user-page__title">Редагування користувача</h1>

        {isLoadingUsers && <p>Завантаження користувачів...</p>}
        {loadError && (
          <div role="alert" className="edit-user-page__message edit-user-page__message--error">
            {loadError}
          </div>
        )}

        <div className="edit-user-page__grid">
          {/* Колонка 1: вибір за ПІБ та фільтри-списки */}
          <aside className="edit-user-page__column edit-user-page__column--filters">
            <div className="edit-user-page__field">
              <label htmlFor="selectUserByFullName">Користувач (ПІБ)</label>
              <select
                id="selectUserByFullName"
                className="edit-user-page__control"
                value={selectedUserId}
                onChange={handleSelectUser}
                disabled={isLoadingUsers || isSaving || isDeleting}
              >
                <option value="">
                  {isLoadingUsers ? 'Завантаження...' : 'Оберіть користувача...'}
                </option>
                {filteredUsers.map((u) => {
                  const fullName = formatFullName(u) || u.login || u.email;
                  return (
                    <option key={u._id} value={u._id}>
                      {fullName} ({u.role})
                    </option>
                  );
                })}
              </select>
            </div>

            <hr className="edit-user-page__divider" />

            <div>
              <h2 className="edit-user-page__section-title--filters">Фільтри пошуку</h2>

              <div className="edit-user-page__field">
                <label htmlFor="filterRole">Роль</label>
                <select
                  id="filterRole"
                  className="edit-user-page__control"
                  value={filters.role}
                  onChange={handleFilterChange('role')}
                >
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option.value || 'all'} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="filterLastName">Прізвище</label>
                <select
                  id="filterLastName"
                  className="edit-user-page__control"
                  value={filters.lastName}
                  onChange={handleFilterChange('lastName')}
                >
                  <option value="">Усі прізвища</option>
                  {filterOptions.lastNames.map((lastName) => (
                    <option key={lastName} value={lastName}>
                      {lastName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="filterFirstName">Ім&apos;я</label>
                <select
                  id="filterFirstName"
                  className="edit-user-page__control"
                  value={filters.firstName}
                  onChange={handleFilterChange('firstName')}
                >
                  <option value="">Усі імена</option>
                  {filterOptions.firstNames.map((firstName) => (
                    <option key={firstName} value={firstName}>
                      {firstName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="filterLogin">Логін</label>
                <select
                  id="filterLogin"
                  className="edit-user-page__control"
                  value={filters.login}
                  onChange={handleFilterChange('login')}
                >
                  <option value="">Усі логіни</option>
                  {filterOptions.logins.map((login) => (
                    <option key={login} value={login}>
                      {login}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="filterEmail">Пошта</label>
                <select
                  id="filterEmail"
                  className="edit-user-page__control"
                  value={filters.email}
                  onChange={handleFilterChange('email')}
                >
                  <option value="">Усі пошти</option>
                  {filterOptions.emails.map((email) => (
                    <option key={email} value={email}>
                      {email}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="filterClass">Клас</label>
                <select
                  id="filterClass"
                  className="edit-user-page__control"
                  value={filters.classId}
                  onChange={handleFilterChange('classId')}
                >
                  <option value="">Усі класи (поки без прив&apos;язки)</option>
                </select>
              </div>
            </div>
          </aside>

          {/* Колонка 2: поточні дані з бази */}
          <div className="edit-user-page__column">
            <h2 className="edit-user-page__column-title">Поточні дані</h2>

            <div>
              <div className="edit-user-page__field">
                <label htmlFor="currentLastName">Прізвище</label>
                <input
                  id="currentLastName"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.lastName}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentFirstName">Ім&apos;я</label>
                <input
                  id="currentFirstName"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.firstName}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentMiddleName">По батькові</label>
                <input
                  id="currentMiddleName"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.middleName}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentLogin">Логін</label>
                <input
                  id="currentLogin"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.login}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentEmail">Email</label>
                <input
                  id="currentEmail"
                  type="email"
                  className="edit-user-page__control"
                  value={currentSnapshot.email}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentPhone">Телефон</label>
                <input
                  id="currentPhone"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.phone}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentAvatarUrl">Аватар (URL)</label>
                <input
                  id="currentAvatarUrl"
                  type="text"
                  className="edit-user-page__control"
                  value={currentSnapshot.avatarUrl}
                  disabled
                  readOnly
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentRole">Роль</label>
                <select
                  id="currentRole"
                  className="edit-user-page__control"
                  value={currentSnapshot.role}
                  disabled
                >
                  {USER_ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentClassId">Клас (classId)</label>
                <select
                  id="currentClassId"
                  className="edit-user-page__control"
                  value={currentSnapshot.classId}
                  disabled
                >
                  <option value="">Не обрано (null)</option>
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="currentIsActive">Статус акаунта</label>
                <select
                  id="currentIsActive"
                  className="edit-user-page__control"
                  value={currentSnapshot.isActive}
                  disabled
                >
                  <option value="true">Активний</option>
                  <option value="false">Неактивний</option>
                </select>
              </div>

              <div className="edit-user-page__delete-box">
                {!isConfirmingDelete ? (
                  <button
                    type="button"
                    className="edit-user-page__btn edit-user-page__btn--danger"
                    disabled={!isUserSelected || isDeleting || isSaving}
                    onClick={() => {
                      setDeleteError('');
                      setIsConfirmingDelete(true);
                    }}
                  >
                    Видалити профіль
                  </button>
                ) : (
                  <div className="edit-user-page__delete-confirm">
                    <p>Видалити обраний профіль назавжди?</p>
                    <div className="edit-user-page__confirm-actions">
                      <button
                        type="button"
                        className="edit-user-page__btn edit-user-page__btn--danger"
                        disabled={!isUserSelected || isDeleting}
                        onClick={handleDeleteUser}
                      >
                        {isDeleting ? 'Видалення...' : 'Так, видалити'}
                      </button>
                      <button
                        type="button"
                        className="edit-user-page__btn"
                        disabled={isDeleting}
                        onClick={() => setIsConfirmingDelete(false)}
                      >
                        Скасувати
                      </button>
                    </div>
                  </div>
                )}

                {deleteError && (
                  <div role="alert" className="edit-user-page__message edit-user-page__message--error">
                    <label>{deleteError}</label>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Колонка 3: форма редагування з підсвіткою змінених полів */}
          <div className="edit-user-page__column">
            <h2 className="edit-user-page__column-title">Нові зміни</h2>

            <form onSubmit={handleSubmit} noValidate>
              <div className="edit-user-page__field">
                <label htmlFor="editLastName">Прізвище</label>
                <input
                  id="editLastName"
                  type="text"
                  className={getControlClassName(modifiedFields.lastName)}
                  value={form.lastName}
                  onChange={handleFormChange('lastName')}
                  placeholder="Прізвище"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editFirstName">Ім&apos;я</label>
                <input
                  id="editFirstName"
                  type="text"
                  className={getControlClassName(modifiedFields.firstName)}
                  value={form.firstName}
                  onChange={handleFormChange('firstName')}
                  placeholder="Ім'я"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editMiddleName">По батькові</label>
                <input
                  id="editMiddleName"
                  type="text"
                  className={getControlClassName(modifiedFields.middleName)}
                  value={form.middleName}
                  onChange={handleFormChange('middleName')}
                  placeholder="По батькові"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editLogin">Логін</label>
                <input
                  id="editLogin"
                  type="text"
                  className={getControlClassName(modifiedFields.login)}
                  value={form.login}
                  onChange={handleFormChange('login')}
                  placeholder="Логін"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editEmail">Email</label>
                <input
                  id="editEmail"
                  type="email"
                  className={getControlClassName(modifiedFields.email)}
                  value={form.email}
                  onChange={handleFormChange('email')}
                  placeholder="Email"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editPhone">Телефон</label>
                <input
                  id="editPhone"
                  type="text"
                  className={getControlClassName(modifiedFields.phone)}
                  value={form.phone}
                  onChange={handleFormChange('phone')}
                  placeholder="Телефон"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editAvatarUrl">Аватар (URL)</label>
                <input
                  id="editAvatarUrl"
                  type="text"
                  className={getControlClassName(modifiedFields.avatarUrl)}
                  value={form.avatarUrl}
                  onChange={handleFormChange('avatarUrl')}
                  placeholder="Посилання на аватар"
                  disabled={!isUserSelected || isSaving}
                />
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editRole">Роль</label>
                <select
                  id="editRole"
                  className={getControlClassName(modifiedFields.role)}
                  value={form.role}
                  onChange={handleFormChange('role')}
                  disabled={!isUserSelected || isSaving}
                >
                  {USER_ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editClassId">Клас (classId)</label>
                <select
                  id="editClassId"
                  className={getControlClassName(modifiedFields.classId)}
                  value={form.classId}
                  onChange={handleFormChange('classId')}
                  disabled={!isUserSelected || isSaving}
                >
                  <option value="">Не обрано (null)</option>
                </select>
              </div>

              <div className="edit-user-page__field">
                <label htmlFor="editIsActive">Статус акаунта</label>
                <select
                  id="editIsActive"
                  className={getControlClassName(modifiedFields.isActive)}
                  value={form.isActive}
                  onChange={handleFormChange('isActive')}
                  disabled={!isUserSelected || isSaving}
                >
                  <option value="true">Активний</option>
                  <option value="false">Неактивний</option>
                </select>
              </div>

              {saveError && (
                <div role="alert" className="edit-user-page__message edit-user-page__message--error">
                  <label>{saveError}</label>
                </div>
              )}

              {successMessage && (
                <div role="status" className="edit-user-page__message edit-user-page__message--success">
                  <label>{successMessage}</label>
                </div>
              )}

              <button
                type="submit"
                className="edit-user-page__btn edit-user-page__btn--primary"
                disabled={!isUserSelected || !hasChanges || isSaving}
              >
                {isSaving ? 'Збереження...' : 'Зберегти зміни'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
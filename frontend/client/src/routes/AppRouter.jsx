import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import CoursesPage from '../pages/Courses';
import SchedulePage from '../pages/schedule';
import AdminPage from '../pages/admin';
import CreateUserPage from '../pages/CreateUser';
import EditUserPage from '../pages/EditUser';
import JournalPage from '../pages/Journal';
import LoginPage from '../pages/Login';
import StatisticsPage from '../pages/Statistics';
import ProfilePage from '../pages/Profile';
import CreateActivityPage from '../pages/CreateActivity';
import CourseDetailPage from '../pages/CourseDetail';
import CreateLessonPage from '../pages/CreateLesson';
import AdminClassesPage from '../pages/AdminClasses';

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/courses" element={<CoursesPage />} />
        <Route path="/courses/create" element={<CreateActivityPage />} />
        <Route
          path="/courses/:courseId/sections/:sectionId/lessons/create"
          element={<CreateLessonPage />}
        />
        <Route path="/courses/:courseId/lessons/create" element={<CreateLessonPage />} />
        <Route path="/courses/:courseId" element={<CourseDetailPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/create_user" element={<CreateUserPage />} />
        <Route path="/admin/edit_user" element={<EditUserPage />} />
        <Route path="/admin/classes" element={<AdminClassesPage />} />
        <Route path="/journal" element={<JournalPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/statistics" element={<StatisticsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/courses" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
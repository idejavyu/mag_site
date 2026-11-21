import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import CoursesPage from '../pages/Courses';
import SchedulePage from '../pages/schedule';
import AdminPage from '../pages/admin';
import JournalPage from '../pages/Journal';
import LoginPage from '../pages/Login';
import StatisticsPage from '../pages/Statistics';
import ProfilePage from '../pages/Profile';

export default function AppRouter() {

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/courses" element={<CoursesPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/journal" element={<JournalPage />} /> 
        <Route path="/login" element={<LoginPage />} />
        <Route path="/statistics" element={<StatisticsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/courses" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
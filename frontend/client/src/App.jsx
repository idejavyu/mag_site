import { useEffect, useState } from 'react';
import { apiGet } from './api/client';
import { AuthProvider } from './context/AuthContext';

import AppRouter from './routes/AppRouter';
import './App.css';

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
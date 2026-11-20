import { useEffect, useState } from 'react';
import { apiGet } from './api/client';

import AppRouter from './routes/AppRouter';
import './App.css';

function App() {
  return <AppRouter />;
}

export default App;
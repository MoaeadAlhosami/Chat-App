import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import AppShell from './pages/AppShell';
import RequireAuth from './components/RequireAuth';
import Profile from './pages/Profile';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/app" element={
          <RequireAuth>
            <ErrorBoundary>
              <AppShell />
            </ErrorBoundary>
          </RequireAuth>
        } />
        <Route path="/profile" element={
          <RequireAuth>
            <ErrorBoundary>
              <Profile />
            </ErrorBoundary>
          </RequireAuth>
        } />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}

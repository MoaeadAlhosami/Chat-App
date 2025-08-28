import { Navigate, useLocation } from 'react-router-dom';
import { isAuthenticated } from '../features/auth/tokenStorage';

export default function RequireAuth({ children }: { children: React.ReactElement }) {
  const loc = useLocation();
  if (!isAuthenticated()) return <Navigate to="/login" replace state={{ from: loc }} />;
  return children;
}

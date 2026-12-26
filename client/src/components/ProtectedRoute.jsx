import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ProtectedRoute({ children }) {
  const { authLoaded, isAuthenticated, clerkEnabled } = useApp();

  if (!authLoaded) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={clerkEnabled ? '/sign-in' : '/'} replace />;
  }

  return children;
}

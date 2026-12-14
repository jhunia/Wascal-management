/* ==========================================================================
   HOME (/): where each person lands after signing in.
     Leadership (executives, programme heads) → the Overview of every project
     Secretaries, project leads, finance, admin → My work (what they keep up to date)
   ========================================================================== */
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';

export function HomeRedirect() {
  const { user } = useAuth();
  const leader = user?.role === 'executive' || user?.role === 'programme_head';
  return <Navigate to={leader ? '/portfolio' : '/my-work'} replace />;
}

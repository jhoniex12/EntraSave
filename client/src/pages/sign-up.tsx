import { Navigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { AuthModal } from '@/components/auth-modal';
import { LandingPage } from '@/pages/landing';

export function SignUpPage() {
  const { user, loading } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;
  if (loading) return <LandingPage />;
  return (
    <>
      <LandingPage />
      <AuthModal mode="sign-up" />
    </>
  );
}

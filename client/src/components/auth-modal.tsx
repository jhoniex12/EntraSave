import { Modal } from '@/components/modal';
import { useNavigate } from 'react-router-dom';
import { AuthForm } from '@/components/auth-form';

/**
 * Renders the credential/OAuth form as a centered dialog over the page behind
 * it (the landing page). The `/sign-in` and `/sign-up` routes still exist, so
 * deep links and the AppLayout redirect keep working — this only changes the
 * presentation from a full page to a popup. Closing returns to the landing page.
 */
export function AuthModal({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const navigate = useNavigate();
  // returnTo is for a successful login. Cancelling must not reopen a protected route.
  function close() {
    navigate('/', { replace: true });
  }

  return (
    <Modal
      title={mode === 'sign-in' ? 'Sign in to EntraSave' : 'Create your account'}
      subtitle={mode === 'sign-in' ? 'Welcome back to your dashboard.' : 'Start tracking your finances with EntraSave.'}
      onClose={close}
    >
      <AuthForm mode={mode} />
    </Modal>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { InvitePreviewDTO } from '@/lib/types';
import { useAuth } from '@/auth/auth-context';
import { Brand } from '@/components/brand';

/**
 * Invite links look like /share#<token>. The token lives in the URL fragment, so
 * it is never sent to the server in a page request or written to access logs.
 * It is held in sessionStorage only while the person signs in or signs up (it
 * is a single-use invite secret, not a session credential) and is removed as
 * soon as the invite is accepted or turns out to be unusable.
 */
const TOKEN_KEY = 'entrasave.shareInvite';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function readToken(): string | null {
  const fromHash = window.location.hash.replace(/^#/, '');
  if (TOKEN_PATTERN.test(fromHash)) {
    sessionStorage.setItem(TOKEN_KEY, fromHash);
    // Drop the token from the address bar and history.
    window.history.replaceState(null, '', window.location.pathname);
    return fromHash;
  }
  const stored = sessionStorage.getItem(TOKEN_KEY);
  return stored && TOKEN_PATTERN.test(stored) ? stored : null;
}

export function ShareInvitePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(() => (typeof window === 'undefined' ? null : readToken()));
  const [preview, setPreview] = useState<InvitePreviewDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Keep the token only across the sign-in detour: once a signed-in person
  // leaves this page without deciding, forget it.
  const signedIn = useRef(false);
  signedIn.current = Boolean(user);
  useEffect(() => {
    document.title = 'Shared account invite | EntraSave';
    return () => { if (signedIn.current) sessionStorage.removeItem(TOKEN_KEY); };
  }, []);

  useEffect(() => {
    if (!user || !token) return;
    api.shares.preview(token)
      .then((next) => {
        setPreview(next);
        if (next.status !== 'valid') sessionStorage.removeItem(TOKEN_KEY);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Couldn’t open this invite.'));
  }, [user, token]);

  async function accept() {
    if (!token) return;
    setPending(true);
    setError(null);
    try {
      const result = await api.shares.accept(token);
      sessionStorage.removeItem(TOKEN_KEY);
      navigate(`/shared/${result.shareId}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t accept this invite. Please try again.');
      setPending(false);
    }
  }

  function decline() {
    sessionStorage.removeItem(TOKEN_KEY);
    navigate('/dashboard', { replace: true });
  }

  if (loading) return <Shell><p className="text-sm text-muted">Loading…</p></Shell>;
  if (!user) {
    if (!token) return <Shell><Problem text="This invite link is incomplete. Open the full link you were sent." /></Shell>;
    return <Navigate to="/sign-in?returnTo=%2Fshare" replace />;
  }
  if (!token) return <Shell><Problem text="This invite link is incomplete. Open the full link you were sent." /></Shell>;

  return (
    <Shell>
      {error && <p role="alert" className="mb-4 rounded-xl border border-down/20 bg-down/[.06] px-3 py-2 text-[13px] text-ink">{error}</p>}
      {!preview ? (
        !error && <p className="text-sm text-muted">Opening invite…</p>
      ) : preview.status === 'valid' && preview.owner ? (
        <>
          <p className="text-[13px] font-medium text-muted">Shared account invite</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">{preview.owner.name} wants to share “{preview.accountName}” with you</h1>
          <p className="mt-1 text-sm text-muted">{preview.owner.email} · {preview.currency}</p>
          <ul className="mt-4 space-y-1.5 text-sm text-ink-2">
            <li>• You’ll see its balance and transactions. <strong className="font-semibold text-ink">View only</strong>: you can’t change anything.</li>
            <li>• {preview.owner.name} will see your name and email in the list of people with access.</li>
            <li>• Your dashboard will also show totals including this account. Your own figures stay as they are.</li>
            <li>• You can leave at any time, and {preview.owner.name} can remove you.</li>
          </ul>
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={decline} className="min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-ink-2 hover:bg-soft">Not now</button>
            <button type="button" disabled={pending} onClick={() => void accept()} className="min-h-11 rounded-full bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest/90 disabled:opacity-60">{pending ? 'Accepting…' : 'Accept'}</button>
          </div>
        </>
      ) : preview.status === 'joined' && preview.shareId ? (
        <Problem text={`“${preview.accountName}” is already shared with you.`} action={<Link to={`/shared/${preview.shareId}`} className="inline-flex min-h-11 items-center rounded-full bg-forest px-5 text-sm font-semibold text-on-forest">Open it</Link>} />
      ) : (
        <Problem text={problemText(preview)} />
      )}
    </Shell>
  );
}

function problemText(preview: InvitePreviewDTO): string {
  switch (preview.status) {
    case 'own': return 'This is an invite to your own account. Send the link to the person you want to share it with.';
    case 'used': return 'This invite link has already been used. Ask for a new one.';
    case 'expired': return 'This invite link has expired. Ask for a new one.';
    case 'full': return 'This account is already shared with as many people as allowed.';
    default: return 'This invite link isn’t valid any more. The account may no longer be shared.';
  }
}

function Problem({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink">{text}</p>
      {action ?? <Link to="/dashboard" className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-semibold text-ink-2 hover:bg-soft">Go to dashboard</Link>}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center bg-page px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-10">
      <div className="mb-8"><Brand /></div>
      <main className="w-full max-w-lg rounded-2xl border border-line bg-card p-5 shadow-panel sm:p-7">{children}</main>
    </div>
  );
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppleAuthenticationCredential } from 'expo-apple-authentication';
import { ApiError, setToken, setUnauthorizedHandler } from '@/lib/api';
import { api } from '@/lib/endpoints';
import { clearToken, readToken, saveToken } from '@/lib/storage';
import { startWebSignIn } from '@/lib/oauth';
import { IS_DEMO } from '@/lib/config';
import type { MobileSession, SignInProvider } from '@/lib/app-types';
import type { SessionUser } from '@/lib/types';

/**
 * Who is signed in. The bearer token is kept in the secure store; the profile
 * is always reloaded from the server (`/auth/me`), never trusted from disk.
 */
type SessionState = 'loading' | 'signedOut' | 'unreachable' | 'signedIn';

interface SessionValue {
  state: SessionState;
  user: SessionUser | null;
  /** Shown on the sign-in screen after the session ended on its own. */
  notice: string | null;
  bootstrap: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  /** Google/Facebook (and Apple on Android) in the secure browser sheet. Resolves quietly if cancelled. */
  signInWith: (provider: SignInProvider) => Promise<void>;
  /** Native Sign in with Apple (iOS). `rawNonce` is the value whose SHA-256 went to Apple. */
  signInWithApple: (credential: AppleAuthenticationCredential, rawNonce: string) => Promise<void>;
  /** Ends the session everywhere (the server bumps the session version). */
  signOut: () => Promise<void>;
  deleteAccount: (password?: string) => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const clearLocal = useCallback(async (message: string | null) => {
    await clearToken();
    setToken(null);
    setUser(null);
    setNotice(message);
    setState('signedOut');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void clearLocal('Your session ended. Please sign in again.'));
    return () => setUnauthorizedHandler(null);
  }, [clearLocal]);

  const bootstrap = useCallback(async () => {
    const saved = IS_DEMO ? 'demo' : await readToken();
    if (!saved) {
      setState('signedOut');
      return;
    }
    setToken(saved);
    try {
      setUser((await api.auth.me()).user);
      setState('signedIn');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'NETWORK') setState('unreachable');
      else await clearLocal(null);
    }
  }, [clearLocal]);

  const adopt = useCallback(async (session: MobileSession) => {
    setToken(session.token);
    try {
      const me = await api.auth.me();
      if (!IS_DEMO) await saveToken(session.token);
      setNotice(null);
      setUser(me.user);
      setState('signedIn');
    } catch (error) {
      setToken(null);
      throw error;
    }
  }, []);

  const value = useMemo<SessionValue>(() => ({
    state,
    user,
    notice,
    bootstrap,
    refreshUser: async () => {
      const me = await api.auth.me().catch(() => null);
      if (me) setUser(me.user);
    },
    signIn: async (email, password) => adopt(await api.auth.signIn({ email, password })),
    signUp: async (email, password, displayName) => adopt(await api.auth.signUp({ email, password, displayName })),
    signInWith: async (provider) => {
      const result = await startWebSignIn(provider);
      if (result) await adopt(await api.auth.exchange(result));
    },
    signInWithApple: async (credential, rawNonce) => {
      if (!credential.identityToken) throw new Error('Apple didn’t return a sign-in token. Please try again.');
      await adopt(await api.auth.apple({
        identityToken: credential.identityToken,
        nonce: rawNonce,
        givenName: credential.fullName?.givenName ?? undefined,
        familyName: credential.fullName?.familyName ?? undefined,
      }));
    },
    signOut: async () => {
      await api.auth.logout().catch(() => undefined);
      await clearLocal(null);
    },
    deleteAccount: async (password) => {
      await api.users.deleteAccount(password ? { password } : {});
      await clearLocal('Your account and all of its data have been deleted.');
    },
  }), [state, user, notice, bootstrap, adopt, clearLocal]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}

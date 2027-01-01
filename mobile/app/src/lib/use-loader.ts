import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/api';

type Key = string | number | boolean | null | undefined;

/**
 * Load data for a screen and reload it when any `keys` value changes (or on
 * `reload()`, e.g. pull to refresh). State is only set when a request settles,
 * and a late answer for old keys is dropped.
 */
export function useLoader<T>(fetcher: () => Promise<T>, keys: Key[], fallbackError = 'Couldn’t load this. Please try again.') {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string } | null>(null);
  const key = JSON.stringify([...keys, nonce]);

  useEffect(() => {
    let active = true;
    fetcher().then(
      (data) => { if (active) setResult({ key, data }); },
      (failure) => { if (active) setResult((previous) => ({ key, data: previous?.data, error: errorMessage(failure, fallbackError) })); },
    );
    return () => { active = false; };
    // `key` captures every input; the fetcher is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return {
    data: result?.data,
    error: result?.key === key ? result.error : undefined,
    /** True until the answer for the current keys arrives (older data stays shown meanwhile). */
    loading: result?.key !== key,
    reload: () => setNonce((n) => n + 1),
  };
}

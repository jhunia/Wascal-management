/* ==========================================================================
   SIGN-IN
   Today (development): signIn(email) asks the server for a token
   (POST /api/auth/dev-login). Only @wascal.org addresses are accepted.
   Only people who may use the tracker get in (top administration, their
   secretaries, project leads); everyone else sees "notAllowed".

   Later: replace signIn() with Microsoft sign-in (MSAL, @azure/msal-react)
   and send Microsoft's token instead; the server verifies it (server/src/auth.ts).
   Everything else only uses `useAuth()`, so nothing else changes.
   ========================================================================== */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Me } from '@/types/domain';
import { devLogin, getMe } from '@/api/endpoints';
import { ApiError, getToken, setToken, setUnauthorizedHandler } from '@/api/client';

export const ALLOWED_DOMAIN = '@wascal.org';

interface AuthState {
  /** the signed-in person, with what they may do (user.can) */
  user: Me | null;
  /** true while we check a saved sign-in at start-up */
  checking: boolean;
  signIn: (email: string, accessCode?: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
  signOut: () => void;
  refresh: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!!getToken());

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    qc.clear();
  }, [qc]);

  const refresh = useCallback(async () => {
    try {
      setUser(await getMe());
    } catch {
      signOut();
    }
  }, [signOut]);

  // A saved token from last time? Check it with the server.
  useEffect(() => {
    setUnauthorizedHandler(signOut);
    if (getToken()) refresh().finally(() => setChecking(false));
  }, [refresh, signOut]);

  const signIn: AuthState['signIn'] = async (raw, code) => {
    const email = raw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'format' };
    if (!email.endsWith(ALLOWED_DOMAIN)) return { ok: false, reason: 'domain' };
    try {
      qc.clear();
      const { token } = await devLogin(email, code);
      setToken(token);
      setUser(await getMe());
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e instanceof ApiError ? e.code : 'generic' };
    }
  };

  return <AuthCtx.Provider value={{ user, checking, signIn, signOut, refresh }}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

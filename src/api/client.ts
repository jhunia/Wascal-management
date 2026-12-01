/* ==========================================================================
   HTTP CLIENT: every call to the server goes through `http()`.
   - adds the sign-in token (Authorization: Bearer …)
   - turns server errors ({ error: "codeTaken" }) into an ApiError whose
     `code` is translated on screen via src/i18n (errors.<code>)
   - a 401 (signed out / expired) sends the person back to the sign-in page
   The server address: in development Vite forwards /api to the server
   (vite.config.ts → server.proxy). In production set VITE_API_URL.
   ========================================================================== */
import { isDesktop } from '@/lib/desktop';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
const TOKEN_KEY = 'wascal-tracker:token';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** Called when the server says we're not signed in (set by AuthContext). */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

export async function http<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    // desktop app: the engine stopped (different advice than for the web version)
    throw new ApiError(0, isDesktop ? 'offlineDesktop' : 'offline');
  }
  if (res.status === 401) {
    onUnauthorized();
    throw new ApiError(401, 'unauthenticated');
  }
  const data = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string } | undefined)?.error ?? 'generic');
  return data as T;
}

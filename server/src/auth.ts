/* ==========================================================================
   SIGN-IN & IDENTITY
   DEV MODE (now): POST /api/auth/dev-login with an @wascal.org email returns
   a signed token. Unknown @wascal.org addresses get a new "staff" account with
   no projects (a real new person sees an empty app, not someone else's work).

   PRODUCTION (later): replace devLogin with Microsoft Entra ID. The browser
   signs in with MSAL and sends Microsoft's token; `identify()` below verifies
   it against WASCAL's tenant (jose `createRemoteJWKSet`) instead of our own
   secret. Everything after identify() stays the same.
   ========================================================================== */
import { SignJWT, jwtVerify } from 'jose';
import type { FastifyRequest } from 'fastify';
import { all, one, run, type UserRow } from './db';
import type { Viewer } from './access';
import type { Role } from '../../src/types/domain';

export const ALLOWED_DOMAIN = '@wascal.org';
const SECRET = new TextEncoder().encode(process.env.JWT_SECRET ?? 'dev-only-secret-change-me');

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export async function issueToken(userId: string): Promise<string> {
  return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('12h').sign(SECRET);
}

/** Finds (or, for new @wascal.org addresses, creates) the user. */
export async function devLogin(rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'format');
  if (!email.endsWith(ALLOWED_DOMAIN)) throw new HttpError(403, 'domain');
  let user = await one<UserRow>('SELECT * FROM users WHERE email = ?', email);
  if (!user) {
    const name = email
      .split('@')[0]
      .split(/[._-]/)
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(' ');
    const id = `u-${Date.now().toString(36)}`;
    await run("INSERT INTO users (id, email, name, role) VALUES (?, ?, ?, 'staff')", id, email, name || email);
    user = (await one<UserRow>('SELECT * FROM users WHERE id = ?', id))!;
  }
  if (!user.active) throw new HttpError(403, 'inactive');
  return { token: await issueToken(user.id), user };
}

/** Reads the token from the request and returns who is asking. Throws 401 if missing/invalid. */
export async function identify(req: FastifyRequest): Promise<Viewer> {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'unauthenticated');
  let sub: string | undefined;
  try {
    sub = (await jwtVerify(token, SECRET)).payload.sub;
  } catch {
    throw new HttpError(401, 'unauthenticated');
  }
  const user = await one<UserRow>('SELECT * FROM users WHERE id = ?', sub ?? '');
  if (!user || !user.active) throw new HttpError(401, 'unauthenticated');
  const headOf = (await all<{ programmeId: string }>('SELECT programmeId FROM programme_heads WHERE userId = ?', user.id)).map((h) => h.programmeId);
  return { id: user.id, role: user.role as Role, headOf };
}

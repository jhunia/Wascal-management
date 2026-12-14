/* ==========================================================================
   SIGN-IN & IDENTITY
   DEV MODE (now): POST /api/auth/dev-login with an @wascal.org email returns
   a signed token. The tracker is for top administration: only people who
   canSignIn() get in (see server/src/access.ts). Unknown addresses are NOT
   given an account; an admin adds people on the Admin page.

   PRODUCTION (later): replace devLogin with Microsoft Entra ID. The browser
   signs in with MSAL and sends Microsoft's token; `identify()` below verifies
   it against WASCAL's tenant (jose `createRemoteJWKSet`) instead of our own
   secret. Everything after identify() stays the same.
   ========================================================================== */
import { SignJWT, jwtVerify } from 'jose';
import type { FastifyRequest } from 'fastify';
import { all, one, type UserRow } from './db';
import { SIGN_IN_ROLES, type Viewer } from './access';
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

/**
 * May this person use the tracker? Top administration (SIGN_IN_ROLES) always;
 * staff only while they lead or deputise a live project.
 */
export async function canSignIn(user: Pick<UserRow, 'id' | 'role'>): Promise<boolean> {
  if ((SIGN_IN_ROLES as string[]).includes(user.role)) return true;
  return !!(await one(
    `SELECT 1 FROM memberships m JOIN projects p ON p.id = m.projectId
      WHERE m.userId = ? AND m.role IN ('lead', 'deputy') AND p.status NOT IN ('closed', 'cancelled') LIMIT 1`,
    user.id,
  ));
}

/** Signs in a known person who may use the tracker. */
export async function devLogin(rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'format');
  if (!email.endsWith(ALLOWED_DOMAIN)) throw new HttpError(403, 'domain');
  const user = await one<UserRow>('SELECT * FROM users WHERE email = ?', email);
  // same answer for "unknown" and "not allowed", so nobody can test which addresses exist
  if (!user || !(await canSignIn(user))) throw new HttpError(403, 'notAllowed');
  if (!user.active) throw new HttpError(403, 'inactive');
  return { token: await issueToken(user.id), user };
}

/** The Viewer for a user row: role, programmes they head, and (secretaries) who they work for. */
async function viewerOf(user: UserRow, depth = 0): Promise<Viewer> {
  const headOf = (await all<{ programmeId: string }>('SELECT programmeId FROM programme_heads WHERE userId = ?', user.id)).map((h) => h.programmeId);
  const v: Viewer = { id: user.id, role: user.role as Role, headOf };
  if (user.role === 'assistant' && depth === 0) {
    const leaders = await all<UserRow>(
      'SELECT u.* FROM assistants a JOIN users u ON u.id = a.leaderId WHERE a.assistantId = ? AND u.active = 1',
      user.id,
    );
    v.for = await Promise.all(leaders.map((l) => viewerOf(l, 1)));
  }
  return v;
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
  // someone who no longer may use the tracker (e.g. no longer leads a project) is signed out
  if (!(await canSignIn(user))) throw new HttpError(401, 'unauthenticated');
  return viewerOf(user);
}

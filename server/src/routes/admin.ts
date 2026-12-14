/* ==========================================================================
   SIGN-IN, ADMIN and DEV routes.
   - GET  /api/auth/options       does sign-in need the demo access code?
   - POST /api/auth/dev-login     demo sign-in with an @wascal.org email (+ access code online)
   - GET  /api/auth/demo-users    the demo personas on the sign-in screen (demo only)
   - PATCH /api/users/:id         admins: change someone's role / deactivate
   - PUT  /api/users/:id/assists  admins: which directors a secretary works for
   - PUT  /api/programmes/:id/heads  admins: who heads a programme
   - POST /api/dev/reset          dev only: wipe and reload the demo data
   ========================================================================== */
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { all, marks, run, tx, type UserRow } from '../db';
import { devLogin, identify, HttpError } from '../auth';
import { userPermissions } from '../access';
import { need, str } from './common';
import { seed } from '../../db/seed';

/**
 * DEMO sign-in (click a demo person, no password) is on in development, in the
 * desktop app, and on the hosted demo (DEMO_MODE=1). It goes away when
 * Microsoft sign-in is connected.
 */
const DEV = process.env.NODE_ENV !== 'production' || process.env.DEMO_MODE === '1';
/**
 * Online, a shared ACCESS CODE keeps out anyone who only has the link.
 * Set DEMO_ACCESS_CODE on the server (Vercel → Settings → Environment Variables).
 */
const ACCESS_CODE = process.env.DEMO_ACCESS_CODE?.trim() ?? '';
function codeIsRight(given: unknown): boolean {
  if (!ACCESS_CODE) return true;
  const a = Buffer.from(String(given ?? '').trim().toLowerCase());
  const b = Buffer.from(ACCESS_CODE.toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
const ROLES = ['admin', 'executive', 'programme_head', 'finance', 'assistant', 'staff'];

export async function adminRoutes(app: FastifyInstance) {
  app.get('/api/auth/options', async () => ({ demo: DEV, needsCode: DEV && !!ACCESS_CODE }));

  app.post<{ Body: { email: string; code?: string } }>('/api/auth/dev-login', async (req) => {
    if (!DEV) throw new HttpError(404, 'notFound'); // production uses Microsoft sign-in
    if (!codeIsRight(req.body?.code)) {
      await new Promise((r) => setTimeout(r, 800)); // slows down guessing
      throw new HttpError(403, 'accessCode');
    }
    const { token, user } = await devLogin(str(req.body?.email, 200));
    return { token, userId: user.id };
  });

  app.get('/api/auth/demo-users', async () => {
    if (!DEV) return [];
    // executive, programme head, a secretary, a project lead, finance, IT admin
    const ids = ['u-ibrahim', 'u-ama', 'u-grace', 'u-fatou', 'u-kwame', 'u-kossi'];
    const users = await all<UserRow>(`SELECT * FROM users WHERE id IN (${marks(ids.length)})`, ...ids);
    return ids.map((id) => users.find((u) => u.id === id)).filter(Boolean).map((u) => ({ id: u!.id, name: u!.name, email: u!.email, title: u!.title, unit: u!.unit, role: u!.role }));
  });

  app.patch<{ Params: { id: string }; Body: { role?: string; active?: boolean } }>('/api/users/:id', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageUsers) throw new HttpError(403, 'forbidden');
    need(req.params.id !== v.id, 'notSelf'); // admins can't lock themselves out
    if (req.body?.role !== undefined) {
      need(ROLES.includes(req.body.role), 'invalidRole');
      await run('UPDATE users SET role = ? WHERE id = ?', req.body.role, req.params.id);
    }
    if (req.body?.active !== undefined) await run('UPDATE users SET active = ? WHERE id = ?', !!req.body.active, req.params.id);
    return { ok: true };
  });

  /** Admins: which directors / heads a secretary works for. */
  app.put<{ Params: { id: string }; Body: { leaderIds: string[] } }>('/api/users/:id/assists', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageUsers) throw new HttpError(403, 'forbidden');
    const target = await all<UserRow>('SELECT * FROM users WHERE id = ?', req.params.id);
    need(target[0]?.role === 'assistant', 'notAssistant');
    const ids = [...new Set((req.body?.leaderIds ?? []).map((x) => str(x)).filter((x) => x && x !== req.params.id))];
    const leaders = ids.length ? await all<UserRow>(`SELECT * FROM users WHERE id IN (${marks(ids.length)})`, ...ids) : [];
    // a secretary works for people who use the tracker themselves, not for other secretaries
    need(leaders.length === ids.length && leaders.every((l) => l.role !== 'assistant' && l.role !== 'staff'), 'leaderInvalid');
    await tx(async () => {
      await run('DELETE FROM assistants WHERE assistantId = ?', req.params.id);
      for (const id of ids) await run('INSERT INTO assistants (assistantId, leaderId) VALUES (?, ?)', req.params.id, id);
    });
    return { ok: true };
  });

  app.put<{ Params: { id: string }; Body: { userIds: string[] } }>('/api/programmes/:id/heads', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageUsers) throw new HttpError(403, 'forbidden');
    const ids = (req.body?.userIds ?? []).map((x) => str(x)).filter(Boolean);
    await tx(async () => {
      await run('DELETE FROM programme_heads WHERE programmeId = ?', req.params.id);
      for (const userId of ids) await run('INSERT INTO programme_heads (programmeId, userId) VALUES (?, ?)', req.params.id, userId);
    });
    return { ok: true };
  });

  app.post('/api/dev/reset', async (req) => {
    if (!DEV) throw new HttpError(404, 'notFound');
    await identify(req);
    await seed();
    return { ok: true };
  });
}

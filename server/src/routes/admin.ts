/* ==========================================================================
   SIGN-IN, ADMIN and DEV routes.
   - POST /api/auth/dev-login     dev sign-in with an @wascal.org email
   - GET  /api/auth/demo-users    the demo personas on the sign-in screen (dev only)
   - PATCH /api/users/:id         admins: change someone's role / deactivate
   - PUT  /api/programmes/:id/heads  admins: who heads a programme
   - POST /api/dev/reset          dev only: wipe and reload the demo data
   ========================================================================== */
import type { FastifyInstance } from 'fastify';
import { all, marks, run, tx, type UserRow } from '../db';
import { devLogin, identify, HttpError } from '../auth';
import { userPermissions } from '../access';
import { need, str } from './common';
import { seed } from '../../db/seed';

const DEV = process.env.NODE_ENV !== 'production';
const ROLES = ['admin', 'executive', 'programme_head', 'finance', 'staff'];

export async function adminRoutes(app: FastifyInstance) {
  app.post<{ Body: { email: string } }>('/api/auth/dev-login', async (req) => {
    if (!DEV) throw new HttpError(404, 'notFound'); // production uses Microsoft sign-in
    const { token, user } = await devLogin(str(req.body?.email, 200));
    return { token, userId: user.id };
  });

  app.get('/api/auth/demo-users', async () => {
    if (!DEV) return [];
    const ids = ['u-ama', 'u-ibrahim', 'u-fatou', 'u-esi', 'u-kwame', 'u-kossi'];
    const users = all<UserRow>(`SELECT * FROM users WHERE id IN (${marks(ids.length)})`, ...ids);
    return ids.map((id) => users.find((u) => u.id === id)).filter(Boolean).map((u) => ({ id: u!.id, name: u!.name, email: u!.email, title: u!.title, unit: u!.unit, role: u!.role }));
  });

  app.patch<{ Params: { id: string }; Body: { role?: string; active?: boolean } }>('/api/users/:id', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageUsers) throw new HttpError(403, 'forbidden');
    need(req.params.id !== v.id, 'notSelf'); // admins can't lock themselves out
    if (req.body?.role !== undefined) {
      need(ROLES.includes(req.body.role), 'invalidRole');
      run('UPDATE users SET role = ? WHERE id = ?', req.body.role, req.params.id);
    }
    if (req.body?.active !== undefined) run('UPDATE users SET active = ? WHERE id = ?', !!req.body.active, req.params.id);
    return { ok: true };
  });

  app.put<{ Params: { id: string }; Body: { userIds: string[] } }>('/api/programmes/:id/heads', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageUsers) throw new HttpError(403, 'forbidden');
    const ids = (req.body?.userIds ?? []).map((x) => str(x)).filter(Boolean);
    tx(() => {
      run('DELETE FROM programme_heads WHERE programmeId = ?', req.params.id);
      for (const userId of ids) run('INSERT INTO programme_heads (programmeId, userId) VALUES (?, ?)', req.params.id, userId);
    });
    return { ok: true };
  });

  app.post('/api/dev/reset', async (req) => {
    if (!DEV) throw new HttpError(404, 'notFound');
    await identify(req);
    seed();
    return { ok: true };
  });
}

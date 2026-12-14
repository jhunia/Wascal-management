/* ==========================================================================
   READING routes (GET). Every answer is filtered by src/access.ts:
   confidential projects never leave the server for people outside the team,
   and limited projects only carry general information + their calendar.
   ========================================================================== */
import type { FastifyInstance } from 'fastify';
import type { ActivityEntry, DeadlineItem, Me, ProgressUpdate, Role } from '../../../src/types/domain';
import { all, marks, one, run, type UserRow } from '../db';
import { canSignIn, identify, HttpError } from '../auth';
import { userPermissions } from '../access';
import { visibleProjects } from '../serialize';
import { alertsFor } from '../alerts';
import { deadlinesOf, isLive } from '../../../src/lib/health';
import { projectFor } from './common';

export async function readRoutes(app: FastifyInstance) {
  /** Who am I + what may I do in general. */
  app.get('/api/me', async (req) => {
    const v = await identify(req);
    const u = (await one<UserRow>('SELECT * FROM users WHERE id = ?', v.id))!;
    const me: Me = { id: u.id, name: u.name, email: u.email, title: u.title, unit: u.unit, role: u.role as Role, country: u.country as Me['country'], can: userPermissions(v) };
    return me;
  });

  /** Staff directory (names and titles), who may sign in, and who each secretary works for. */
  app.get('/api/people', async (req) => {
    await identify(req);
    const links = await all<{ assistantId: string; leaderId: string }>('SELECT * FROM assistants');
    const users = await all<UserRow>('SELECT * FROM users ORDER BY name');
    return Promise.all(
      users.map(async (u) => ({
        ...u,
        active: !!u.active,
        canSignIn: await canSignIn(u),
        ...(u.role === 'assistant' ? { assists: links.filter((l) => l.assistantId === u.id).map((l) => l.leaderId) } : {}),
      })),
    );
  });

  app.get('/api/funders', async (req) => {
    await identify(req);
    return await all('SELECT * FROM funders ORDER BY short');
  });

  app.get('/api/programmes', async (req) => {
    await identify(req);
    const heads = await all<{ programmeId: string; userId: string }>('SELECT * FROM programme_heads');
    return (await all<{ id: string; name: string; short: string; kind: string }>('SELECT * FROM programmes')).map((p) => ({
      ...p,
      headIds: heads.filter((h) => h.programmeId === p.id).map((h) => h.userId),
    }));
  });

  /** All projects this person may see (full or limited). */
  app.get('/api/projects', async (req) => visibleProjects(await identify(req)));

  app.get<{ Params: { id: string } }>('/api/projects/:id', async (req) => {
    const v = await identify(req);
    const p = (await visibleProjects(v)).find((x) => x.id === req.params.id);
    if (!p) throw new HttpError(404, 'projectNotFound');
    return p;
  });

  /** Calendar / My Work feed: full projects give everything, limited ones date + title only. */
  app.get('/api/deadlines', async (req) => {
    const v = await identify(req);
    const out: DeadlineItem[] = [];
    for (const p of (await visibleProjects(v)).filter(isLive)) {
      if (p.access === 'full') out.push(...deadlinesOf(p));
      else
        out.push(
          ...(p.calendar ?? []).map((c) => ({
            id: c.id, kind: c.kind, code: c.code, title: c.title, due: c.due, status: 'not_started' as const,
            ownerId: '', projectId: p.id, projectCode: p.code, limited: true,
          })),
        );
    }
    return out.sort((a, b) => a.due.localeCompare(b.due));
  });

  /** Progress updates, only from projects seen in full. */
  app.get<{ Querystring: { projectId?: string } }>('/api/updates', async (req) => {
    const v = await identify(req);
    const allowed = (await visibleProjects(v)).filter((p) => p.access === 'full').map((p) => p.id);
    const ids = req.query.projectId ? allowed.filter((id) => id === req.query.projectId) : allowed;
    const rows = await all<Record<string, string | number | null>>(
      `SELECT * FROM updates WHERE projectId IN (${marks(ids.length)}) ORDER BY date DESC, id DESC`,
      ...ids,
    );
    return rows.map(
      (u): ProgressUpdate => ({
        id: String(u.id), projectId: String(u.projectId), authorId: String(u.authorId), date: String(u.date), summary: String(u.summary),
        blockers: (u.blockers as string) ?? undefined, nextSteps: (u.nextSteps as string) ?? undefined,
        deliverableId: (u.deliverableId as string) ?? undefined, newProgress: (u.newProgress as number) ?? undefined,
      }),
    );
  });

  /** History (audit trail), full access only. */
  app.get<{ Params: { id: string } }>('/api/projects/:id/activity', async (req) => {
    const v = await identify(req);
    const { can } = await projectFor(v, req.params.id, 'full');
    return (await all<ActivityEntry & { targetId?: string | null }>('SELECT * FROM activity WHERE projectId = ? ORDER BY at DESC', req.params.id)).map(
      ({ targetId: _t, ...a }) => ({
        ...a,
        itemId: a.itemId ?? undefined,
        onBehalfOf: a.onBehalfOf ?? undefined,
        // amounts are only for people who may see the budget
        detail: a.action === 'spending_updated' && !can.seeBudget ? undefined : (a.detail ?? undefined),
      }),
    );
  });

  app.get('/api/alerts', async (req) => alertsFor(await identify(req)));

  app.post<{ Body: { ids: string[] } }>('/api/alerts/read', async (req) => {
    const v = await identify(req);
    for (const id of (req.body?.ids ?? []).slice(0, 500)) {
      await run('INSERT OR IGNORE INTO alert_reads (userId, alertId) VALUES (?, ?)', v.id, String(id));
    }
    return { ok: true };
  });
}

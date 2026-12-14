/* Helpers shared by the route files. */
import type { ProjectPermissions } from '../../../src/types/domain';
import { all, newId, one, run } from '../db';
import { HttpError } from '../auth';
import { accessTo, projectPermissions, type Viewer } from '../access';
import { loadProject } from '../serialize';

/**
 * Loads a project the viewer is allowed to touch.
 *   need = 'full'          → must be able to see it in full
 *   need = 'manage' etc.   → must have that permission
 * Confidential projects outside the team answer 404, as if they didn't exist.
 */
export async function projectFor(v: Viewer, id: string, need?: keyof ProjectPermissions | 'full') {
  const db = await loadProject(id);
  if (!db) throw new HttpError(404, 'projectNotFound');
  const access = accessTo(v, db);
  if (access === 'none') throw new HttpError(404, 'projectNotFound');
  const can = projectPermissions(v, db);
  if (need === 'full' && access !== 'full') throw new HttpError(403, 'forbidden');
  if (need && need !== 'full' && !can[need]) throw new HttpError(403, 'forbidden');
  return { db, can, access };
}

/**
 * When a SECRETARY makes a change, which of their directors was it for?
 * The one on the project's team (lead/deputy first), else the head of its
 * programme, else an executive. null for everyone else.
 */
async function behalfOf(actorId: string, projectId: string): Promise<string | null> {
  const actor = await one<{ role: string }>('SELECT role FROM users WHERE id = ?', actorId);
  if (actor?.role !== 'assistant') return null;
  const leaders = await all<{ id: string; role: string }>(
    'SELECT u.id, u.role FROM assistants a JOIN users u ON u.id = a.leaderId WHERE a.assistantId = ?',
    actorId,
  );
  const members = await all<{ userId: string; role: string }>('SELECT userId, role FROM memberships WHERE projectId = ?', projectId);
  const project = await one<{ programmeId: string }>('SELECT programmeId FROM projects WHERE id = ?', projectId);
  const heads = project
    ? (await all<{ userId: string }>('SELECT userId FROM programme_heads WHERE programmeId = ?', project.programmeId)).map((h) => h.userId)
    : [];
  const onTeam = (roles: string[]) => leaders.find((l) => members.some((m) => m.userId === l.id && roles.includes(m.role)));
  const pick =
    onTeam(['lead', 'deputy']) ?? onTeam(['member']) ?? leaders.find((l) => heads.includes(l.id)) ?? leaders.find((l) => l.role === 'executive') ?? leaders[0];
  return pick?.id ?? null;
}

/** Writes one line to the project's History (audit trail). */
export async function log(
  projectId: string,
  actorId: string,
  action: string,
  detail?: string,
  itemId?: string,
  targetId?: string,
): Promise<void> {
  await run(
    'INSERT INTO activity (id, projectId, itemId, actorId, at, action, detail, targetId, onBehalfOf) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    newId('act'), projectId, itemId, actorId, new Date().toISOString(), action, detail, targetId, await behalfOf(actorId, projectId),
  );
}

/** Small input checks: throw a 400 with a translation code when something is wrong. */
export function need(cond: unknown, code: string): asserts cond {
  if (!cond) throw new HttpError(400, code);
}

export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const str = (s: unknown, max = 2000) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

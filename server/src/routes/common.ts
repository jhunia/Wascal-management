/* Helpers shared by the route files. */
import type { ProjectPermissions } from '../../../src/types/domain';
import { newId, run } from '../db';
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
    'INSERT INTO activity (id, projectId, itemId, actorId, at, action, detail, targetId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    newId('act'), projectId, itemId, actorId, new Date().toISOString(), action, detail, targetId,
  );
}

/** Small input checks: throw a 400 with a translation code when something is wrong. */
export function need(cond: unknown, code: string): asserts cond {
  if (!cond) throw new HttpError(400, code);
}

export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const str = (s: unknown, max = 2000) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

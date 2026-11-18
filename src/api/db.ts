/* ==========================================================================
   FAKE DATABASE (in the browser).
   Starts from the mock data in src/mocks/. The first time anything about a
   project is changed (created, edited, status, team…), the whole project
   list is copied into localStorage and from then on that copy is used,
   so your changes survive a page refresh.

   Note: mock deadlines are written relative to "today". Once the list has
   been copied (after your first change), its dates stay fixed. Use
   Settings → "Reset demo data" to go back to fresh, relative dates.

   ⚠️ This whole file disappears when the real backend arrives.
   ========================================================================== */
import type { ActivityEntry, ProgressUpdate, Project } from '@/types/domain';
import { buildProjects } from '@/mocks/projects';
import { seedUpdates } from '@/mocks/updates';

const KEY = 'wascal-tracker:db:v2';

interface Persisted {
  projects: Project[] | null; // null = still using the fresh mock data
  updates: ProgressUpdate[]; // updates posted in the browser
  readAlerts: string[]; // ids of alerts marked as read
  activity: ActivityEntry[]; // history entries created in the browser
}

function load(): Persisted {
  const empty: Persisted = { projects: null, updates: [], readAlerts: [], activity: [] };
  try {
    localStorage.removeItem('wascal-tracker:db:v1'); // old prototype format
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty, ...(JSON.parse(raw) as Partial<Persisted>) };
  } catch {
    /* private mode / blocked storage: just start fresh */
  }
  return empty;
}

export const store = load();

export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

export function resetDemo(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Pretend network latency (ms). Set to 0 for instant. */
const LATENCY = 220;
/** Returns a copy of `value` after a short delay, like a real server would. */
export const wait = <T,>(value: T): Promise<T> =>
  new Promise((r) => setTimeout(() => r(structuredClone(value)), LATENCY));

/** Current list of all projects. */
export function projectsTable(): Project[] {
  return store.projects ?? buildProjects();
}

/** Change projects: gets a copy of the list, lets you modify it, then saves it. */
export function writeProjects<T>(change: (projects: Project[]) => T): T {
  const list = structuredClone(projectsTable());
  const result = change(list);
  store.projects = list;
  save();
  return result;
}

export function updatesTable(): ProgressUpdate[] {
  return [...store.updates, ...seedUpdates];
}

/** History entries: everything recorded in the browser + a "created" entry per project. */
export function activityTable(): ActivityEntry[] {
  const created: ActivityEntry[] = projectsTable()
    .filter((p) => !store.activity.some((a) => a.projectId === p.id && a.action === 'project_created'))
    .map((p) => ({
      id: `seed-${p.id}`,
      projectId: p.id,
      actorId: p.leadId,
      at: `${p.start}T09:00:00`,
      action: 'project_created',
      detail: p.code,
    }));
  return [...store.activity, ...created];
}

export function logActivity(entry: Omit<ActivityEntry, 'id' | 'at'>): void {
  store.activity.unshift({
    ...entry,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
  });
  save();
}

/** Simple unique id for new records. */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

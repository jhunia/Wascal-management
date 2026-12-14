/* ==========================================================================
   API FUNCTIONS: the ONLY way screens get or change data. Each one is a
   call to the server (server/src/routes). The server decides what each
   person may see and do; the browser just shows it.
   Changing functions (create project, status, team, items…) are in
   ./lifecycle.ts and re-exported here.
   ========================================================================== */
import type { Alert, DeadlineItem, Funder, Me, PastProject, Person, Programme, ProgressUpdate, Project } from '@/types/domain';
import { http } from './client';

export * from './lifecycle';

// ---- sign-in ------------------------------------------------------------
export const devLogin = (email: string, code?: string) => http<{ token: string; userId: string }>('/auth/dev-login', { method: 'POST', body: { email, code } });
/** Does sign-in need the demo access code (hosted demo)? */
export const getAuthOptions = () => http<{ demo: boolean; needsCode: boolean }>('/auth/options');
export const getDemoUsers = () => http<Person[]>('/auth/demo-users');
export const getMe = () => http<Me>('/me');

// ---- reference ----------------------------------------------------------
export const getPeople = () => http<Person[]>('/people');
export const getFunders = () => http<Funder[]>('/funders');
export const getProgrammes = () => http<Programme[]>('/programmes');

// ---- projects -----------------------------------------------------------
export const getProjects = () => http<Project[]>('/projects');
export const getProject = (id: string) => http<Project>(`/projects/${id}`);
// ---- past projects (archive) -----------------------------------------------
export const getPastProjects = () => http<PastProject[]>('/past-projects');
/** Form / spreadsheet values. funders = names (new names create a funder), dates YYYY or YYYY-MM-DD. */
export type PastInput = {
  id?: string; code: string; title: string; summary: string; programme: string; funders: string[]; start: string; end: string;
  budgetEUR: number | string; countries: string[]; partners: string[]; leadName: string; results: string;
  links: { label: string; url: string }[]; confidential: boolean;
  role: string; wascalShareEUR: number | string; grantNumber: string; kind: string;
};
export const savePastProject = (input: PastInput) => http<{ id: string }>('/past-projects', { method: 'POST', body: input });
export const deletePastProject = (id: string) => http<void>(`/past-projects/${id}`, { method: 'DELETE' });
export interface ImportResult {
  rows: { n: number; title: string; errors: string[]; warnings: string[] }[];
  errors: number;
  imported: number;
}
export const importPastProjects = (rows: Record<string, string>[], commit: boolean) =>
  http<ImportResult>('/past-projects/import', { method: 'POST', body: { rows, commit } });

/** Every dated item: full detail from my projects, date + title from others (limited). */
export const getDeadlines = () => http<DeadlineItem[]>('/deadlines');

// ---- updates ------------------------------------------------------------
export const getUpdates = (projectId?: string) => http<ProgressUpdate[]>(`/updates${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`);

export interface NewUpdate {
  projectId: string;
  summary: string;
  blockers?: string;
  nextSteps?: string;
  deliverableId?: string;
  /** only managers may send this (server refuses otherwise) */
  newProgress?: number;
}
export const postUpdate = (input: NewUpdate) => http<{ id: string }>('/updates', { method: 'POST', body: input });

// ---- alerts -------------------------------------------------------------
export const getAlerts = () => http<Alert[]>('/alerts');
export const markAlertsRead = (ids: string[]) => http<void>('/alerts/read', { method: 'POST', body: { ids } });

// ---- admin & dev --------------------------------------------------------
export const updateUser = (id: string, patch: { role?: string; active?: boolean }) => http<void>(`/users/${id}`, { method: 'PATCH', body: patch });
export const setAssists = (userId: string, leaderIds: string[]) => http<void>(`/users/${userId}/assists`, { method: 'PUT', body: { leaderIds } });
export const setProgrammeHeads = (programmeId: string, userIds: string[]) => http<void>(`/programmes/${programmeId}/heads`, { method: 'PUT', body: { userIds } });
export const resetDemoData = () => http<void>('/dev/reset', { method: 'POST' });

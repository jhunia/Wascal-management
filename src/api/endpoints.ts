/* ==========================================================================
   API FUNCTIONS: the ONLY way screens get or change data. Each one is a
   call to the server (server/src/routes). The server decides what each
   person may see and do; the browser just shows it.
   Changing functions (create project, status, team, items…) are in
   ./lifecycle.ts and re-exported here.
   ========================================================================== */
import type { Alert, DeadlineItem, Funder, Me, Person, Programme, ProgressUpdate, Project, ProjectRequest } from '@/types/domain';
import { http } from './client';

export * from './lifecycle';

// ---- sign-in ------------------------------------------------------------
export const devLogin = (email: string) => http<{ token: string; userId: string }>('/auth/dev-login', { method: 'POST', body: { email } });
export const getDemoUsers = () => http<Person[]>('/auth/demo-users');
export const getMe = () => http<Me>('/me');

// ---- reference ----------------------------------------------------------
export const getPeople = () => http<Person[]>('/people');
export const getFunders = () => http<Funder[]>('/funders');
export const getProgrammes = () => http<Programme[]>('/programmes');

// ---- projects -----------------------------------------------------------
export const getProjects = () => http<Project[]>('/projects');
export const getProject = (id: string) => http<Project>(`/projects/${id}`);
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

// ---- project requests ---------------------------------------------------
export const getRequests = () => http<ProjectRequest[]>('/requests');
export interface NewRequest {
  title: string;
  description: string;
  reason: string;
  programmeId?: string;
  proposedLeadId?: string;
  countries: string[];
  expectedStart?: string;
}
export const createRequest = (r: NewRequest) => http<{ id: string }>('/requests', { method: 'POST', body: r });
export const declineRequest = (id: string, note: string) => http<void>(`/requests/${id}/decline`, { method: 'POST', body: { note } });
export const withdrawRequest = (id: string) => http<void>(`/requests/${id}`, { method: 'DELETE' });

// ---- admin & dev --------------------------------------------------------
export const updateUser = (id: string, patch: { role?: string; active?: boolean }) => http<void>(`/users/${id}`, { method: 'PATCH', body: patch });
export const setProgrammeHeads = (programmeId: string, userIds: string[]) => http<void>(`/programmes/${programmeId}/heads`, { method: 'PUT', body: { userIds } });
export const resetDemoData = () => http<void>('/dev/reset', { method: 'POST' });

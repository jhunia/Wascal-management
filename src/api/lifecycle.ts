/* ==========================================================================
   PROJECT LIFECYCLE API: creating and changing projects. Each function is one
   call to the server (server/src/routes/write.ts), which checks permissions
   and records History. The person doing it is whoever is signed in.
     • createProject / updateProject / setConfidential
     • setProjectStatus                    on hold / cancel / close / resume
     • addMember / setMemberRole / removeMember / setLead
     • saveWorkPackage / deleteWorkPackage
     • saveItem / deleteItem / setItemStatus / extendDeadline
     • addEvidence / removeEvidence / getActivity
   ========================================================================== */
import type { ActivityEntry, Deliverable, ItemStatus, Project, ProjectStatus, ReportObligation, WorkPackage } from '@/types/domain';
import { ApiError, http } from './client';

/** Server errors arrive as ApiError with a `code` (translated under errors.*). */
export { ApiError as LifecycleError };

export interface NewProjectInput {
  code: string;
  title: string;
  summary: string;
  programmeId: string;
  /** funder NAMES as typed; new names create a funder */
  funders: string[];
  leadId: string;
  deputyIds: string[];
  teamIds: string[];
  countries: Project['countries'];
  partners: string[];
  start: string;
  end: string;
  budgetEUR: number;
  confidential: boolean;
  workPackages: (Omit<WorkPackage, 'id'> & { tempId: string })[];
  deliverables: (Omit<Deliverable, 'id' | 'workPackageId' | 'status' | 'progress'> & { wpTempId: string })[];
  reports: Omit<ReportObligation, 'id' | 'status'>[];
}
export const createProject = (input: NewProjectInput) => http<{ id: string }>('/projects', { method: 'POST', body: input });

/** Fields "Edit details" may change. `funders` = names. spentEUR needs finance/executive. */
export interface ProjectDetails {
  title: string;
  summary: string;
  programmeId: string;
  funders: string[];
  countries: Project['countries'];
  partners: string[];
  start: string;
  end: string;
  budgetEUR: number;
  spentEUR: number;
}
export const updateProject = (id: string, patch: Partial<ProjectDetails>) => http<void>(`/projects/${id}`, { method: 'PATCH', body: patch });
export const updateSpending = (id: string, s: { amountEUR: number; asOf: string; note?: string }) =>
  http<void>(`/projects/${id}/spending`, { method: 'POST', body: s });
export const setConfidential = (id: string, confidential: boolean) => http<void>(`/projects/${id}/confidential`, { method: 'POST', body: { confidential } });
export const setProjectStatus = (id: string, status: ProjectStatus, reason: string) => http<void>(`/projects/${id}/status`, { method: 'POST', body: { status, reason } });

// ---- team ---------------------------------------------------------------
export const addMember = (projectId: string, personId: string, role: 'member' | 'deputy' = 'member') =>
  http<void>(`/projects/${projectId}/members`, { method: 'POST', body: { personId, role } });
export const setMemberRole = (projectId: string, personId: string, role: 'member' | 'deputy') =>
  http<void>(`/projects/${projectId}/members/${personId}`, { method: 'PUT', body: { role } });
export const removeMember = (projectId: string, personId: string, reassignTo: string) =>
  http<{ moved: number }>(`/projects/${projectId}/members/${personId}?reassignTo=${encodeURIComponent(reassignTo)}`, { method: 'DELETE' });
export const setLead = (projectId: string, personId: string) => http<void>(`/projects/${projectId}/lead`, { method: 'POST', body: { personId } });

// ---- plan ---------------------------------------------------------------
export const saveWorkPackage = (projectId: string, wp: Omit<WorkPackage, 'id'> & { id?: string }) =>
  http<{ id: string }>(`/projects/${projectId}/work-packages`, { method: 'POST', body: wp });
export const deleteWorkPackage = (projectId: string, wpId: string, moveTo: string) =>
  http<void>(`/projects/${projectId}/work-packages/${wpId}?moveTo=${encodeURIComponent(moveTo)}`, { method: 'DELETE' });

export type DeliverableInput = Pick<Deliverable, 'code' | 'title' | 'type' | 'workPackageId' | 'ownerId' | 'due' | 'isMilestone'>;
export type ReportInput = Pick<ReportObligation, 'title' | 'kind' | 'ownerId' | 'due'>;
/** Creates (no itemId) or edits an item. Editing never changes the due date (use extendDeadline). */
export const saveItem = (
  projectId: string,
  input: ({ itemType: 'deliverable' } & DeliverableInput) | ({ itemType: 'report' } & ReportInput),
  itemId?: string,
) => http<{ id: string }>(`/projects/${projectId}/items`, { method: 'POST', body: { ...input, itemId } });
export const deleteItem = (projectId: string, itemId: string) => http<void>(`/projects/${projectId}/items/${itemId}`, { method: 'DELETE' });
export const setItemStatus = (projectId: string, itemId: string, status: ItemStatus, note = '') =>
  http<void>(`/projects/${projectId}/items/${itemId}/status`, { method: 'POST', body: { status, note } });
export const extendDeadline = (projectId: string, itemId: string, newDue: string, reason: string, funderRef = '') =>
  http<void>(`/projects/${projectId}/items/${itemId}/extend`, { method: 'POST', body: { newDue, reason, funderRef } });
/** Owner (not a manager) asks the lead/deputy to move a due date. */
export const requestDue = (projectId: string, itemId: string, newDue: string, reason: string) =>
  http<void>(`/projects/${projectId}/items/${itemId}/due-request`, { method: 'POST', body: { newDue, reason } });
/** Lead/deputy approves or declines a due-date request. */
export const answerDueRequest = (projectId: string, requestId: string, approve: boolean, note = '') =>
  http<void>(`/projects/${projectId}/due-requests/${requestId}`, { method: 'POST', body: { approve, note } });
export const addEvidence = (projectId: string, itemId: string, ev: { label: string; url: string }) =>
  http<void>(`/projects/${projectId}/items/${itemId}/evidence`, { method: 'POST', body: ev });
export const removeEvidence = (projectId: string, itemId: string, evidenceId: string) =>
  http<void>(`/projects/${projectId}/items/${itemId}/evidence/${evidenceId}`, { method: 'DELETE' });

export const getActivity = (projectId: string) => http<ActivityEntry[]>(`/projects/${projectId}/activity`);

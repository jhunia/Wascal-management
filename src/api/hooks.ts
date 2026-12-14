/* ==========================================================================
   DATA HOOKS: what screens actually call, e.g. `const { data } = useProjects()`.
   Built on TanStack Query, which handles loading states, caching and
   refreshing for us. Docs: https://tanstack.com/query/latest

   Each hook has a `queryKey`, the cache label. After a change (mutation)
   we refresh everything so every screen shows the new state.
   ========================================================================== */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ItemStatus, ProjectStatus } from '@/types/domain';
import * as api from './endpoints';
import { ApiError } from './client';
import { useAuth } from '@/auth/AuthContext';

export const keys = {
  people: ['people'] as const,
  funders: ['funders'] as const,
  programmes: ['programmes'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  deadlines: ['deadlines'] as const,
  updates: (projectId?: string) => ['updates', projectId ?? 'all'] as const,
  alerts: ['alerts'] as const,
  past: ['past-projects'] as const,
};

export const usePeople = () => useQuery({ queryKey: keys.people, queryFn: api.getPeople, staleTime: 60_000 });
export const useFunders = () => useQuery({ queryKey: keys.funders, queryFn: api.getFunders, staleTime: 60_000 });
export const useProgrammes = () => useQuery({ queryKey: keys.programmes, queryFn: api.getProgrammes, staleTime: 60_000 });
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.getProjects });
export const useProject = (id: string) => useQuery({ queryKey: keys.project(id), queryFn: () => api.getProject(id), retry: false });
export const useDeadlines = () => useQuery({ queryKey: keys.deadlines, queryFn: api.getDeadlines });
export const usePastProjects = () => useQuery({ queryKey: keys.past, queryFn: api.getPastProjects });
export const useUpdates = (projectId?: string) => useQuery({ queryKey: keys.updates(projectId), queryFn: () => api.getUpdates(projectId) });

export function useAlerts() {
  const { user } = useAuth();
  return useQuery({ queryKey: keys.alerts, queryFn: api.getAlerts, enabled: !!user, refetchInterval: 60_000 });
}

export function usePostUpdate() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.postUpdate, onSuccess: () => qc.invalidateQueries() });
}

export function useMarkAlertsRead() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.markAlertsRead, onSuccess: () => qc.invalidateQueries({ queryKey: keys.alerts }) });
}

/** Lookup helpers built from the cached reference lists. */
export function useLookup() {
  const people = usePeople().data ?? [];
  const funders = useFunders().data ?? [];
  const programmes = useProgrammes().data ?? [];
  return {
    person: (id: string) => people.find((p) => p.id === id),
    funder: (id: string) => funders.find((f) => f.id === id),
    programme: (id: string) => programmes.find((p) => p.id === id),
    people: people.filter((p) => p.active !== false),
    funders,
    programmes,
  };
}

// ---------------------------------------------------------------------------
// ACTIONS that change data
//   const life = useLifecycle();
//   await life.setProjectStatus(projectId, 'on_hold', 'Funding delayed');
// The server records who did it (the signed-in person) in the History tab.
// Every screen refreshes afterwards.
// ---------------------------------------------------------------------------
export function useLifecycle() {
  const qc = useQueryClient();
  const run = async <T,>(p: Promise<T>): Promise<T> => {
    const r = await p;
    await qc.invalidateQueries();
    return r;
  };
  return {
    createProject: (input: api.NewProjectInput) => run(api.createProject(input)),
    updateProject: (id: string, patch: Partial<api.ProjectDetails>) => run(api.updateProject(id, patch)),
    updateSpending: (id: string, s: { amountEUR: number; asOf: string; note?: string; budgetEUR?: number }) => run(api.updateSpending(id, s)),
    savePastProject: (input: api.PastInput) => run(api.savePastProject(input)),
    deletePastProject: (id: string) => run(api.deletePastProject(id)),
    importPastProjects: (rows: Record<string, string>[], commit: boolean) => (commit ? run(api.importPastProjects(rows, true)) : api.importPastProjects(rows, false)),
    setConfidential: (id: string, on: boolean) => run(api.setConfidential(id, on)),
    setProjectStatus: (id: string, status: ProjectStatus, reason: string) => run(api.setProjectStatus(id, status, reason)),
    addMember: (projectId: string, personId: string, role?: 'member' | 'deputy') => run(api.addMember(projectId, personId, role)),
    setMemberRole: (projectId: string, personId: string, role: 'member' | 'deputy') => run(api.setMemberRole(projectId, personId, role)),
    removeMember: (projectId: string, personId: string, reassignTo: string) => run(api.removeMember(projectId, personId, reassignTo)),
    setLead: (projectId: string, personId: string) => run(api.setLead(projectId, personId)),
    saveWorkPackage: (projectId: string, wp: Parameters<typeof api.saveWorkPackage>[1]) => run(api.saveWorkPackage(projectId, wp)),
    deleteWorkPackage: (projectId: string, wpId: string, moveTo: string) => run(api.deleteWorkPackage(projectId, wpId, moveTo)),
    saveItem: (projectId: string, input: Parameters<typeof api.saveItem>[1], itemId?: string) => run(api.saveItem(projectId, input, itemId)),
    deleteItem: (projectId: string, itemId: string) => run(api.deleteItem(projectId, itemId)),
    setItemStatus: (projectId: string, itemId: string, status: ItemStatus, note?: string) => run(api.setItemStatus(projectId, itemId, status, note)),
    extendDeadline: (projectId: string, itemId: string, newDue: string, reason: string, funderRef?: string) =>
      run(api.extendDeadline(projectId, itemId, newDue, reason, funderRef)),
    requestDue: (projectId: string, itemId: string, newDue: string, reason: string) => run(api.requestDue(projectId, itemId, newDue, reason)),
    answerDueRequest: (projectId: string, requestId: string, approve: boolean, note?: string) => run(api.answerDueRequest(projectId, requestId, approve, note)),
    addEvidence: (projectId: string, itemId: string, ev: { label: string; url: string }) => run(api.addEvidence(projectId, itemId, ev)),
    removeEvidence: (projectId: string, itemId: string, evidenceId: string) => run(api.removeEvidence(projectId, itemId, evidenceId)),
    updateUser: (id: string, patch: { role?: string; active?: boolean }) => run(api.updateUser(id, patch)),
    setProgrammeHeads: (programmeId: string, userIds: string[]) => run(api.setProgrammeHeads(programmeId, userIds)),
    setAssists: (userId: string, leaderIds: string[]) => run(api.setAssists(userId, leaderIds)),
  };
}

export const useActivity = (projectId: string, enabled = true) =>
  useQuery({ queryKey: ['activity', projectId], queryFn: () => api.getActivity(projectId), enabled });

/**
 * Small helper for forms: tracks "saving…" and turns server errors into readable text.
 *   const { busy, error, go } = useBusy();
 *   <Button disabled={busy} onClick={() => go(() => life.deleteItem(...), onClose)} />
 */
export function useBusy() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (action: () => Promise<unknown>, onDone?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone?.();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'generic';
      setError(t(`errors.${code}`, { defaultValue: t('errors.generic') }));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, go };
}

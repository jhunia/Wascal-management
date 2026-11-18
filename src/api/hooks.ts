/* ==========================================================================
   DATA HOOKS: what screens actually call, e.g. `const { data } = useProjects()`.
   Built on TanStack Query, which handles loading states, caching and
   refreshing for us. Docs: https://tanstack.com/query/latest

   Each hook has a `queryKey`, the cache label. After a change (mutation)
   we "invalidate" the related keys so screens refetch fresh data.
   ========================================================================== */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ItemStatus, ProjectStatus } from '@/types/domain';
import * as api from './endpoints';
import { useAuth } from '@/auth/AuthContext';

export const keys = {
  people: ['people'] as const,
  funders: ['funders'] as const,
  programmes: ['programmes'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  deadlines: ['deadlines'] as const,
  updates: (projectId?: string) => ['updates', projectId ?? 'all'] as const,
  alerts: (userId: string) => ['alerts', userId] as const,
};

export const usePeople = () => useQuery({ queryKey: keys.people, queryFn: api.getPeople, staleTime: Infinity });
export const useFunders = () => useQuery({ queryKey: keys.funders, queryFn: api.getFunders, staleTime: Infinity });
export const useProgrammes = () => useQuery({ queryKey: keys.programmes, queryFn: api.getProgrammes, staleTime: Infinity });
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: api.getProjects });
export const useProject = (id: string) => useQuery({ queryKey: keys.project(id), queryFn: () => api.getProject(id) });
export const useDeadlines = () => useQuery({ queryKey: keys.deadlines, queryFn: api.getDeadlines });
export const useUpdates = (projectId?: string) =>
  useQuery({ queryKey: keys.updates(projectId), queryFn: () => api.getUpdates(projectId) });

export function useAlerts() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.alerts(user?.id ?? 'anon'),
    queryFn: () => api.getAlerts(user!),
    enabled: !!user,
  });
}

export function usePostUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.postUpdate,
    onSuccess: () => {
      // Anything that might show progress or updates needs a refresh.
      qc.invalidateQueries({ queryKey: ['updates'] });
      qc.invalidateQueries({ queryKey: keys.projects });
      qc.invalidateQueries({ queryKey: keys.deadlines });
      qc.invalidateQueries({ queryKey: ['alerts'] });
    },
  });
}

export function useMarkAlertsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.markAlertsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  });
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
    people,
    funders,
    programmes,
  };
}

// ---------------------------------------------------------------------------
// PROJECT LIFECYCLE ACTIONS
//   const life = useLifecycle();
//   await life.setProjectStatus(projectId, 'on_hold', 'Funding delayed');
// Each action is done "as" the signed-in user (recorded in the History tab)
// and refreshes every screen afterwards.
// ---------------------------------------------------------------------------
export function useLifecycle() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const me = user?.id ?? '';
  const run = async <T,>(p: Promise<T>): Promise<T> => {
    const r = await p;
    await qc.invalidateQueries();
    return r;
  };
  return {
    createProject: (input: api.NewProjectInput) => run(api.createProject(input, me)),
    updateProject: (id: string, patch: Partial<api.ProjectDetails>) => run(api.updateProject(id, patch, me)),
    setProjectStatus: (id: string, status: ProjectStatus, reason: string) => run(api.setProjectStatus(id, status, reason, me)),
    addMember: (projectId: string, personId: string) => run(api.addMember(projectId, personId, me)),
    removeMember: (projectId: string, personId: string, reassignTo: string) => run(api.removeMember(projectId, personId, reassignTo, me)),
    setLead: (projectId: string, personId: string) => run(api.setLead(projectId, personId, me)),
    saveWorkPackage: (projectId: string, wp: Parameters<typeof api.saveWorkPackage>[1]) => run(api.saveWorkPackage(projectId, wp, me)),
    deleteWorkPackage: (projectId: string, wpId: string, moveTo: string) => run(api.deleteWorkPackage(projectId, wpId, moveTo, me)),
    saveItem: (projectId: string, input: Parameters<typeof api.saveItem>[1], itemId?: string) => run(api.saveItem(projectId, input, me, itemId)),
    deleteItem: (projectId: string, itemId: string) => run(api.deleteItem(projectId, itemId, me)),
    setItemStatus: (projectId: string, itemId: string, status: ItemStatus, note?: string) => run(api.setItemStatus(projectId, itemId, status, me, note)),
    extendDeadline: (projectId: string, itemId: string, newDue: string, reason: string) => run(api.extendDeadline(projectId, itemId, newDue, reason, me)),
    addEvidence: (projectId: string, itemId: string, ev: { label: string; url: string }) => run(api.addEvidence(projectId, itemId, ev, me)),
    removeEvidence: (projectId: string, itemId: string, evidenceId: string) => run(api.removeEvidence(projectId, itemId, evidenceId, me)),
  };
}

export const useActivity = (projectId: string) =>
  useQuery({ queryKey: ['activity', projectId], queryFn: () => api.getActivity(projectId) });

/**
 * Small helper for forms: tracks "saving…" and turns errors into readable text.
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
      const code = e instanceof api.LifecycleError ? e.code : 'generic';
      setError(t(`errors.${code}`));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, go };
}

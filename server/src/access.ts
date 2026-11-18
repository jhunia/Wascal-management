/* ==========================================================================
   ACCESS RULES: who may SEE and DO what. The single source of truth.
   Every API route asks these functions before reading or changing data,
   and the results are sent to the browser (project.can / me.can) so the
   screens show the right buttons. To change a rule, change it HERE.

   SEEING A PROJECT  (accessTo)
     full     on the team (lead / deputy / member)
              OR an executive (non-confidential projects)
              OR a programme head of the project's programme (non-confidential)
     limited  everyone else at WASCAL: general information + the project's
              calendar (dates and titles). No progress, health, budget, team,
              updates or history.
     none     CONFIDENTIAL projects for anyone not on the team
              (not even listed; the API answers "not found").

   DOING THINGS ON A PROJECT  (projectPermissions)
     manage           lead, deputy, overseers (executive / head of programme):
                      edit details & plan, team, due dates, sign off OTHERS' work,
                      put on hold / resume / start closing
     changeLifecycle  overseers only: cancel, close, reinstate
     deleteItems      overseers only (leads cancel items instead)
     setProgress      managers only. Team members write updates; they do not move %
     postUpdate       team members + overseers, while the project is live
     editSpent        finance on the team, executives
     setConfidential  lead + overseers
   Nobody signs off their own work (enforced in routes/lifecycle.ts).

   GENERAL  (userPermissions)
     createProject / reviewRequests   executives + programme heads
     manageUsers                      admins (admins don't get project access by role)
   ========================================================================== */
import type { Access, ProjectPermissions, ProjectRole, Role, UserPermissions } from '../../src/types/domain';

export interface Viewer {
  id: string;
  role: Role;
  /** programme ids this person heads */
  headOf: string[];
}

export interface ProjectCore {
  programmeId: string;
  confidential: boolean;
  status: string;
  members: { userId: string; role: string }[];
}

export function projectRoleOf(v: Viewer, p: ProjectCore): ProjectRole | undefined {
  return p.members.find((m) => m.userId === v.id)?.role as ProjectRole | undefined;
}

/** Executive, or head of this project's programme. */
export function oversees(v: Viewer, p: ProjectCore): boolean {
  return v.role === 'executive' || (v.role === 'programme_head' && v.headOf.includes(p.programmeId));
}

export function accessTo(v: Viewer, p: ProjectCore): Access | 'none' {
  if (projectRoleOf(v, p)) return 'full';
  if (p.confidential) return 'none';
  if (oversees(v, p)) return 'full';
  return 'limited';
}

const LIVE = new Set(['planned', 'active', 'closing']);

export function projectPermissions(v: Viewer, p: ProjectCore): ProjectPermissions {
  const access = accessTo(v, p);
  const role = projectRoleOf(v, p);
  const over = access === 'full' && oversees(v, p);
  const manage = role === 'lead' || role === 'deputy' || over;
  const live = LIVE.has(p.status);
  return {
    manage,
    postUpdate: live && (!!role || over),
    setProgress: manage,
    changeLifecycle: over,
    deleteItems: over,
    editSpent: (v.role === 'finance' && !!role) || (v.role === 'executive' && access === 'full'),
    seeBudget: access === 'full' && (manage || v.role === 'finance'),
    setConfidential: over || role === 'lead',
  };
}

export function userPermissions(v: Viewer): UserPermissions {
  const leader = v.role === 'executive' || v.role === 'programme_head';
  return {
    createProject: leader,
    reviewRequests: leader,
    manageUsers: v.role === 'admin',
    seePortfolio: leader || v.role === 'admin',
  };
}

/** Status changes that need an overseer (cancel, close, or bring back from those). */
export function needsOverseerFor(from: string, to: string): boolean {
  return to === 'cancelled' || to === 'closed' || from === 'cancelled' || from === 'closed';
}

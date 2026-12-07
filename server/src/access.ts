/* ==========================================================================
   ACCESS RULES: who may SEE and DO what. The single source of truth.
   Every API route asks these functions before reading or changing data,
   and the results are sent to the browser (project.can / me.can) so the
   screens show the right buttons. To change a rule, change it HERE.

   THE IDEA ("Option B": built for leadership, fed by project teams)
     - LEADERSHIP (executives + programme heads) watch everything: they see
       every non-confidential project in full and get the alerts.
     - PROJECT TEAMS (lead, deputy, members: usually the coordinators) keep
       their own projects up to date.
     - No approval chains for finishing work: when the person responsible
       marks it done, it is done. The one exception is moving a due date:
       an owner who isn't a manager ASKS, and the lead/deputy approves.
     - FINANCE (the grants & finance team) keeps "spent so far" up to date on
       every non-confidential project, so they see those projects in full.

   SEEING A PROJECT  (accessTo)
     full     on the team (lead / deputy / member)
              OR leadership (executive / programme head), non-confidential
              OR finance staff, non-confidential
     limited  everyone else at WASCAL: general information + the project's
              calendar (dates and titles). No progress, health, budget, team,
              updates or history.
     none     CONFIDENTIAL projects for anyone not on the team
              (not even listed; the API answers "not found").

   DOING THINGS ON A PROJECT  (projectPermissions)
     manage           lead, deputy, executives, head of THIS project's programme:
                      edit details & plan, team, due dates, put on hold / resume,
                      approve or decline due-date requests
     changeLifecycle  executives + head of this programme: cancel, close, reinstate
     deleteItems      same as changeLifecycle (leads cancel items instead)
     setProgress      managers only. Team members write updates; they do not move %
     postUpdate       team members + managers, while the project is live
     editSpent        finance staff (any project they see in full), executives
     seeBudget        managers, finance staff, leadership
     setConfidential  lead + executives + head of this programme
   Finishing work: the item's owner or a manager marks it done (no sign-off step).

   GENERAL  (userPermissions)
     createProject   executives + programme heads
     manageUsers     admins (admins don't get project access by role)
     seePortfolio    leadership only (the Overview dashboard). Admins (ICT)
                     get no project content, so no Overview either
     manageArchive   leadership + finance: add / edit / import PAST projects

   PAST PROJECTS (archive, routes/archive.ts)
     everyone signed in sees them (title, funders, years, lead, results…)
     budgets, WASCAL's share, grant numbers: leadership + finance only
     confidential ones: leadership + finance only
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

/** Leadership: executives and programme heads. They see every (non-confidential) project. */
export function isLeadership(v: Viewer): boolean {
  return v.role === 'executive' || v.role === 'programme_head';
}

/** Executive, or head of this project's programme: may manage it without being on the team. */
export function oversees(v: Viewer, p: ProjectCore): boolean {
  return v.role === 'executive' || (v.role === 'programme_head' && v.headOf.includes(p.programmeId));
}

export function accessTo(v: Viewer, p: ProjectCore): Access | 'none' {
  if (projectRoleOf(v, p)) return 'full';
  if (p.confidential) return 'none';
  if (isLeadership(v) || v.role === 'finance') return 'full';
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
    editSpent: access === 'full' && (v.role === 'finance' || v.role === 'executive'),
    seeBudget: access === 'full' && (manage || v.role === 'finance' || isLeadership(v)),
    setConfidential: over || role === 'lead',
  };
}

export function userPermissions(v: Viewer): UserPermissions {
  const leader = isLeadership(v);
  return {
    createProject: leader,
    manageUsers: v.role === 'admin',
    seePortfolio: leader,
    manageArchive: leader || v.role === 'finance',
  };
}

/** Status changes that need an overseer (cancel, close, or bring back from those). */
export function needsOverseerFor(from: string, to: string): boolean {
  return to === 'cancelled' || to === 'closed' || from === 'cancelled' || from === 'closed';
}

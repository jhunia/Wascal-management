/* ==========================================================================
   ACCESS RULES: who may SEE and DO what. The single source of truth.
   Every API route asks these functions before reading or changing data,
   and the results are sent to the browser (project.can / me.can) so the
   screens show the right buttons. To change a rule, change it HERE.

   THE IDEA: a tool for WASCAL's TOP ADMINISTRATION
     - LEADERSHIP (executives + programme heads) watch everything: they see
       every non-confidential project in full and get the alerts.
     - SECRETARIES (role 'assistant') keep it up to date ON BEHALF of the
       director(s) they work for (table `assistants`). They see and update
       what their director can; DECISIONS stay with the director (close,
       cancel, delete, confidential). History records
       "Grace, for Prof. Sawadogo".
     - PROJECT LEADS and DEPUTIES may update their own projects themselves.
     - MONEY comes from one place: only FINANCE changes the budget amount
       and "spent so far". Everyone else who may see money only reads it.
     - EXECUTIVES see everything and take the DECISIONS (status, close,
       cancel, delete, confidential); they don't edit project details.
     - Everyone else does NOT sign in. They appear only as names: the person
       responsible for a deadline (canSignIn below).
     - No approval chains for finishing work: when the responsible person (or
       whoever updates for them) marks it done, it is done.

   WHO CAN SIGN IN  (canSignIn, used by server/src/auth.ts)
     admin, executive, programme head, finance, assistant (secretary)
     + any staff member who is lead or deputy of a live project

   SEEING A PROJECT  (accessTo)
     full     on the team (lead / deputy / member)
              OR leadership (executive / programme head), non-confidential
              OR finance staff, non-confidential
              OR a secretary whose director sees it in full
     limited  everyone else signed in: general information + the project's
              calendar (dates and titles). No progress, health, budget, team,
              updates or history.
     none     CONFIDENTIAL projects for anyone not on the team
              (not even listed; the API answers "not found"). A secretary
              sees one only if their director is on its team.

   DOING THINGS ON A PROJECT  (projectPermissions)
     manage           DETAILS: lead, deputy, head of THIS project's programme,
                      and their secretaries: edit details & plan, team, due dates,
                      put on hold / resume, approve or decline due-date requests
     update           MONTHLY UPDATING: managers, plus the secretaries of any
                      director who oversees the project (an executive: all
                      projects they see in full). Item statuses, progress %,
                      evidence links. (Owners always work on their own items.)
     changeLifecycle  executives + head of this programme: any status change,
                      including cancel, close, reinstate
     deleteItems      same as changeLifecycle (leads cancel items instead)
     setProgress      = update. Team members write updates; they do not move %
     postUpdate       team members, managers, overseers and secretaries, while live
     editSpent        MONEY (budget amount + spent so far): finance staff only
     seeBudget        managers, finance staff, leadership (+ their secretaries)
     setConfidential  lead + executives + head of this programme
                      (turning it on adds them to the team if needed, so they keep seeing it)
     Secretaries never get changeLifecycle, deleteItems, editSpent, setConfidential.

   GENERAL  (userPermissions)
     createProject   executives + programme heads (+ their secretaries)
     manageUsers     admins (admins don't get project access by role)
     seePortfolio    leadership (+ their secretaries): the Overview dashboard
     manageArchive   leadership + finance (+ their secretaries): PAST projects

   PAST PROJECTS (archive, routes/archive.ts)
     everyone signed in sees them (title, funders, years, lead, results…)
     budgets, WASCAL's share, grant numbers, confidential ones:
     leadership + finance (+ their secretaries) only (seesMoney)
   ========================================================================== */
import type { Access, ProjectPermissions, ProjectRole, Role, UserPermissions } from '../../src/types/domain';

export interface Viewer {
  id: string;
  role: Role;
  /** programme ids this person heads */
  headOf: string[];
  /** secretaries only: the people they work for (each as a Viewer) */
  for?: Viewer[];
}

/** Roles that always sign in; staff only when they lead or deputise a live project. */
export const SIGN_IN_ROLES: Role[] = ['admin', 'executive', 'programme_head', 'finance', 'assistant'];

const isAssistant = (v: Viewer) => v.role === 'assistant';
/** A secretary's directors (or nobody, for everyone else). */
const leadersOf = (v: Viewer): Viewer[] => (isAssistant(v) ? (v.for ?? []).filter((l) => !isAssistant(l)) : []);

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
  if (isAssistant(v)) {
    // the best view any of their directors has
    const views = leadersOf(v).map((l) => accessTo(l, p));
    if (projectRoleOf(v, p) || views.includes('full')) return 'full';
    return views.includes('limited') || !p.confidential ? 'limited' : 'none';
  }
  if (projectRoleOf(v, p)) return 'full';
  if (p.confidential) return 'none';
  if (isLeadership(v) || v.role === 'finance') return 'full';
  return 'limited';
}

const LIVE = new Set(['planned', 'active', 'closing']);

export function projectPermissions(v: Viewer, p: ProjectCore): ProjectPermissions {
  const live = LIVE.has(p.status);
  if (isAssistant(v)) {
    // details: as their directors; monthly updating: on every project a director of
    // theirs oversees or works on; never the decisions or the money
    const leaders = leadersOf(v);
    const all = leaders.map((l) => projectPermissions(l, p));
    const any = (k: keyof ProjectPermissions) => all.some((c) => c[k]);
    const update = any('manage') || leaders.some((l) => accessTo(l, p) === 'full' && (oversees(l, p) || !!projectRoleOf(l, p)));
    return {
      manage: any('manage'),
      update,
      postUpdate: live && update,
      setProgress: update,
      seeBudget: any('seeBudget'),
      changeLifecycle: false,
      deleteItems: false,
      editSpent: false,
      setConfidential: false,
    };
  }
  const access = accessTo(v, p);
  const role = projectRoleOf(v, p);
  const over = access === 'full' && oversees(v, p);
  const headHere = over && v.role === 'programme_head';
  const manage = role === 'lead' || role === 'deputy' || headHere;
  return {
    manage,
    update: manage,
    postUpdate: live && (!!role || over),
    setProgress: manage,
    changeLifecycle: over,
    deleteItems: over,
    editSpent: access === 'full' && v.role === 'finance',
    seeBudget: access === 'full' && (manage || v.role === 'finance' || isLeadership(v)),
    setConfidential: over || role === 'lead',
  };
}

export function userPermissions(v: Viewer): UserPermissions {
  if (isAssistant(v)) {
    const all = leadersOf(v).map(userPermissions);
    return {
      createProject: all.some((c) => c.createProject),
      manageUsers: false,
      seePortfolio: all.some((c) => c.seePortfolio),
      manageArchive: all.some((c) => c.manageArchive),
    };
  }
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

/** May see budgets, WASCAL's share and grant numbers of PAST projects (and confidential ones). */
export function seesMoney(v: Viewer): boolean {
  if (isAssistant(v)) return leadersOf(v).some(seesMoney);
  return isLeadership(v) || v.role === 'finance';
}

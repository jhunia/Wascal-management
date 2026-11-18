/* ==========================================================================
   PERMISSIONS: who may do what. Every button that changes something asks
   one of these functions first, so the rules live in ONE place.

   ⚠️ In the browser this only hides buttons. The real backend must check
   the same rules on every request (see README §11).
   ========================================================================== */
import type { Person, Project } from '@/types/domain';

/** Roles that oversee many projects. */
const OVERSIGHT = new Set(['admin', 'executive', 'programme_head']);

/** Can create new projects: admins, executives, programme heads. */
export function canCreateProject(user: Person): boolean {
  return OVERSIGHT.has(user.role);
}

/**
 * Can manage a project: edit details and plan, change its status, change the
 * team, extend deadlines, sign off deliverables.
 * = the project lead, or admins / executives / programme heads.
 */
export function canManageProject(user: Person, project: Project): boolean {
  return OVERSIGHT.has(user.role) || project.leadId === user.id;
}

/** Is on the project team (or leads it). */
export function isOnProject(user: Person, project: Project): boolean {
  return project.leadId === user.id || project.teamIds.includes(user.id);
}

/**
 * Can work on one item (deliverable / report): change its status, add evidence,
 * post progress. = the item's owner, or anyone who can manage the project.
 */
export function canWorkOnItem(user: Person, project: Project, ownerId: string): boolean {
  return ownerId === user.id || canManageProject(user, project);
}

/** Can post progress updates on a project: team members and managers. */
export function canPostUpdate(user: Person, project: Project): boolean {
  return isOnProject(user, project) || canManageProject(user, project);
}

/** Can see budgets and spending: finance, leads and oversight roles. */
export function canSeeBudget(user: Person, project: Project): boolean {
  return user.role === 'finance' || canManageProject(user, project);
}

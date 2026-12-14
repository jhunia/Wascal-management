/* ==========================================================================
   PERMISSIONS (browser side): only decides which BUTTONS to show.
   The real rules live on the server (server/src/access.ts), which sends
   each project with `project.can` and the signed-in person with `user.can`.
   These helpers just read those answers, so the browser and the server can
   never disagree. The server refuses anything not allowed, whatever the UI shows.
   ========================================================================== */
import type { Me, Person, Project } from '@/types/domain';

/** Executives and programme heads (leadership) create projects. */
export function canCreateProject(user: Me): boolean {
  return user.can.createProject;
}

/** Lead, deputy, executive, or head of the project's programme. */
export function canManageProject(_user: Person, project: Project): boolean {
  return project.can.manage;
}

export function isOnProject(user: Person, project: Project): boolean {
  return project.leadId === user.id || project.teamIds.includes(user.id);
}

/** Work on one item (start, mark done, block, attach evidence): its owner, or whoever does the monthly updating. */
export function canWorkOnItem(user: Person, project: Project, ownerId: string): boolean {
  return project.access === 'full' && (ownerId === user.id || project.can.update);
}

export function canPostUpdate(_user: Person, project: Project): boolean {
  return project.can.postUpdate;
}

export function canSeeBudget(_user: Person, project: Project): boolean {
  return project.can.seeBudget;
}

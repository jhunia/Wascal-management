/* ==========================================================================
   PROJECT LIFECYCLE API: creating and changing projects.
     • createProject / updateProject       new project, edit its details
     • setProjectStatus                    on hold / cancel / close / resume
     • addMember / removeMember / setLead  team changes (with reassignment)
     • saveWorkPackage / deleteWorkPackage plan: work packages
     • saveItem / deleteItem               plan: deliverables, milestones, funder reports
     • setItemStatus                       start, block, finish (→ sign-off), approve, return…
     • extendDeadline                      move a due date, keeping the original + reason
     • addEvidence / removeEvidence        links to the delivered files
     • getActivity                         the project's History tab
   Every change writes an entry to the activity log ("who did what, when").

   TODAY these edit the fake database (db.ts). LATER each becomes one HTTP
   call (POST/PATCH/DELETE) to the backend, with the same name and inputs.
   ========================================================================== */
import type {
  ActivityEntry,
  Deliverable,
  Evidence,
  ItemStatus,
  Project,
  ProjectStatus,
  ReportObligation,
  WorkPackage,
} from '@/types/domain';
import { activityTable, logActivity, newId, projectsTable, wait, writeProjects } from './db';
import { daysUntil, toISO, today } from '@/lib/dates';

const todayISO = () => toISO(today());

/** Thrown when an action isn't allowed; `code` is a translation key under "errors." */
export class LifecycleError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function findProject(list: Project[], id: string): Project {
  const p = list.find((x) => x.id === id);
  if (!p) throw new LifecycleError('projectNotFound');
  return p;
}

/** Finds a deliverable or report in a project. */
function findItem(p: Project, itemId: string): { kind: 'deliverable'; item: Deliverable } | { kind: 'report'; item: ReportObligation } {
  const d = p.deliverables.find((x) => x.id === itemId);
  if (d) return { kind: 'deliverable', item: d };
  const r = p.reports.find((x) => x.id === itemId);
  if (r) return { kind: 'report', item: r };
  throw new LifecycleError('itemNotFound');
}

const label = (i: Deliverable | ReportObligation) => ('code' in i ? `${i.code} ${i.title}` : i.title);

// ---------------------------------------------------------------------------
// Create & edit projects
// ---------------------------------------------------------------------------

/** Everything needed to create a project (ids for WPs/items are made here). */
export interface NewProjectInput {
  code: string;
  title: string;
  summary: string;
  programmeId: string;
  funderIds: string[];
  leadId: string;
  teamIds: string[];
  countries: Project['countries'];
  partners: string[];
  start: string;
  end: string;
  budgetEUR: number;
  workPackages: (Omit<WorkPackage, 'id'> & { tempId: string })[];
  deliverables: (Omit<Deliverable, 'id' | 'workPackageId' | 'status' | 'progress'> & { wpTempId: string })[];
  reports: Omit<ReportObligation, 'id' | 'status'>[];
}

export async function createProject(input: NewProjectInput, actorId: string): Promise<Project> {
  const project = writeProjects((list) => {
    const code = input.code.trim().toUpperCase();
    if (list.some((p) => p.code.toUpperCase() === code)) throw new LifecycleError('codeTaken');
    if (input.end <= input.start) throw new LifecycleError('endBeforeStart');

    const wpIds = new Map(input.workPackages.map((w) => [w.tempId, newId('wp')]));
    const team = Array.from(new Set([input.leadId, ...input.teamIds]));
    const p: Project = {
      id: newId('p'),
      code,
      title: input.title.trim(),
      summary: input.summary.trim(),
      programmeId: input.programmeId,
      funderIds: input.funderIds,
      leadId: input.leadId,
      teamIds: team,
      countries: input.countries,
      partners: input.partners,
      start: input.start,
      end: input.end,
      // Starts as "planned" until its start date; then it counts as active.
      status: daysUntil(input.start) > 0 ? 'planned' : 'active',
      budgetEUR: input.budgetEUR,
      spentEUR: 0,
      workPackages: input.workPackages.map(({ tempId, ...w }) => ({ ...w, id: wpIds.get(tempId)! })),
      deliverables: input.deliverables.map(({ wpTempId, ...d }) => ({
        ...d,
        id: newId('dl'),
        workPackageId: wpIds.get(wpTempId) ?? '',
        status: 'not_started',
        progress: 0,
      })),
      reports: input.reports.map((r) => ({ ...r, id: newId('rp'), status: 'not_started' })),
    };
    list.unshift(p);
    return p;
  });
  logActivity({ projectId: project.id, actorId, action: 'project_created', detail: project.code });
  return wait(project);
}

/** The project fields that can be edited from "Edit details". */
export type ProjectDetails = Pick<
  Project,
  'title' | 'summary' | 'programmeId' | 'funderIds' | 'countries' | 'partners' | 'start' | 'end' | 'budgetEUR' | 'spentEUR'
>;

export async function updateProject(id: string, patch: Partial<ProjectDetails>, actorId: string): Promise<Project> {
  const p = writeProjects((list) => {
    const p = findProject(list, id);
    const next = { ...p, ...patch };
    if (next.end <= next.start) throw new LifecycleError('endBeforeStart');
    Object.assign(p, patch);
    return p;
  });
  logActivity({ projectId: id, actorId, action: 'project_edited', detail: Object.keys(patch).join(', ') });
  return wait(p);
}

/**
 * Changes the lifecycle status. A reason is required for on hold / cancelled / closed.
 * Nothing is deleted: a cancelled project keeps its plan and history, it just
 * stops raising alerts and drops out of the default views.
 */
export async function setProjectStatus(id: string, status: ProjectStatus, reason: string, actorId: string): Promise<Project> {
  if ((status === 'on_hold' || status === 'cancelled' || status === 'closed') && reason.trim().length < 3) {
    throw new LifecycleError('reasonRequired');
  }
  let from: ProjectStatus = 'active';
  const p = writeProjects((list) => {
    const p = findProject(list, id);
    from = p.status;
    p.status = status;
    p.statusReason = reason.trim() || undefined;
    p.statusChangedOn = todayISO();
    return p;
  });
  logActivity({ projectId: id, actorId, action: 'status_changed', detail: `${from} → ${status}${reason ? `: ${reason.trim()}` : ''}` });
  return wait(p);
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------

export async function addMember(projectId: string, personId: string, actorId: string): Promise<void> {
  writeProjects((list) => {
    const p = findProject(list, projectId);
    if (!p.teamIds.includes(personId)) p.teamIds.push(personId);
  });
  logActivity({ projectId, actorId, action: 'member_added', detail: personId });
  return wait(undefined);
}

/**
 * Removes someone from the project. Everything they own (open deliverables,
 * reports, work packages they lead) moves to `reassignTo`, so nothing is left
 * without an owner. The lead can't be removed; change the lead first.
 * Their past updates stay, with their name: history stays true.
 */
export async function removeMember(projectId: string, personId: string, reassignTo: string, actorId: string): Promise<number> {
  const moved = writeProjects((list) => {
    const p = findProject(list, projectId);
    if (p.leadId === personId) throw new LifecycleError('cannotRemoveLead');
    if (reassignTo === personId) throw new LifecycleError('reassignToSelf');
    let n = 0;
    for (const d of p.deliverables) if (d.ownerId === personId && d.status !== 'done') { d.ownerId = reassignTo; n++; }
    for (const r of p.reports) if (r.ownerId === personId && r.status !== 'done' && r.status !== 'submitted') { r.ownerId = reassignTo; n++; }
    for (const w of p.workPackages) if (w.leadId === personId) { w.leadId = reassignTo; n++; }
    p.teamIds = p.teamIds.filter((x) => x !== personId);
    if (!p.teamIds.includes(reassignTo)) p.teamIds.push(reassignTo);
    return n;
  });
  logActivity({ projectId, actorId, action: 'member_removed', detail: `${personId} (${moved} → ${reassignTo})` });
  return wait(moved);
}

export async function setLead(projectId: string, personId: string, actorId: string): Promise<void> {
  writeProjects((list) => {
    const p = findProject(list, projectId);
    p.leadId = personId;
    if (!p.teamIds.includes(personId)) p.teamIds.push(personId);
  });
  logActivity({ projectId, actorId, action: 'lead_changed', detail: personId });
  return wait(undefined);
}

// ---------------------------------------------------------------------------
// Plan: work packages
// ---------------------------------------------------------------------------

/** Creates (no id) or updates (with id) a work package. */
export async function saveWorkPackage(projectId: string, wp: Omit<WorkPackage, 'id'> & { id?: string }, actorId: string): Promise<WorkPackage> {
  if (wp.end <= wp.start) throw new LifecycleError('endBeforeStart');
  const isNew = !wp.id;
  const saved = writeProjects((list) => {
    const p = findProject(list, projectId);
    if (wp.id) {
      const existing = p.workPackages.find((w) => w.id === wp.id);
      if (!existing) throw new LifecycleError('itemNotFound');
      Object.assign(existing, wp);
      return existing;
    }
    const created = { ...wp, id: newId('wp') } as WorkPackage;
    p.workPackages.push(created);
    return created;
  });
  logActivity({ projectId, actorId, action: isNew ? 'wp_added' : 'wp_edited', detail: `${saved.code} ${saved.title}` });
  return wait(saved);
}

/**
 * Deletes a work package. Its deliverables move to `moveTo` (another WP id),
 * or, if `moveTo` is empty, they are marked cancelled (kept for history).
 */
export async function deleteWorkPackage(projectId: string, wpId: string, moveTo: string, actorId: string): Promise<void> {
  const code = writeProjects((list) => {
    const p = findProject(list, projectId);
    const wp = p.workPackages.find((w) => w.id === wpId);
    if (!wp) throw new LifecycleError('itemNotFound');
    for (const d of p.deliverables.filter((x) => x.workPackageId === wpId)) {
      if (moveTo) d.workPackageId = moveTo;
      else d.status = 'cancelled';
    }
    p.workPackages = p.workPackages.filter((w) => w.id !== wpId);
    return wp.code;
  });
  logActivity({ projectId, actorId, action: 'wp_removed', detail: code });
  return wait(undefined);
}

// ---------------------------------------------------------------------------
// Plan: deliverables, milestones, funder reports
// ---------------------------------------------------------------------------

export type DeliverableInput = Pick<Deliverable, 'code' | 'title' | 'type' | 'workPackageId' | 'ownerId' | 'due' | 'isMilestone'>;
export type ReportInput = Pick<ReportObligation, 'title' | 'kind' | 'ownerId' | 'due'>;

/**
 * Creates (no itemId) or edits an item. Editing does NOT change the due date
 * of an existing item: use extendDeadline() so the change is recorded.
 */
export async function saveItem(
  projectId: string,
  input: ({ itemType: 'deliverable' } & DeliverableInput) | ({ itemType: 'report' } & ReportInput),
  actorId: string,
  itemId?: string,
): Promise<string> {
  let action: ActivityEntry['action'] = itemId ? 'item_edited' : 'item_added';
  let ownerChanged = false;
  const { id, name } = writeProjects((list) => {
    const p = findProject(list, projectId);
    if (input.itemType === 'deliverable') {
      const { itemType: _t, ...data } = input;
      if (itemId) {
        const d = p.deliverables.find((x) => x.id === itemId);
        if (!d) throw new LifecycleError('itemNotFound');
        ownerChanged = d.ownerId !== data.ownerId;
        Object.assign(d, { ...data, due: d.due });
        return { id: d.id, name: label(d) };
      }
      if (p.deliverables.some((x) => x.code.toUpperCase() === data.code.toUpperCase())) throw new LifecycleError('codeTaken');
      const d: Deliverable = { ...data, id: newId('dl'), status: 'not_started', progress: 0 };
      p.deliverables.push(d);
      return { id: d.id, name: label(d) };
    }
    const { itemType: _t, ...data } = input;
    if (itemId) {
      const r = p.reports.find((x) => x.id === itemId);
      if (!r) throw new LifecycleError('itemNotFound');
      ownerChanged = r.ownerId !== data.ownerId;
      Object.assign(r, { ...data, due: r.due });
      return { id: r.id, name: label(r) };
    }
    const r: ReportObligation = { ...data, id: newId('rp'), status: 'not_started' };
    p.reports.push(r);
    return { id: r.id, name: label(r) };
  });
  if (ownerChanged) action = 'item_reassigned';
  logActivity({ projectId, itemId: id, actorId, action, detail: name });
  return wait(id);
}

/** Removes an item for good. (To keep it in history, set it to 'cancelled' instead.) */
export async function deleteItem(projectId: string, itemId: string, actorId: string): Promise<void> {
  const name = writeProjects((list) => {
    const p = findProject(list, projectId);
    const found = findItem(p, itemId);
    if (found.kind === 'deliverable') p.deliverables = p.deliverables.filter((x) => x.id !== itemId);
    else p.reports = p.reports.filter((x) => x.id !== itemId);
    return label(found.item);
  });
  logActivity({ projectId, itemId, actorId, action: 'item_removed', detail: name });
  return wait(undefined);
}

/**
 * Status changes, including the sign-off step:
 *   owner finishes  → 'review'   (waiting for the lead)
 *   lead approves   → 'done'     (logged as signoff_approved)
 *   lead returns it → 'in_progress' with a note (logged as signoff_returned)
 *   funder report sent → 'submitted' (+ submittedOn date)
 */
export async function setItemStatus(projectId: string, itemId: string, status: ItemStatus, actorId: string, note = ''): Promise<void> {
  let action: ActivityEntry['action'] = 'item_status';
  const name = writeProjects((list) => {
    const p = findProject(list, projectId);
    const found = findItem(p, itemId);
    const prev = found.item.status;
    if (prev === 'review' && status === 'done') action = 'signoff_approved';
    if (prev === 'review' && status === 'in_progress') action = 'signoff_returned';
    found.item.status = status;
    if (found.kind === 'deliverable') {
      const d = found.item;
      if (status === 'done' || status === 'review') d.progress = 100;
      if (status === 'done') d.completedOn = todayISO();
      if (status === 'in_progress' && d.progress >= 100) d.progress = 90;
    } else if (status === 'submitted' || status === 'done') {
      found.item.submittedOn = found.item.submittedOn ?? todayISO();
    }
    return label(found.item);
  });
  logActivity({ projectId, itemId, actorId, action, detail: `${name} → ${status}${note ? `: ${note}` : ''}` });
  return wait(undefined);
}

/** Moves a due date. Keeps the original date, the reason and who approved it. */
export async function extendDeadline(projectId: string, itemId: string, newDue: string, reason: string, actorId: string): Promise<void> {
  if (reason.trim().length < 3) throw new LifecycleError('reasonRequired');
  const detail = writeProjects((list) => {
    const p = findProject(list, projectId);
    const { item } = findItem(p, itemId);
    if (newDue === item.due) throw new LifecycleError('sameDate');
    item.extensions = [...(item.extensions ?? []), { from: item.due, to: newDue, reason: reason.trim(), approvedBy: actorId, date: todayISO() }];
    const old = item.due;
    item.due = newDue;
    return `${label(item)}: ${old} → ${newDue} (${reason.trim()})`;
  });
  logActivity({ projectId, itemId, actorId, action: 'item_extended', detail });
  return wait(undefined);
}

export async function addEvidence(projectId: string, itemId: string, ev: { label: string; url: string }, actorId: string): Promise<void> {
  if (!/^https?:\/\//i.test(ev.url.trim())) throw new LifecycleError('badUrl');
  writeProjects((list) => {
    const p = findProject(list, projectId);
    const { item } = findItem(p, itemId);
    const e: Evidence = { id: newId('ev'), label: ev.label.trim() || ev.url.trim(), url: ev.url.trim(), addedBy: actorId, date: todayISO() };
    item.evidence = [...(item.evidence ?? []), e];
  });
  logActivity({ projectId, itemId, actorId, action: 'evidence_added', detail: ev.label || ev.url });
  return wait(undefined);
}

export async function removeEvidence(projectId: string, itemId: string, evidenceId: string, actorId: string): Promise<void> {
  writeProjects((list) => {
    const p = findProject(list, projectId);
    const { item } = findItem(p, itemId);
    item.evidence = (item.evidence ?? []).filter((e) => e.id !== evidenceId);
  });
  logActivity({ projectId, itemId, actorId, action: 'evidence_removed' });
  return wait(undefined);
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export async function getActivity(projectId: string): Promise<ActivityEntry[]> {
  return wait(
    activityTable()
      .filter((a) => a.projectId === projectId)
      .sort((a, b) => b.at.localeCompare(a.at)),
  );
}

/** Is this project code free? (used by the New project form while typing) */
export function isCodeFree(code: string): boolean {
  return !projectsTable().some((p) => p.code.toUpperCase() === code.trim().toUpperCase());
}

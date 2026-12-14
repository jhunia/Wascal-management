/* ==========================================================================
   DOMAIN TYPES: what a Project, Deliverable, Update etc. look like.
   SHARED by the frontend (src/) and the server (server/): the API returns
   exactly these shapes. If you add a field, add it here first; TypeScript
   then shows every place (in both halves) that needs updating.
   ========================================================================== */

/** ISO date string, e.g. "2026-12-01". Times are not tracked for deadlines. */
export type ISODate = string;

/**
 * ORGANISATION role (one per person, set by an admin). The tracker is for
 * WASCAL's TOP ADMINISTRATION, kept up to date by secretaries and project leads:
 *   admin          runs the system (users, roles); no automatic access to projects
 *   executive      directors (leadership): create projects, see and manage all (non-confidential) projects
 *   programme_head heads a programme (leadership): create projects, see all (non-confidential) projects,
 *                  manage their own programme's projects
 *   finance        grants & finance: budgets and "spent so far" on every non-confidential project
 *   assistant      a SECRETARY: updates the tracker on behalf of the director(s) they work for.
 *                  Same view and updating rights as them; decisions (close, cancel, delete,
 *                  confidential, budget) stay with the director
 *   staff          everyone else. They can't sign in, unless they lead or deputise a live project;
 *                  otherwise they appear only as names (who is responsible for a deadline)
 */
export type Role = 'admin' | 'executive' | 'programme_head' | 'finance' | 'assistant' | 'staff';

/** Role WITHIN one project (set on the project's Team tab). */
export type ProjectRole = 'lead' | 'deputy' | 'member';

/**
 * How much of a project the signed-in person may see (decided by the server):
 *   full    : on the team, or overseeing it (executive / head of its programme)
 *   limited : general information + its calendar only (not on the team)
 *   (confidential projects are not sent at all to people outside the team)
 */
export type Access = 'full' | 'limited';

/** What the signed-in person may do on one project. Computed by the server (server/src/access.ts). */
export interface ProjectPermissions {
  manage: boolean; // edit details & plan, team, due dates, on hold / resume (lead, deputy, head of the programme, their secretaries)
  update: boolean; // monthly updating: item statuses (start, block, submit, done), progress %, evidence links
  postUpdate: boolean; // write progress updates
  setProgress: boolean; // move deliverable % (whoever does the monthly updating; team members just write updates)
  changeLifecycle: boolean; // cancel, close, reinstate (executives + programme head)
  deleteItems: boolean; // delete items permanently (executives + programme head)
  editSpent: boolean; // MONEY: change the budget amount and "spent so far" (finance staff only)
  seeBudget: boolean;
  setConfidential: boolean;
}

/** What the signed-in person may do in general. */
export interface UserPermissions {
  createProject: boolean; // executives + programme heads
  manageUsers: boolean; // change roles: admins
  seePortfolio: boolean; // executives and programme heads
  manageArchive: boolean; // add / edit / import past projects: leadership + finance
}

export type CountryCode =
  | 'BJ' | 'BF' | 'CV' | 'CI' | 'GM' | 'GH' | 'GN' | 'ML' | 'NE' | 'NG' | 'SN' | 'SL' | 'TG' | 'DE';

export interface Person {
  id: string;
  name: string;
  email: string; // always @wascal.org for staff
  title: string;
  unit: string; // e.g. 'HQ Accra', 'Competence Centre', 'ICT'
  role: Role;
  country: CountryCode;
  active?: boolean;
  /** secretaries: the people they work for */
  assists?: string[];
  /** may this person sign in to the tracker? (from the server) */
  canSignIn?: boolean;
}

/** The signed-in person + what they may do. */
export interface Me extends Person {
  can: UserPermissions;
}

/** Who pays for a project. */
export interface Funder {
  id: string;
  name: string;
  short: string;
}

/**
 * Which WASCAL pillar/programme a project belongs to.
 * kind = research (WRAP/competence projects), graduate (GSP cohorts), service (CICLES), event.
 */
export interface Programme {
  id: string;
  name: string;
  short: string;
  kind: 'research' | 'graduate' | 'service' | 'event';
  headIds: string[]; // programme heads who oversee this programme
}

/**
 * Lifecycle stage of a project.
 *  planned → active → closing → closed       (normal path)
 *  on_hold   : paused (e.g. funding delayed). Alerts stop, can be resumed.
 *  cancelled : stopped for good. Kept for history, hidden from default views.
 */
export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'closing' | 'closed' | 'cancelled';

/** Traffic-light health. Calculated from deadlines; see src/lib/health.ts.
 *  'inactive' = on hold, cancelled or closed (no alerts, not counted). */
export type Health = 'on_track' | 'at_risk' | 'off_track' | 'not_started' | 'inactive';

/**
 * Status of a deliverable / milestone / funder report.
 *  not_started → in_progress → done (the owner or a manager marks it done; no sign-off step).
 *  Funder reports: … → submitted (sent to funder) → done (funder accepted).
 *  blocked   : stuck; needs help.     cancelled : no longer required.
 */
export type ItemStatus = 'not_started' | 'in_progress' | 'submitted' | 'done' | 'blocked' | 'cancelled';

/** A change of due date. The first entry's `from` is the original (baseline) date. */
export interface Extension {
  from: ISODate;
  to: ISODate;
  reason: string;
  approvedBy: string; // person id
  date: ISODate; // when it was recorded
  funderRef?: string; // funder reports: reference to the funder's approval (letter / email)
}

/** Proof that something was delivered: a link to the file (SharePoint/OneDrive) or page. */
export interface Evidence {
  id: string;
  label: string;
  url: string;
  addedBy: string;
  date: ISODate;
}

export type DeliverableType =
  | 'report' | 'dataset' | 'model' | 'policy_brief' | 'publication' | 'workshop' | 'training' | 'software' | 'other';

/** An owner's open request to move an item's due date (the lead/deputy answers it). */
export interface DueRequest {
  id: string;
  to: ISODate;
  reason: string;
  byId: string;
  at: string; // ISO date-time
}

export interface Deliverable {
  id: string;
  code: string; // e.g. "D2.3"
  title: string;
  type: DeliverableType;
  workPackageId: string;
  ownerId: string;
  due: ISODate;
  status: ItemStatus;
  progress: number; // 0..100
  isMilestone: boolean;
  completedOn?: ISODate;
  extensions?: Extension[];
  evidence?: Evidence[];
  dueRequest?: DueRequest;
}

export interface WorkPackage {
  id: string;
  code: string; // e.g. "WP2"
  title: string;
  leadId: string;
  start: ISODate;
  end: ISODate;
}

/** A report the funder expects (technical, financial, final). The most important kind of deadline. */
export interface ReportObligation {
  id: string;
  title: string;
  kind: 'technical' | 'financial' | 'final';
  due: ISODate;
  status: ItemStatus;
  ownerId: string;
  submittedOn?: ISODate;
  extensions?: Extension[];
  evidence?: Evidence[];
  dueRequest?: DueRequest;
}

/** A short dated progress note posted by a team member. */
export interface ProgressUpdate {
  id: string;
  projectId: string;
  authorId: string;
  date: ISODate;
  summary: string;
  blockers?: string;
  nextSteps?: string;
  deliverableId?: string;
  newProgress?: number;
}

export interface Project {
  id: string;
  code: string; // e.g. "DAS-CLIM"
  title: string;
  summary: string;
  programmeId: string;
  funderIds: string[];
  leadId: string;
  teamIds: string[];
  countries: CountryCode[];
  partners: string[];
  start: ISODate;
  end: ISODate;
  status: ProjectStatus;
  /** why it was put on hold / cancelled / closed */
  statusReason?: string;
  statusChangedOn?: ISODate;
  /** confidential = invisible to everyone who is not on the team */
  confidential: boolean;
  deputyIds: string[];
  budgetEUR: number; // 0 when the viewer may not see budgets
  spentEUR: number;
  /** from the latest "Update spending": the date the figure comes from, where from, and who entered it */
  spentAsOf?: ISODate;
  spentNote?: string;
  spentBy?: string;
  workPackages: WorkPackage[]; // empty in a limited view
  deliverables: Deliverable[]; // empty in a limited view
  reports: ReportObligation[]; // empty in a limited view
  /** limited view only: the project's dates with titles, nothing more */
  calendar?: { id: string; code: string; title: string; due: ISODate; kind: 'deliverable' | 'milestone' | 'report' }[];
  access: Access;
  myRole?: ProjectRole;
  can: ProjectPermissions;
  /** last day anyone changed or updated this project (full access only) */
  lastUpdatedOn?: ISODate;
}

/**
 * A project from before the tracker, kept as a record (Past projects page).
 * No tasks, deadlines, health or alerts. budgetEUR is 0 for people who may not
 * see budgets (leadership + finance may).
 */
export interface PastProject {
  id: string;
  code: string;
  title: string;
  summary: string;
  programmeId?: string;
  funderIds: string[];
  start: ISODate;
  end: ISODate;
  budgetEUR: number;
  countries: CountryCode[];
  partners: string[];
  leadName: string;
  results: string;
  links: { label: string; url: string }[];
  confidential: boolean;
  /** WASCAL's role in it ('' = not recorded) */
  role: PastRole | '';
  /** WASCAL's part of the budget; 0 = not known or not allowed to see */
  wascalShareEUR: number;
  /** grant / contract number ('' for people who may not see budgets) */
  grantNumber: string;
  kind: PastKind | '';
  addedBy: string;
  addedAt: string;
}
export type PastRole = 'lead' | 'partner' | 'subcontractor';
export type PastKind = 'research' | 'capacity' | 'advisory' | 'infrastructure' | 'event' | 'other';

/** One item in the alerts centre. */
export interface Alert {
  id: string;
  kind: 'due_soon' | 'overdue' | 'escalation' | 'stale' | 'assigned' | 'health_changed' | 'report_due' | 'due_changed' | 'due_request' | 'due_declined' | 'reopened';
  projectId: string;
  itemId?: string;
  title: string;
  detail: string;
  createdAt: ISODate;
  read: boolean;
}

/** Anything with a due date, flattened across projects. Used by My Work, the calendar and the deadline strip. */
export interface DeadlineItem {
  id: string;
  kind: 'deliverable' | 'milestone' | 'report';
  code: string;
  title: string;
  due: ISODate;
  status: ItemStatus;
  ownerId: string;
  projectId: string;
  projectCode: string;
  /** true = from a project the viewer is not on: show date + title only */
  limited?: boolean;
  /** open request from the owner to move the due date (waiting for the lead) */
  asked?: DueRequest;
}

/** One line in a project's History tab: who changed what, and when. */
export interface ActivityEntry {
  id: string;
  projectId: string;
  itemId?: string;
  actorId: string;
  /** set when a secretary made the change: the director it was done for */
  onBehalfOf?: string;
  at: string; // ISO date-time
  /** what happened: a translation key under "activity." */
  action:
    | 'project_created' | 'project_edited' | 'status_changed'
    | 'member_added' | 'member_removed' | 'lead_changed'
    | 'wp_added' | 'wp_edited' | 'wp_removed'
    | 'item_added' | 'item_edited' | 'item_removed' | 'item_status' | 'item_extended' | 'item_reassigned'
    | 'evidence_added' | 'evidence_removed'
    | 'confidential_changed' | 'progress_changed' | 'spending_updated'
    | 'due_requested' | 'due_request_declined' | 'item_reopened';
  /** short free text shown after the action, e.g. "D2.1 → 21 Dec (funder approved)" */
  detail?: string;
}

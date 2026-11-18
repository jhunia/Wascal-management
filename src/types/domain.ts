/* ==========================================================================
   DOMAIN TYPES: what a Project, Deliverable, Update etc. look like.
   The fake API (src/api) returns these shapes, and the real backend will
   return the same shapes later. If you add a field, add it here first;
   TypeScript will then show you every place that needs updating.
   ========================================================================== */

/** ISO date string, e.g. "2026-12-01". Times are not tracked for deadlines. */
export type ISODate = string;

export type Role = 'admin' | 'executive' | 'programme_head' | 'lead' | 'member' | 'finance';

export type CountryCode =
  | 'BJ' | 'BF' | 'CV' | 'CI' | 'GM' | 'GH' | 'GN' | 'ML' | 'NE' | 'NG' | 'SN' | 'SL' | 'TG' | 'DE';

export interface Person {
  id: string;
  name: string;
  email: string; // always @wascal.org for staff
  title: string;
  unit: 'HQ Accra' | 'Competence Centre' | 'Graduate Programme' | 'Finance' | 'ICT';
  role: Role;
  country: CountryCode;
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
 *  not_started → in_progress → review (owner says it's finished, waiting for the
 *  lead's sign-off) → done.   Funder reports: … → submitted (sent to funder).
 *  blocked   : stuck; needs help.     cancelled : no longer required.
 */
export type ItemStatus = 'not_started' | 'in_progress' | 'review' | 'submitted' | 'done' | 'blocked' | 'cancelled';

/** A change of due date. The first entry's `from` is the original (baseline) date. */
export interface Extension {
  from: ISODate;
  to: ISODate;
  reason: string;
  approvedBy: string; // person id
  date: ISODate; // when it was recorded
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
  budgetEUR: number;
  spentEUR: number;
  workPackages: WorkPackage[];
  deliverables: Deliverable[];
  reports: ReportObligation[];
}

/** One item in the alerts centre. */
export interface Alert {
  id: string;
  kind: 'due_soon' | 'overdue' | 'escalation' | 'stale' | 'assigned' | 'health_changed' | 'report_due' | 'signoff';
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
}

/** One line in a project's History tab: who changed what, and when. */
export interface ActivityEntry {
  id: string;
  projectId: string;
  itemId?: string;
  actorId: string;
  at: string; // ISO date-time
  /** what happened: a translation key under "activity." */
  action:
    | 'project_created' | 'project_edited' | 'status_changed'
    | 'member_added' | 'member_removed' | 'lead_changed'
    | 'wp_added' | 'wp_edited' | 'wp_removed'
    | 'item_added' | 'item_edited' | 'item_removed' | 'item_status' | 'item_extended' | 'item_reassigned'
    | 'evidence_added' | 'evidence_removed' | 'signoff_approved' | 'signoff_returned';
  /** short free text shown after the action, e.g. "D2.1 → 21 Dec (funder approved)" */
  detail?: string;
}

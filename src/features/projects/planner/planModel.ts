/* ==========================================================================
   PLAN MODEL: turns a project into Planner-style TASKS and BUCKETS.
   Used by the Board, Grid, Schedule and Charts views.
     bucket   = a work package (deliverables) or "Funder reports" (reports)
     task     = a deliverable, milestone or funder report
     progress = Not started · In progress · Completed (Planner's three states);
                WASCAL detail is kept as labels: Awaiting sign-off, Blocked,
                Milestone, Funder report
   ========================================================================== */
import type { ItemStatus, Person, Project } from '@/types/domain';
import { daysUntil } from '@/lib/day';
import { canSignOff, canWorkOnItem } from '@/lib/permissions';

export const REPORTS_BUCKET = '__reports';

export type ProgressGroup = 'not_started' | 'in_progress' | 'completed';
export type Label = 'milestone' | 'report' | 'blocked' | 'review' | 'cancelled';

export interface Task {
  id: string;
  kind: 'deliverable' | 'report';
  code: string;
  title: string;
  bucketId: string;
  ownerId: string;
  due: string;
  status: ItemStatus;
  progress: number; // 0..100 (reports: 0 or 100)
  group: ProgressGroup;
  late: boolean;
  labels: Label[];
  evidenceCount: number;
}

export function progressGroup(status: ItemStatus): ProgressGroup {
  if (status === 'not_started') return 'not_started';
  if (status === 'done' || status === 'submitted' || status === 'cancelled') return 'completed';
  return 'in_progress'; // in_progress, blocked, review
}

export function tasksOf(p: Project, includeCancelled = false): Task[] {
  const out: Task[] = [];
  for (const d of p.deliverables) {
    if (!includeCancelled && d.status === 'cancelled') continue;
    const group = progressGroup(d.status);
    out.push({
      id: d.id,
      kind: 'deliverable',
      code: d.code,
      title: d.title,
      bucketId: d.workPackageId,
      ownerId: d.ownerId,
      due: d.due,
      status: d.status,
      progress: d.progress,
      group,
      late: group !== 'completed' && d.status !== 'review' && daysUntil(d.due) < 0,
      labels: [
        ...(d.isMilestone ? (['milestone'] as const) : []),
        ...(d.status === 'blocked' ? (['blocked'] as const) : []),
        ...(d.status === 'review' ? (['review'] as const) : []),
        ...(d.status === 'cancelled' ? (['cancelled'] as const) : []),
      ],
      evidenceCount: d.evidence?.length ?? 0,
    });
  }
  for (const r of p.reports) {
    if (!includeCancelled && r.status === 'cancelled') continue;
    const group = progressGroup(r.status);
    out.push({
      id: r.id,
      kind: 'report',
      code: r.kind === 'financial' ? 'FIN' : r.kind === 'final' ? 'FINAL' : 'TECH',
      title: r.title,
      bucketId: REPORTS_BUCKET,
      ownerId: r.ownerId,
      due: r.due,
      status: r.status,
      progress: group === 'completed' ? 100 : 0,
      group,
      late: group !== 'completed' && daysUntil(r.due) < 0,
      labels: ['report', ...(r.status === 'blocked' ? (['blocked'] as const) : [])],
      evidenceCount: r.evidence?.length ?? 0,
    });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

export interface Bucket {
  id: string;
  name: string;
  code?: string;
}

export function bucketsOf(p: Project): Bucket[] {
  return [
    ...[...p.workPackages].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).map((w) => ({ id: w.id, name: w.title, code: w.code })),
    { id: REPORTS_BUCKET, name: 'reports' }, // label translated by the view
  ];
}

/**
 * What clicking a task's round "complete" circle does, following WASCAL's rules:
 *  - the owner finishing a deliverable  → Awaiting sign-off (review)
 *  - a manager who is NOT the owner     → Completed (done)
 *  - a funder report                    → Submitted to funder
 *  - not allowed / already completed    → null (circle is read-only)
 */
export function completeAction(t: Task, me: Person, p: Project): ItemStatus | null {
  if (t.group === 'completed' || t.status === 'review' && !canSignOff(me, p, t.ownerId)) return null;
  if (!canWorkOnItem(me, p, t.ownerId)) return null;
  if (t.kind === 'report') return 'submitted';
  return canSignOff(me, p, t.ownerId) ? 'done' : 'review';
}

/** Planner's "Due date" grouping. */
export type DueGroup = 'late' | 'today' | 'tomorrow' | 'thisWeek' | 'nextWeek' | 'future' | 'completed';
export function dueGroup(t: Task): DueGroup {
  if (t.group === 'completed') return 'completed';
  const d = daysUntil(t.due);
  if (t.late) return 'late';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d <= 7) return 'thisWeek';
  if (d <= 14) return 'nextWeek';
  return 'future';
}

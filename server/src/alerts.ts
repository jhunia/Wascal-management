/* ==========================================================================
   ALERT RULES (server side). Alerts are worked out from the data each time
   someone opens the app; in production the same function also runs nightly
   to send emails / push notifications.
     report_due   funder report due in ≤30 days            → owner, lead, team
     due_soon     item due in ≤7 days                       → owner, lead
     overdue      item past due                             → owner, lead
     escalation   overdue > 3 days                          → overseers (exec / programme head)
     signoff      finished work waiting for approval        → managers who are not the owner
     returned     your work was returned with a note        → owner      (last 14 days)
     assigned     you were given an item                    → new owner  (last 14 days)
     due_changed  the due date of your item moved           → owner      (last 14 days)
     stale        no update for 30 days                     → team + overseers
     health_changed project off track                       → team + overseers
     request      a project request is waiting for a decision → executives + programme heads
   Only projects the person may see in full, and only live ones (active / closing).
   ========================================================================== */
import type { Alert } from '../../src/types/domain';
import { all, one } from './db';
import { userPermissions, type Viewer } from './access';
import { visibleProjects } from './serialize';
import { deadlinesOf, isItemOpen, projectHealth } from '../../src/lib/health';
import { daysUntil, toISO, today } from '../../src/lib/day';

export async function alertsFor(me: Viewer): Promise<Alert[]> {
  const projects = (await visibleProjects(me)).filter((p) => p.access === 'full');
  const reads = new Set(all<{ alertId: string }>('SELECT alertId FROM alert_reads WHERE userId = ?', me.id).map((r) => r.alertId));
  const now = toISO(today());
  const alerts: Alert[] = [];
  const push = (a: Omit<Alert, 'read'>) => alerts.push({ ...a, read: reads.has(a.id) });

  for (const p of projects) {
    if (p.status !== 'active' && p.status !== 'closing') continue;
    const onTeam = !!p.myRole;
    const overseer = p.can.changeLifecycle;

    if (p.can.manage) {
      for (const d of p.deliverables.filter((x) => x.status === 'review' && x.ownerId !== me.id)) {
        push({ id: `so-${d.id}`, kind: 'signoff', projectId: p.id, itemId: d.id, title: `${d.code} ${d.title}`, detail: p.code, createdAt: now });
      }
    }

    for (const item of deadlinesOf(p)) {
      if (!isItemOpen(item.status)) continue;
      const d = daysUntil(item.due);
      const mine = item.ownerId === me.id || p.leadId === me.id;
      if (item.kind === 'report' && d >= 0 && d <= 30 && (mine || onTeam)) {
        push({ id: `rd-${item.id}`, kind: 'report_due', projectId: p.id, itemId: item.id, title: item.title, detail: `${p.code} · funder report`, createdAt: now });
      } else if (d >= 0 && d <= 7 && mine) {
        push({ id: `ds-${item.id}`, kind: 'due_soon', projectId: p.id, itemId: item.id, title: `${item.code} ${item.title}`, detail: p.code, createdAt: now });
      }
      if (d < 0 && mine) {
        push({ id: `od-${item.id}`, kind: 'overdue', projectId: p.id, itemId: item.id, title: `${item.code} ${item.title}`, detail: p.code, createdAt: item.due });
      }
      if (d < -3 && overseer && !mine) {
        push({ id: `es-${item.id}`, kind: 'escalation', projectId: p.id, itemId: item.id, title: `${item.code} ${item.title}`, detail: `${p.code} · ${Math.abs(d)}d`, createdAt: item.due });
      }
    }

    const last = one<{ date: string }>('SELECT date FROM updates WHERE projectId = ? ORDER BY date DESC LIMIT 1', p.id);
    if ((!last || daysUntil(last.date) < -30) && (onTeam || overseer)) {
      push({ id: `st-${p.id}`, kind: 'stale', projectId: p.id, title: p.code, detail: last?.date ?? '', createdAt: now });
    }
    if (projectHealth(p) === 'off_track' && (onTeam || overseer)) {
      push({ id: `hc-${p.id}`, kind: 'health_changed', projectId: p.id, title: p.code, detail: p.title, createdAt: now });
    }
  }

  // Things that happened TO me recently (from the activity log)
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const visible = new Map(projects.map((p) => [p.id, p]));
  const events = all<{ id: string; projectId: string; itemId: string | null; at: string; action: string; detail: string | null }>(
    `SELECT * FROM activity WHERE targetId = ? AND at >= ? AND actorId <> ?
       AND action IN ('signoff_returned', 'item_reassigned', 'item_extended', 'member_removed')
     ORDER BY at DESC`,
    me.id, since, me.id,
  );
  for (const e of events) {
    const p = visible.get(e.projectId);
    if (!p) continue;
    const kind = e.action === 'signoff_returned' ? 'returned' : e.action === 'item_extended' ? 'due_changed' : 'assigned';
    push({ id: `ev-${e.id}`, kind, projectId: p.id, itemId: e.itemId ?? undefined, title: p.code, detail: e.detail ?? '', createdAt: e.at.slice(0, 10) });
  }

  // Project requests waiting for a decision
  if (userPermissions(me).reviewRequests) {
    const pending = all<{ id: string; title: string; requestedById: string; createdAt: string }>("SELECT * FROM project_requests WHERE status = 'pending'");
    for (const r of pending) {
      push({ id: `rq-${r.id}`, kind: 'request', projectId: '', title: r.title, detail: r.requestedById, createdAt: r.createdAt.slice(0, 10) });
    }
  }

  const order: Record<Alert['kind'], number> = {
    escalation: 0, overdue: 1, health_changed: 2, returned: 3, signoff: 4, request: 5, report_due: 6, due_soon: 7, assigned: 8, due_changed: 9, stale: 10,
  };
  return alerts.sort((a, b) => order[a.kind] - order[b.kind]);
}

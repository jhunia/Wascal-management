/* ==========================================================================
   ALERT RULES (server side). Alerts are worked out from the data each time
   someone opens the app; in production the same function also runs nightly
   to send emails / push notifications.
     report_due   funder report due in ≤30 days            → owner, lead, team
     due_soon     item due in ≤7 days                       → owner, lead
     overdue      item past due                             → owner, lead
     escalation   overdue > 3 days                          → overseers (exec / programme head)
     assigned     you were given an item                    → new owner  (last 14 days)
     due_changed  the due date of your item moved           → owner      (last 14 days)
     reopened     someone else reopened your finished item  → owner      (last 14 days)
     due_request  an owner asked to move a due date         → lead + deputies (until answered)
     due_declined your request to move a date was declined  → the person who asked (last 14 days)
     stale        nobody updated the project for 30 days    → lead, deputies, overseers + their secretaries
     health_changed project off track                       → team + overseers
   Only projects the person may see in full, and only live ones (active / closing).
   ========================================================================== */
import type { Alert } from '../../src/types/domain';
import { all } from './db';
import type { Viewer } from './access';
import { visibleProjects } from './serialize';
import { deadlinesOf, isItemOpen, projectHealth } from '../../src/lib/health';
import { daysUntil, toISO, today } from '../../src/lib/day';

export async function alertsFor(me: Viewer): Promise<Alert[]> {
  // a secretary gets the alerts of the people they work for
  const ids = new Set([me.id, ...(me.for ?? []).map((l) => l.id)]);
  const assistant = me.role === 'assistant';
  const projects = (await visibleProjects(me)).filter((p) => p.access === 'full');
  const reads = new Set((await all<{ alertId: string }>('SELECT alertId FROM alert_reads WHERE userId = ?', me.id)).map((r) => r.alertId));
  const now = toISO(today());
  const alerts: Alert[] = [];
  const push = (a: Omit<Alert, 'read'>) => alerts.push({ ...a, read: reads.has(a.id) });

  for (const p of projects) {
    if (p.status !== 'active' && p.status !== 'closing') continue;
    const onTeam = !!p.myRole || (assistant && p.can.update);
    const overseer = p.can.changeLifecycle || (assistant && p.can.update);

    // open "Ask to move due date" requests wait for the lead/deputy
    if (p.myRole === 'lead' || p.myRole === 'deputy') {
      for (const it of [...p.deliverables, ...p.reports]) {
        const r = it.dueRequest;
        if (!r || r.byId === me.id) continue;
        const code = 'code' in it ? it.code : 'RPT';
        push({ id: `dr-${r.id}`, kind: 'due_request', projectId: p.id, itemId: it.id, title: `${code} ${it.title}`, detail: `${p.code}|${it.due}|${r.to}`, createdAt: r.at.slice(0, 10) });
      }
    }

    for (const item of deadlinesOf(p)) {
      if (!isItemOpen(item.status)) continue;
      const d = daysUntil(item.due);
      const mine = ids.has(item.ownerId) || ids.has(p.leadId);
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

    const last = p.lastUpdatedOn;
    if ((!last || daysUntil(last) < -30) && (onTeam || overseer)) {
      push({ id: `st-${p.id}`, kind: 'stale', projectId: p.id, title: p.code, detail: last ?? '', createdAt: now });
    }
    if (projectHealth(p) === 'off_track' && (onTeam || overseer)) {
      push({ id: `hc-${p.id}`, kind: 'health_changed', projectId: p.id, title: p.code, detail: p.title, createdAt: now });
    }
  }

  // Things that happened TO me recently (from the activity log)
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const visible = new Map(projects.map((p) => [p.id, p]));
  const events = await all<{ id: string; projectId: string; itemId: string | null; at: string; action: string; detail: string | null }>(
    `SELECT * FROM activity WHERE targetId = ? AND at >= ? AND actorId <> ?
       AND action IN ('item_reassigned', 'item_extended', 'member_removed', 'due_request_declined', 'item_reopened')
     ORDER BY at DESC`,
    me.id, since, me.id,
  );
  for (const e of events) {
    const p = visible.get(e.projectId);
    if (!p) continue;
    const kind =
      e.action === 'item_extended' ? 'due_changed' : e.action === 'due_request_declined' ? 'due_declined' : e.action === 'item_reopened' ? 'reopened' : 'assigned';
    push({ id: `ev-${e.id}`, kind, projectId: p.id, itemId: e.itemId ?? undefined, title: p.code, detail: e.detail ?? '', createdAt: e.at.slice(0, 10) });
  }

  const order: Record<Alert['kind'], number> = {
    escalation: 0, due_request: 1, overdue: 2, health_changed: 3, report_due: 4, due_soon: 5, assigned: 6, due_changed: 7, due_declined: 8, reopened: 9, stale: 10,
  };
  return alerts.sort((a, b) => order[a.kind] - order[b.kind]);
}

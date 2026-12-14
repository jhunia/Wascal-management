/* ==========================================================================
   SERIALIZE: database rows → the Project shape the browser expects
   (src/types/domain.ts), cut down to what THIS viewer may see:
     full     → everything (budget only if permissions.seeBudget)
     limited  → general info + calendar (dates & titles) only
     none     → null (confidential, not on the team): never sent
   ========================================================================== */
import type { CountryCode, DeliverableType, ItemStatus, Project, ProjectStatus, ReportObligation } from '../../src/types/domain';
import { all, list, newId, run, type ItemRow, type ProjectRow } from './db';
import { accessTo, projectPermissions, projectRoleOf, type Viewer } from './access';
import { toISO, today } from '../../src/lib/day';

/** A project with everything attached, as read from the database. */
export interface DbProject {
  id: string;
  code: string;
  title: string;
  summary: string;
  programmeId: string;
  status: string;
  statusReason: string | null;
  statusChangedOn: string | null;
  confidential: boolean;
  start: string;
  end: string;
  budgetEUR: number;
  spentEUR: number;
  /** latest "Update spending" entry, if any */
  spending: { asOf: string; note: string | null; byId: string } | null;
  /** last day a person changed or updated anything on the project */
  lastUpdatedOn: string | null;
  countries: string;
  partners: string;
  members: { userId: string; role: string }[];
  funders: { funderId: string }[];
  workPackages: { id: string; code: string; title: string; leadId: string; start: string; end: string }[];
  items: (Omit<ItemRow, 'isMilestone'> & {
    isMilestone: boolean;
    extensions: { id: string; from: string; to: string; reason: string; funderRef: string | null; approvedBy: string; date: string }[];
    evidence: { id: string; label: string; url: string; addedBy: string; date: string }[];
    /** open "Ask to move due date" request, if any */
    dueRequest: { id: string; to: string; reason: string; byId: string; at: string } | null;
  })[];
}

const dueRequestOf = (r?: { id: string; toDate: string; reason: string; byId: string; at: string }) =>
  r ? { id: r.id, to: r.toDate, reason: r.reason, byId: r.byId, at: r.at } : null;

/** Loads projects (all, or one id) with their members, funders, plan, extensions and evidence. */
export async function loadProjects(id?: string): Promise<DbProject[]> {
  const where = id ? 'WHERE id = ?' : '';
  const where2 = id ? 'WHERE projectId = ?' : '';
  const args = id ? [id] : [];
  const projects = await all<ProjectRow>(`SELECT * FROM projects ${where} ORDER BY startDate`, ...args);
  if (!projects.length) return [];
  const members = await all<{ projectId: string; userId: string; role: string }>(`SELECT * FROM memberships ${where2}`, ...args);
  const funders = await all<{ projectId: string; funderId: string }>(`SELECT * FROM project_funders ${where2}`, ...args);
  const wps = await all<{ id: string; projectId: string; code: string; title: string; leadId: string; startDate: string; endDate: string }>(
    `SELECT * FROM work_packages ${where2} ORDER BY code`,
    ...args,
  );
  const items = await all<ItemRow>(`SELECT * FROM items ${where2} ORDER BY due`, ...args);
  const spends = await all<{ projectId: string; asOf: string; note: string | null; byId: string }>(
    `SELECT projectId, asOf, note, byId FROM spending_updates ${where2} ORDER BY at, id`,
    ...args,
  );
  const itemIds = new Set(items.map((i) => i.id));
  const exts = (await all<{ id: string; itemId: string; fromDate: string; toDate: string; reason: string; funderRef: string | null; approvedBy: string; date: string }>(
    'SELECT * FROM extensions ORDER BY date, id',
  )).filter((x) => itemIds.has(x.itemId));
  const reqs = (await all<{ id: string; itemId: string; toDate: string; reason: string; byId: string; at: string }>(
    `SELECT id, itemId, toDate, reason, byId, at FROM due_requests WHERE status = 'pending'`,
  )).filter((x) => itemIds.has(x.itemId));
  const evs = (await all<{ id: string; itemId: string; label: string; url: string; addedBy: string; date: string }>('SELECT * FROM evidence ORDER BY date, id')).filter((x) =>
    itemIds.has(x.itemId),
  );
  // FRESHNESS: the newest change by a person (History) or progress update
  const touched = new Map<string, string>();
  const note = (pid: string, day: string | null) => {
    if (day && day.slice(0, 10) > (touched.get(pid) ?? '')) touched.set(pid, day.slice(0, 10));
  };
  for (const r of await all<{ projectId: string; at: string }>(
    `SELECT projectId, MAX(at) AS at FROM activity WHERE actorId <> 'system' ${id ? 'AND projectId = ?' : ''} GROUP BY projectId`,
    ...args,
  )) note(r.projectId, r.at);
  for (const r of await all<{ projectId: string; d: string }>(`SELECT projectId, MAX(date) AS d FROM updates ${where2} GROUP BY projectId`, ...args)) {
    note(r.projectId, r.d);
  }

  return projects.map((p) => ({
    id: p.id,
    code: p.code,
    title: p.title,
    summary: p.summary,
    programmeId: p.programmeId,
    status: p.status,
    statusReason: p.statusReason,
    statusChangedOn: p.statusChangedOn,
    confidential: !!p.confidential,
    start: p.startDate,
    end: p.endDate,
    budgetEUR: p.budgetEUR,
    spentEUR: p.spentEUR,
    spending: spends.filter((x) => x.projectId === p.id).pop() ?? null, // newest last
    lastUpdatedOn: touched.get(p.id) ?? null,
    countries: p.countries,
    partners: p.partners,
    members: members.filter((m) => m.projectId === p.id).map(({ userId, role }) => ({ userId, role })),
    funders: funders.filter((f) => f.projectId === p.id).map(({ funderId }) => ({ funderId })),
    workPackages: wps
      .filter((w) => w.projectId === p.id)
      .map((w) => ({ id: w.id, code: w.code, title: w.title, leadId: w.leadId, start: w.startDate, end: w.endDate })),
    items: items
      .filter((i) => i.projectId === p.id)
      .map((i) => ({
        ...i,
        isMilestone: !!i.isMilestone,
        extensions: exts
          .filter((x) => x.itemId === i.id)
          .map((x) => ({ id: x.id, from: x.fromDate, to: x.toDate, reason: x.reason, funderRef: x.funderRef, approvedBy: x.approvedBy, date: x.date })),
        evidence: evs.filter((e) => e.itemId === i.id).map(({ id, label, url, addedBy, date }) => ({ id, label, url, addedBy, date })),
        dueRequest: dueRequestOf(reqs.find((x) => x.itemId === i.id)),
      })),
  }));
}

export function toProject(db: DbProject, v: Viewer): Project | null {
  const access = accessTo(v, db);
  if (access === 'none') return null;
  const can = projectPermissions(v, db);
  const lead = db.members.find((m) => m.role === 'lead')?.userId ?? '';
  const base = {
    id: db.id,
    code: db.code,
    title: db.title,
    summary: db.summary,
    programmeId: db.programmeId,
    funderIds: db.funders.map((f) => f.funderId),
    leadId: lead,
    countries: list<CountryCode>(db.countries),
    start: db.start,
    end: db.end,
    status: db.status as ProjectStatus,
    statusReason: db.statusReason ?? undefined,
    statusChangedOn: db.statusChangedOn ?? undefined,
    confidential: db.confidential,
    access,
    myRole: projectRoleOf(v, db),
    can,
  };

  if (access === 'limited') {
    return {
      ...base,
      teamIds: [],
      deputyIds: [],
      partners: [],
      budgetEUR: 0,
      spentEUR: 0,
      workPackages: [],
      deliverables: [],
      reports: [],
      calendar: db.items
        .filter((i) => i.status !== 'cancelled')
        .map((i) => ({
          id: i.id,
          code: i.itemType === 'report' ? 'RPT' : i.code,
          title: i.title,
          due: i.due,
          kind: i.itemType === 'report' ? 'report' : i.isMilestone ? 'milestone' : 'deliverable',
        })),
    };
  }

  const ext = (i: DbProject['items'][number]) =>
    i.extensions
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
      .map((x) => ({ from: x.from, to: x.to, reason: x.reason, approvedBy: x.approvedBy, date: x.date, funderRef: x.funderRef ?? undefined }));
  // open due-date request: shown when the item is still open
  const dreq = (i: DbProject['items'][number]) =>
    i.dueRequest && ['not_started', 'in_progress', 'blocked'].includes(i.status) ? i.dueRequest : undefined;
  const evid = (i: DbProject['items'][number]) => i.evidence.map((e) => ({ id: e.id, label: e.label, url: e.url, addedBy: e.addedBy, date: e.date }));

  return {
    ...base,
    teamIds: db.members.map((m) => m.userId),
    deputyIds: db.members.filter((m) => m.role === 'deputy').map((m) => m.userId),
    partners: list(db.partners),
    budgetEUR: can.seeBudget ? db.budgetEUR : 0,
    spentEUR: can.seeBudget ? db.spentEUR : 0,
    spentAsOf: can.seeBudget ? db.spending?.asOf : undefined,
    spentNote: can.seeBudget ? (db.spending?.note ?? undefined) : undefined,
    spentBy: can.seeBudget ? db.spending?.byId : undefined,
    lastUpdatedOn: db.lastUpdatedOn ?? undefined,
    workPackages: db.workPackages.map((w) => ({ id: w.id, code: w.code, title: w.title, leadId: w.leadId, start: w.start, end: w.end })),
    deliverables: db.items
      .filter((i) => i.itemType === 'deliverable')
      .sort((a, b) => a.due.localeCompare(b.due))
      .map((i) => ({
        id: i.id,
        code: i.code,
        title: i.title,
        type: i.type as DeliverableType,
        workPackageId: i.workPackageId ?? '',
        ownerId: i.ownerId,
        due: i.due,
        status: i.status as ItemStatus,
        progress: i.progress,
        isMilestone: i.isMilestone,
        completedOn: i.completedOn ?? undefined,
        extensions: ext(i),
        evidence: evid(i),
        dueRequest: dreq(i),
      })),
    reports: db.items
      .filter((i) => i.itemType === 'report')
      .sort((a, b) => a.due.localeCompare(b.due))
      .map((i) => ({
        id: i.id,
        title: i.title,
        kind: i.type as ReportObligation['kind'],
        ownerId: i.ownerId,
        due: i.due,
        status: i.status as ItemStatus,
        submittedOn: i.submittedOn ?? undefined,
        extensions: ext(i),
        evidence: evid(i),
        dueRequest: dreq(i),
      })),
  };
}

/** All projects this viewer may see (confidential ones they're not on are left out). */
export async function visibleProjects(v: Viewer): Promise<Project[]> {
  await activateStartedProjects();
  return (await loadProjects())
    .map((r) => toProject(r, v))
    .filter((p): p is Project => !!p);
}

export async function loadProject(id: string): Promise<DbProject | null> {
  return (await loadProjects(id))[0] ?? null;
}

/**
 * "Planned" projects whose start date has arrived become "active" by themselves,
 * so their deadlines start counting and alerts start (bug fix: they used to stay
 * "planned" and silent forever).
 */
export async function activateStartedProjects(): Promise<void> {
  const now = toISO(today());
  const due = await all<{ id: string }>("SELECT id FROM projects WHERE status = 'planned' AND startDate <= ?", now);
  for (const p of due) {
    await run("UPDATE projects SET status = 'active', statusChangedOn = ? WHERE id = ?", now, p.id);
    await run(
      'INSERT INTO activity (id, projectId, actorId, at, action, detail) VALUES (?, ?, ?, ?, ?, ?)',
      newId('act'), p.id, 'system', new Date().toISOString(), 'status_changed', 'planned → active (start date reached)',
    );
  }
}

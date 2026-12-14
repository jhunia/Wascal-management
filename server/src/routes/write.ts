/* ==========================================================================
   CHANGING routes (POST / PATCH / PUT / DELETE).
   Each one: 1) who is asking (identify)  2) are they allowed (projectFor /
   userPermissions)  3) is the input valid  4) change  5) write History.
   Error codes (e.g. "codeTaken") are translated by the browser (errors.*).
   ========================================================================== */
import type { FastifyInstance } from 'fastify';
import { all, newId, one, run, tx } from '../db';
import { identify, HttpError } from '../auth';
import { needsOverseerFor, userPermissions } from '../access';
import { log, need, projectFor, isISODate, str } from './common';
import { toISO, today } from '../../../src/lib/day';

const todayISO = () => toISO(today());
const ITEM_TYPES = ['report', 'dataset', 'model', 'policy_brief', 'publication', 'workshop', 'training', 'software', 'other'];
const REPORT_KINDS = ['technical', 'financial', 'final'];

/** Allowed status moves (same table as the browser's StatusSheet). */
const NEXT: Record<string, string[]> = {
  planned: ['active', 'on_hold', 'cancelled'],
  active: ['on_hold', 'closing', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  closing: ['closed', 'active'],
  closed: ['active'],
  cancelled: ['active'],
};

const userExists = async (id: string) => !!await one('SELECT id FROM users WHERE id = ?', id);

/** Funder names typed by people → funder ids (new names create a funder). */
export async function funderIds(names: unknown): Promise<string[]> {
  const ids: string[] = [];
  const existing = await all<{ id: string; name: string; short: string }>('SELECT * FROM funders');
  for (const raw of Array.isArray(names) ? names : []) {
    const name = str(raw, 120);
    if (!name) continue;
    const found = existing.find((f) => f.short.toLowerCase() === name.toLowerCase() || f.name.toLowerCase() === name.toLowerCase());
    let id = found?.id;
    if (!id) {
      id = newId('f');
      await run('INSERT INTO funders (id, name, short) VALUES (?, ?, ?)', id, name, name);
      existing.push({ id, name, short: name });
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Makes sure a person is on the team (owners of items must be). */
async function ensureMember(projectId: string, userId: string) {
  await run("INSERT OR IGNORE INTO memberships (projectId, userId, role) VALUES (?, ?, 'member')", projectId, userId);
}

const label = (i: { code: string; title: string }) => `${i.code} ${i.title}`.trim();

export async function writeRoutes(app: FastifyInstance) {
  // -------------------------------------------------------------------------
  // Create & edit projects
  // -------------------------------------------------------------------------
  app.post<{ Body: any }>('/api/projects', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).createProject) throw new HttpError(403, 'forbidden');
    const b: any = req.body ?? {};
    const code = str(b.code, 20).toUpperCase();
    need(code.length >= 2, 'codeRequired');
    need(!await one('SELECT id FROM projects WHERE upper(code) = ?', code), 'codeTaken');
    need(str(b.title), 'titleRequired');
    need(isISODate(b.start) && isISODate(b.end) && b.end > b.start, 'endBeforeStart');
    need(await one('SELECT id FROM programmes WHERE id = ?', str(b.programmeId)), 'programmeRequired');
    const leadId = str(b.leadId);
    need(await userExists(leadId), 'leadRequired');
    const funderNames = Array.isArray(b.funders) ? b.funders.filter((x: unknown) => str(x)) : [];
    need(funderNames.length > 0, 'funderRequired');

    const id = newId('p');
    await tx(async () => {
      const funders = await funderIds(funderNames);
      const wpIds = new Map<string, string>();
      for (const w of b.workPackages ?? []) wpIds.set(String(w.tempId), newId('wp'));
      const known = new Set((await all<{ id: string }>('SELECT id FROM users')).map((u) => u.id));
      const deputies: string[] = (b.deputyIds ?? []).filter((x: string) => x !== leadId && known.has(x));
      const owners = [...(b.deliverables ?? []), ...(b.reports ?? [])].map((x: any) => String(x.ownerId));
      const team = Array.from(new Set([leadId, ...deputies, ...(b.teamIds ?? []), ...owners])).filter((x) => x && known.has(x));

      await run(
        `INSERT INTO projects (id, code, title, summary, programmeId, status, confidential, startDate, endDate, budgetEUR, countries, partners)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, code, str(b.title, 200), str(b.summary), str(b.programmeId), b.start > todayISO() ? 'planned' : 'active', !!b.confidential,
        b.start, b.end, Math.max(0, Math.round(Number(b.budgetEUR) || 0)), JSON.stringify(b.countries ?? []),
        JSON.stringify((b.partners ?? []).map((x: unknown) => str(x, 120)).filter(Boolean)),
      );
      for (const f of funders) await run('INSERT INTO project_funders (projectId, funderId) VALUES (?, ?)', id, f);
      for (const u of team) {
        await run('INSERT INTO memberships (projectId, userId, role) VALUES (?, ?, ?)', id, u, u === leadId ? 'lead' : deputies.includes(u) ? 'deputy' : 'member');
      }
      for (const w of b.workPackages ?? []) {
        await run('INSERT INTO work_packages (id, projectId, code, title, leadId, startDate, endDate) VALUES (?, ?, ?, ?, ?, ?, ?)',
          wpIds.get(String(w.tempId)), id, str(w.code, 20), str(w.title, 200), str(w.leadId) || leadId, w.start, w.end);
      }
      for (const d of b.deliverables ?? []) {
        await run(`INSERT INTO items (id, projectId, itemType, code, title, type, workPackageId, ownerId, due, isMilestone)
             VALUES (?, ?, 'deliverable', ?, ?, ?, ?, ?, ?, ?)`,
          newId('dl'), id, str(d.code, 20), str(d.title, 200), ITEM_TYPES.includes(d.type) ? d.type : 'other',
          wpIds.get(String(d.wpTempId)) ?? null, str(d.ownerId) || leadId, d.due, !!d.isMilestone);
      }
      for (const r of b.reports ?? []) {
        await run(`INSERT INTO items (id, projectId, itemType, title, type, ownerId, due) VALUES (?, ?, 'report', ?, ?, ?, ?)`,
          newId('rp'), id, str(r.title, 200), REPORT_KINDS.includes(r.kind) ? r.kind : 'technical', str(r.ownerId) || leadId, r.due);
      }
    });
    await log(id, v.id, 'project_created', code);
    return { id };
  });

  app.patch<{ Params: { id: string }; Body: any }>('/api/projects/:id', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    const b: any = req.body ?? {};
    const touchesDetails = ['title', 'summary', 'programmeId', 'funders', 'countries', 'partners', 'start', 'end'].some((k) => k in b);
    if (touchesDetails && !can.manage) throw new HttpError(403, 'forbidden');
    // money comes from one place: only Finance changes the budget amount or "spent so far"
    const moneyChanges = ('budgetEUR' in b && Math.round(Number(b.budgetEUR) || 0) !== db.budgetEUR) || ('spentEUR' in b && Math.round(Number(b.spentEUR) || 0) !== db.spentEUR);
    if (moneyChanges && !can.editSpent) throw new HttpError(403, 'financeOnly');
    const start = 'start' in b ? b.start : db.start;
    const end = 'end' in b ? b.end : db.end;
    need(isISODate(start) && isISODate(end) && end > start, 'endBeforeStart');

    const sets: string[] = [];
    const vals: unknown[] = [];
    const changed: string[] = []; // field names, for History / the Updates tab
    const was: Record<string, unknown> = {
      title: db.title, summary: db.summary, programmeId: db.programmeId, countries: db.countries, partners: db.partners,
      startDate: db.start, endDate: db.end, budgetEUR: db.budgetEUR, spentEUR: db.spentEUR,
    };
    const set = (col: string, val: unknown) => {
      if (String(was[col]) === String(val)) return; // unchanged: don't write or log it
      sets.push(`${col} = ?`);
      vals.push(val);
      changed.push(col);
    };
    if ('title' in b) set('title', str(b.title, 200));
    if ('summary' in b) set('summary', str(b.summary));
    if ('programmeId' in b) set('programmeId', str(b.programmeId));
    if ('countries' in b) set('countries', JSON.stringify(b.countries ?? []));
    if ('partners' in b) set('partners', JSON.stringify((b.partners ?? []).map((x: unknown) => str(x, 120)).filter(Boolean)));
    if ('start' in b) set('startDate', start);
    if ('end' in b) set('endDate', end);
    if ('budgetEUR' in b) set('budgetEUR', Math.max(0, Math.round(Number(b.budgetEUR) || 0)));
    if ('spentEUR' in b) set('spentEUR', Math.max(0, Math.round(Number(b.spentEUR) || 0)));
    await tx(async () => {
      if (sets.length) await run(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`, ...vals, db.id);
      if ('funders' in b) {
        const ids = await funderIds(b.funders);
        need(ids.length > 0, 'funderRequired');
        const before = db.funders.map((f) => f.funderId).sort().join();
        if ([...ids].sort().join() !== before) changed.push('funders');
        await run('DELETE FROM project_funders WHERE projectId = ?', db.id);
        for (const f of ids) await run('INSERT INTO project_funders (projectId, funderId) VALUES (?, ?)', db.id, f);
      }
    });
    // only what really changed, as field names (the browser shows them in words;
    // amounts are left out so the budget stays private)
    if (changed.length) await log(db.id, v.id, 'project_edited', changed.join(', '));
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { status: string; reason?: string } }>('/api/projects/:id/status', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    // managers put on hold / resume / start closing; overseers (executives, the programme head) decide anything
    if (!can.manage && !can.changeLifecycle) throw new HttpError(403, 'forbidden');
    const to = str(req.body?.status);
    const reason = str(req.body?.reason, 500);
    need(NEXT[db.status]?.includes(to), 'invalidTransition');
    if (needsOverseerFor(db.status, to) && !can.changeLifecycle) throw new HttpError(403, 'overseerOnly');
    if (['on_hold', 'cancelled', 'closed'].includes(to)) need(reason.length >= 3, 'reasonRequired');
    await run('UPDATE projects SET status = ?, statusReason = ?, statusChangedOn = ? WHERE id = ?', to, reason || null, todayISO(), db.id);
    await log(db.id, v.id, 'status_changed', `${db.status} → ${to}${reason ? `: ${reason}` : ''}`);
    return { ok: true };
  });

  // Budget & spending: FINANCE ONLY. Records "spent so far" from the books, with the
  // date it is valid for and where it came from, and (optionally) corrects the budget.
  app.post<{ Params: { id: string }; Body: { amountEUR: number; asOf: string; note?: string; budgetEUR?: number } }>('/api/projects/:id/spending', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'editSpent');
    const amount = Math.round(Number(req.body?.amountEUR));
    const asOf = str(req.body?.asOf, 10);
    const note = str(req.body?.note, 300);
    need(Number.isFinite(amount) && amount >= 0, 'amountInvalid');
    need(isISODate(asOf) && asOf <= todayISO(), 'asOfInvalid');
    const budget = req.body?.budgetEUR === undefined ? db.budgetEUR : Math.round(Number(req.body.budgetEUR));
    need(Number.isFinite(budget) && budget >= 0, 'amountInvalid');
    if (budget !== db.budgetEUR) {
      await run('UPDATE projects SET budgetEUR = ? WHERE id = ?', budget, db.id);
      await log(db.id, v.id, 'project_edited', 'budgetEUR');
    }
    if (amount === db.spentEUR && budget !== db.budgetEUR && !note) return { ok: true }; // only the budget changed
    await tx(async () => {
      await run('UPDATE projects SET spentEUR = ? WHERE id = ?', amount, db.id);
      await run(
        'INSERT INTO spending_updates (id, projectId, amountEUR, asOf, note, byId, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        newId('sp'), db.id, amount, asOf, note || null, v.id, new Date().toISOString(),
      );
    });
    const before = db.spentEUR;
    await log(db.id, v.id, 'spending_updated', `€${before.toLocaleString('en')} → €${amount.toLocaleString('en')} (as of ${asOf})${note ? `: ${note}` : ''}`);
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { confidential: boolean } }>('/api/projects/:id/confidential', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'setConfidential');
    const on = !!req.body?.confidential;
    await tx(async () => {
      await run('UPDATE projects SET confidential = ? WHERE id = ?', on, db.id);
      // whoever hides it (an executive or the programme head) joins the team, so they
      // keep seeing it and can undo it; someone already on the team keeps their role
      if (on) await run('INSERT INTO memberships (projectId, userId, role) VALUES (?, ?, ?) ON CONFLICT(projectId, userId) DO NOTHING', db.id, v.id, 'member');
    });
    await log(db.id, v.id, 'confidential_changed', on ? 'on' : 'off');
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Team
  // -------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: { personId: string; role?: string } }>('/api/projects/:id/members', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const personId = str(req.body?.personId);
    need(await userExists(personId), 'personNotFound');
    const role = req.body?.role === 'deputy' ? 'deputy' : 'member';
    await run(
      'INSERT INTO memberships (projectId, userId, role) VALUES (?, ?, ?) ON CONFLICT(projectId, userId) DO UPDATE SET role = excluded.role',
      db.id, personId, role,
    );
    await log(db.id, v.id, 'member_added', personId, undefined, personId);
    return { ok: true };
  });

  /** Change someone's role on the project: deputy ↔ member. */
  app.put<{ Params: { id: string; personId: string }; Body: { role: string } }>('/api/projects/:id/members/:personId', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const m = db.members.find((x) => x.userId === req.params.personId);
    need(m && m.role !== 'lead', 'notMember');
    const role = req.body?.role === 'deputy' ? 'deputy' : 'member';
    await run('UPDATE memberships SET role = ? WHERE projectId = ? AND userId = ?', role, db.id, m!.userId);
    await log(db.id, v.id, 'member_added', `${m!.userId} → ${role}`, undefined, m!.userId);
    return { ok: true };
  });

  app.delete<{ Params: { id: string; personId: string }; Querystring: { reassignTo: string } }>('/api/projects/:id/members/:personId', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const leaving = req.params.personId;
    const to = str(req.query.reassignTo);
    const m = db.members.find((x) => x.userId === leaving);
    need(m, 'notMember');
    need(m!.role !== 'lead', 'cannotRemoveLead');
    need(to && to !== leaving && db.members.some((x) => x.userId === to), 'reassignToSelf');
    const open = db.items.filter((i) => i.ownerId === leaving && !['done', 'submitted', 'cancelled'].includes(i.status));
    const wps = db.workPackages.filter((w) => w.leadId === leaving);
    await tx(async () => {
      for (const i of open) await run('UPDATE items SET ownerId = ? WHERE id = ?', to, i.id);
      for (const w of wps) await run('UPDATE work_packages SET leadId = ? WHERE id = ?', to, w.id);
      await run('DELETE FROM memberships WHERE projectId = ? AND userId = ?', db.id, leaving);
    });
    await log(db.id, v.id, 'member_removed', `${leaving} (${open.length + wps.length} → ${to})`, undefined, to);
    return { moved: open.length + wps.length };
  });

  app.post<{ Params: { id: string }; Body: { personId: string } }>('/api/projects/:id/lead', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const personId = str(req.body?.personId);
    need(await userExists(personId), 'personNotFound');
    const old = db.members.find((m) => m.role === 'lead');
    await tx(async () => {
      if (old) await run("UPDATE memberships SET role = 'deputy' WHERE projectId = ? AND userId = ?", db.id, old.userId);
      await run(
        "INSERT INTO memberships (projectId, userId, role) VALUES (?, ?, 'lead') ON CONFLICT(projectId, userId) DO UPDATE SET role = 'lead'",
        db.id, personId,
      );
    });
    await log(db.id, v.id, 'lead_changed', personId, undefined, personId);
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Plan: work packages
  // -------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: any }>('/api/projects/:id/work-packages', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const b: any = req.body ?? {};
    need(str(b.code) && str(b.title), 'titleRequired');
    need(isISODate(b.start) && isISODate(b.end) && b.end > b.start, 'endBeforeStart');
    const code = str(b.code, 20);
    const title = str(b.title, 200);
    const leadId = str(b.leadId) || db.members.find((m) => m.role === 'lead')?.userId || v.id;
    if (b.id) {
      need(db.workPackages.some((w) => w.id === b.id), 'itemNotFound');
      await run('UPDATE work_packages SET code = ?, title = ?, leadId = ?, startDate = ?, endDate = ? WHERE id = ?', code, title, leadId, b.start, b.end, b.id);
      await log(db.id, v.id, 'wp_edited', `${code} ${title}`);
      return { id: b.id };
    }
    const id = newId('wp');
    await run('INSERT INTO work_packages (id, projectId, code, title, leadId, startDate, endDate) VALUES (?, ?, ?, ?, ?, ?, ?)', id, db.id, code, title, leadId, b.start, b.end);
    await log(db.id, v.id, 'wp_added', `${code} ${title}`);
    return { id };
  });

  app.delete<{ Params: { id: string; wpId: string }; Querystring: { moveTo?: string } }>('/api/projects/:id/work-packages/:wpId', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const wp = db.workPackages.find((w) => w.id === req.params.wpId);
    need(wp, 'itemNotFound');
    const moveTo = str(req.query.moveTo);
    await tx(async () => {
      if (moveTo) await run('UPDATE items SET workPackageId = ? WHERE workPackageId = ?', moveTo, wp!.id);
      else await run("UPDATE items SET status = 'cancelled' WHERE workPackageId = ?", wp!.id);
      await run('DELETE FROM work_packages WHERE id = ?', wp!.id);
    });
    await log(db.id, v.id, 'wp_removed', wp!.code);
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Plan: deliverables, milestones, funder reports
  // -------------------------------------------------------------------------
  app.post<{ Params: { id: string }; Body: any }>('/api/projects/:id/items', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const b: any = req.body ?? {};
    const isReport = b.itemType === 'report';
    const title = str(b.title, 200);
    need(title, 'titleRequired');
    const ownerId = str(b.ownerId);
    need(await userExists(ownerId), 'personNotFound');
    const code = isReport ? '' : str(b.code, 20);
    const type = isReport ? (REPORT_KINDS.includes(b.kind) ? b.kind : 'technical') : ITEM_TYPES.includes(b.type) ? b.type : 'other';
    const wpId = isReport ? null : str(b.workPackageId) || null;
    await ensureMember(db.id, ownerId); // owners must be on the team (bug fix C16)

    if (b.itemId) {
      const existing = db.items.find((i) => i.id === b.itemId);
      need(existing, 'itemNotFound');
      // due date is NOT changed here; only via /extend so it's recorded
      await run('UPDATE items SET code = ?, title = ?, type = ?, workPackageId = ?, ownerId = ?, isMilestone = ? WHERE id = ?',
        isReport ? existing!.code : code, title, type, isReport ? existing!.workPackageId : wpId, ownerId, isReport ? false : !!b.isMilestone, existing!.id);
      const reassigned = existing!.ownerId !== ownerId;
      await log(db.id, v.id, reassigned ? 'item_reassigned' : 'item_edited', label({ code, title }), existing!.id, reassigned ? ownerId : undefined);
      return { id: existing!.id };
    }
    if (!isReport) need(!db.items.some((i) => i.itemType === 'deliverable' && i.code.toUpperCase() === code.toUpperCase()), 'codeTaken');
    need(isISODate(b.due), 'dueRequired');
    const id = newId(isReport ? 'rp' : 'dl');
    await run(
      `INSERT INTO items (id, projectId, itemType, code, title, type, workPackageId, ownerId, due, isMilestone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, db.id, isReport ? 'report' : 'deliverable', code, title, type, wpId, ownerId, b.due, isReport ? false : !!b.isMilestone,
    );
    await log(db.id, v.id, 'item_added', label({ code, title }), id);
    if (ownerId !== v.id) await log(db.id, v.id, 'item_reassigned', label({ code, title }), id, ownerId);
    return { id };
  });

  app.delete<{ Params: { id: string; itemId: string } }>('/api/projects/:id/items/:itemId', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'deleteItems');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    await run('DELETE FROM items WHERE id = ?', it!.id);
    await log(db.id, v.id, 'item_removed', label(it!), it!.id);
    return { ok: true };
  });

  /**
   * Status of an item. No sign-off step: whoever is responsible closes it.
   *  owner or manager : start, block, unblock, mark done, report submitted
   *  manager          : funder accepted a report (done), cancel / restore
   *  REOPEN (done/submitted → in progress, e.g. marked done by mistake):
   *    deliverables and submitted reports: owner or manager
   *    reports the funder accepted (done): manager only
   *    logged as 'item_reopened'; the owner is told if someone else did it
   */
  app.post<{ Params: { id: string; itemId: string }; Body: { status: string; note?: string } }>('/api/projects/:id/items/:itemId/status', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    const to = str(req.body?.status);
    const note = str(req.body?.note, 500);
    const owner = it!.ownerId === v.id;
    const work = owner || can.update; // the owner, or whoever does the monthly updating
    let action = 'item_status';
    let target: string | undefined;
    let extra = '';
    const vals: unknown[] = [];

    const reopen = to === 'in_progress' && (it!.status === 'done' || it!.status === 'submitted');
    if (reopen) {
      if (!work) throw new HttpError(403, 'forbidden');
      if (it!.itemType === 'report' && it!.status === 'done' && !can.update) throw new HttpError(403, 'forbidden');
      action = 'item_reopened';
      extra = it!.itemType === 'report' ? ', submittedOn = NULL' : ', completedOn = NULL';
      if (!owner) target = it!.ownerId;
    } else if (to === 'in_progress' || to === 'blocked') {
      if (!work) throw new HttpError(403, 'forbidden');
    } else if (to === 'submitted') {
      need(it!.itemType === 'report', 'invalidTransition');
      if (!work) throw new HttpError(403, 'forbidden');
      extra = ', submittedOn = ?';
      vals.push(todayISO());
    } else if (to === 'done') {
      if (it!.itemType === 'report') {
        if (!can.update) throw new HttpError(403, 'forbidden'); // the funder accepted it
      } else {
        if (!work) throw new HttpError(403, 'forbidden');
        extra = ', progress = 100, completedOn = ?';
        vals.push(todayISO());
        if (!owner) target = it!.ownerId; // the owner sees who closed their item
      }
    } else if (to === 'cancelled' || to === 'not_started') {
      if (!can.manage) throw new HttpError(403, 'forbidden');
    } else {
      throw new HttpError(400, 'invalidTransition');
    }
    await run(`UPDATE items SET status = ?${extra} WHERE id = ?`, to, ...vals, it!.id);
    const detail = action === 'item_reopened' ? `${label(it!)}${note ? `: ${note}` : ''}` : `${label(it!)} → ${to}${note ? `: ${note}` : ''}`;
    await log(db.id, v.id, action, detail, it!.id, target);
    return { ok: true };
  });

  app.post<{ Params: { id: string; itemId: string }; Body: { newDue: string; reason: string; funderRef?: string } }>('/api/projects/:id/items/:itemId/extend', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    const newDue = req.body?.newDue;
    const reason = str(req.body?.reason, 500);
    need(isISODate(newDue), 'dueRequired');
    need(newDue !== it!.due, 'sameDate');
    need(reason.length >= 3, 'reasonRequired');
    await tx(async () => {
      await run('INSERT INTO extensions (id, itemId, fromDate, toDate, reason, funderRef, approvedBy, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        newId('ex'), it!.id, it!.due, newDue, reason, str(req.body?.funderRef, 200) || null, v.id, todayISO());
      await run('UPDATE items SET due = ? WHERE id = ?', newDue, it!.id);
      // a manager set the date themselves: any open request for this item is answered by that
      await run(`UPDATE due_requests SET status = 'replaced', decidedBy = ?, decidedAt = ? WHERE itemId = ? AND status = 'pending'`, v.id, new Date().toISOString(), it!.id);
    });
    await log(db.id, v.id, 'item_extended', `${label(it!)}: ${it!.due} → ${newDue} (${reason})`, it!.id, it!.ownerId);
    return { ok: true };
  });

  // ---- Ask to move due date -------------------------------------------------
  // The owner of an open item who isn't a manager ASKS for a new date. The
  // lead/deputy get an alert and approve (the date changes, recorded like any
  // other change of date) or decline (with an optional note). One open request
  // per item at a time.
  app.post<{ Params: { id: string; itemId: string }; Body: { newDue: string; reason: string } }>('/api/projects/:id/items/:itemId/due-request', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    if (it!.ownerId !== v.id || can.manage) throw new HttpError(403, 'forbidden');
    need(['not_started', 'in_progress', 'blocked'].includes(it!.status), 'itemNotOpen');
    const newDue = req.body?.newDue;
    const reason = str(req.body?.reason, 500);
    need(isISODate(newDue), 'dueRequired');
    need(newDue !== it!.due, 'sameDate');
    need(reason.length >= 3, 'reasonRequired');
    const open = await one<{ id: string }>(`SELECT id FROM due_requests WHERE itemId = ? AND status = 'pending'`, it!.id);
    need(!open, 'requestPending');
    await run(
      'INSERT INTO due_requests (id, projectId, itemId, fromDate, toDate, reason, byId, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      newId('dr'), db.id, it!.id, it!.due, newDue, reason, v.id, new Date().toISOString(),
    );
    await log(db.id, v.id, 'due_requested', `${label(it!)}: ${it!.due} → ${newDue} (${reason})`, it!.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string; reqId: string }; Body: { approve: boolean; note?: string } }>('/api/projects/:id/due-requests/:reqId', async (req) => {
    const v = await identify(req);
    const { db } = await projectFor(v, req.params.id, 'manage');
    const r = await one<{ id: string; itemId: string; toDate: string; reason: string; byId: string; status: string }>(
      'SELECT * FROM due_requests WHERE id = ? AND projectId = ?', req.params.reqId, db.id,
    );
    need(r, 'requestNotFound');
    need(r!.status === 'pending', 'requestAnswered');
    const it = db.items.find((i) => i.id === r!.itemId);
    need(it, 'itemNotFound');
    const note = str(req.body?.note, 300);
    const now = new Date().toISOString();
    if (req.body?.approve) {
      await tx(async () => {
        await run('INSERT INTO extensions (id, itemId, fromDate, toDate, reason, funderRef, approvedBy, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          newId('ex'), it!.id, it!.due, r!.toDate, r!.reason, null, v.id, todayISO());
        await run('UPDATE items SET due = ? WHERE id = ?', r!.toDate, it!.id);
        await run(`UPDATE due_requests SET status = 'approved', decidedBy = ?, decidedAt = ?, decisionNote = ? WHERE id = ?`, v.id, now, note || null, r!.id);
      });
      await log(db.id, v.id, 'item_extended', `${label(it!)}: ${it!.due} → ${r!.toDate} (${r!.reason})${note ? `: ${note}` : ''}`, it!.id, r!.byId);
    } else {
      await run(`UPDATE due_requests SET status = 'declined', decidedBy = ?, decidedAt = ?, decisionNote = ? WHERE id = ?`, v.id, now, note || null, r!.id);
      await log(db.id, v.id, 'due_request_declined', `${label(it!)}: ${r!.toDate}${note ? ` (${note})` : ''}`, it!.id, r!.byId);
    }
    return { ok: true };
  });

  app.post<{ Params: { id: string; itemId: string }; Body: { label: string; url: string } }>('/api/projects/:id/items/:itemId/evidence', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    if (it!.ownerId !== v.id && !can.update) throw new HttpError(403, 'forbidden');
    const url = str(req.body?.url, 1000);
    need(/^https?:\/\//i.test(url), 'badUrl');
    const name = str(req.body?.label, 200) || url;
    await run('INSERT INTO evidence (id, itemId, label, url, addedBy, date) VALUES (?, ?, ?, ?, ?, ?)', newId('ev'), it!.id, name, url, v.id, todayISO());
    await log(db.id, v.id, 'evidence_added', name, it!.id);
    return { ok: true };
  });

  app.delete<{ Params: { id: string; itemId: string; evId: string } }>('/api/projects/:id/items/:itemId/evidence/:evId', async (req) => {
    const v = await identify(req);
    const { db, can } = await projectFor(v, req.params.id, 'full');
    const it = db.items.find((i) => i.id === req.params.itemId);
    need(it, 'itemNotFound');
    const ev = it!.evidence.find((e) => e.id === req.params.evId);
    need(ev, 'itemNotFound');
    // Only the person who added it, or a manager, can remove a link.
    if (ev!.addedBy !== v.id && !can.update) throw new HttpError(403, 'forbidden');
    await run('DELETE FROM evidence WHERE id = ?', ev!.id);
    await log(db.id, v.id, 'evidence_removed', ev!.label, it!.id);
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Progress updates. Team members write text; only managers move the %.
  // -------------------------------------------------------------------------
  app.post<{ Body: any }>('/api/updates', async (req) => {
    const v = await identify(req);
    const b: any = req.body ?? {};
    const { db, can } = await projectFor(v, str(b.projectId), 'postUpdate');
    const summary = str(b.summary, 3000);
    need(summary.length >= 10, 'updateTooShort');
    const item = b.deliverableId ? db.items.find((i) => i.id === b.deliverableId && i.itemType === 'deliverable') : undefined;
    if (b.deliverableId) need(item, 'itemNotFound');
    let newProgress: number | undefined;
    if (b.newProgress !== undefined && b.newProgress !== null) {
      if (!can.setProgress) throw new HttpError(403, 'progressManagersOnly');
      newProgress = Math.max(0, Math.min(100, Math.round(Number(b.newProgress))));
    }
    const id = newId('up');
    await run(
      'INSERT INTO updates (id, projectId, authorId, date, summary, blockers, nextSteps, deliverableId, newProgress) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, db.id, v.id, todayISO(), summary, str(b.blockers) || null, str(b.nextSteps) || null, item?.id ?? null, newProgress ?? null,
    );
    if (item && newProgress !== undefined) {
      if (newProgress >= 100) {
        // 100% = finished
        await run("UPDATE items SET progress = ?, status = 'done', completedOn = ? WHERE id = ?", newProgress, todayISO(), item.id);
      } else if (newProgress > 0 && item.status === 'not_started') {
        await run("UPDATE items SET progress = ?, status = 'in_progress' WHERE id = ?", newProgress, item.id);
      } else await run('UPDATE items SET progress = ? WHERE id = ?', newProgress, item.id);
      await log(db.id, v.id, 'progress_changed', `${item.code} → ${newProgress}%`, item.id);
    }
    return { id };
  });

}

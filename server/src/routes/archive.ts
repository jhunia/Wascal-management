/* ==========================================================================
   PAST PROJECTS (archive): WASCAL projects from before the tracker, kept as
   a record for track-record tables, leadership numbers and memory.
     GET    /api/past-projects           everyone signed in (rules below)
     POST   /api/past-projects           add (no id) or edit (id)  manageArchive
     DELETE /api/past-projects/:id       remove a record           manageArchive
     POST   /api/past-projects/import    spreadsheet rows; commit=false only
                                         checks them (preview), commit=true saves
                                         them all, only if no row has an error
   Who sees what (also in src/access.ts):
     everyone signed in: title, funders, years, lead, results, links…
     budgets, WASCAL's share, grant numbers: leadership + finance only (others get 0 / '')
     confidential records: leadership + finance only
   They are a separate table on purpose: past projects can never show up in
   health, alerts, the Overview or My work.
   ========================================================================== */
import type { FastifyInstance } from 'fastify';
import type { CountryCode, PastKind, PastProject, PastRole } from '../../../src/types/domain';
import { all, newId, one, run, tx } from '../db';
import { identify, HttpError } from '../auth';
import { isLeadership, userPermissions, type Viewer } from '../access';
import { need, str } from './common';
import { funderIds } from './write';

interface PastRow {
  id: string; code: string; title: string; summary: string; programmeId: string | null; funderIds: string; startDate: string; endDate: string;
  budgetEUR: number; countries: string; partners: string; leadName: string; results: string; links: string; confidential: number;
  role: string; wascalShareEUR: number; grantNumber: string; kind: string; addedBy: string; addedAt: string;
}

/** Words accepted for WASCAL's role and the project type (English + French), in the form and the spreadsheet. */
const ROLES: Record<string, PastRole> = {
  lead: 'lead', coordinator: 'lead', coordinateur: 'lead', 'chef de file': 'lead', 'lead partner': 'lead', pilote: 'lead',
  partner: 'partner', partenaire: 'partner', 'co-applicant': 'partner',
  subcontractor: 'subcontractor', 'sous-traitant': 'subcontractor', contractor: 'subcontractor', prestataire: 'subcontractor',
};
const KINDS: Record<string, PastKind> = {
  research: 'research', recherche: 'research',
  capacity: 'capacity', 'capacity building': 'capacity', training: 'capacity', formation: 'capacity', education: 'capacity',
  advisory: 'advisory', consultancy: 'advisory', conseil: 'advisory', consultance: 'advisory',
  infrastructure: 'infrastructure',
  event: 'event', 'événement': 'event', evenement: 'event', conference: 'event', 'conférence': 'event',
  other: 'other', autre: 'other',
};

/** Country codes the app knows (same list as src/lib/countries.ts). */
const COUNTRIES = new Set(['BJ','BF','CV','CI','GM','GH','GN','ML','NE','NG','SN','SL','TG','DE']);

const seesMoney = (v: Viewer) => isLeadership(v) || v.role === 'finance';
const json = <T>(s: string, fallback: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

function toPast(r: PastRow, v: Viewer): PastProject {
  return {
    id: r.id,
    code: r.code,
    title: r.title,
    summary: r.summary,
    programmeId: r.programmeId ?? undefined,
    funderIds: json<string[]>(r.funderIds, []),
    start: r.startDate,
    end: r.endDate,
    budgetEUR: seesMoney(v) ? r.budgetEUR : 0,
    countries: json<CountryCode[]>(r.countries, []),
    partners: json<string[]>(r.partners, []),
    leadName: r.leadName,
    results: r.results,
    links: json<{ label: string; url: string }[]>(r.links, []),
    confidential: !!r.confidential,
    role: (r.role as PastRole) || '',
    wascalShareEUR: seesMoney(v) ? r.wascalShareEUR : 0,
    grantNumber: seesMoney(v) ? r.grantNumber : '',
    kind: (r.kind as PastKind) || '',
    addedBy: r.addedBy,
    addedAt: r.addedAt,
  };
}

/** "2014" → 2014-01-01 (start) / 2014-12-31 (end); "2014-05-01" stays. */
function dateOf(raw: unknown, end: boolean): string | null {
  const s = str(raw, 20);
  if (/^\d{4}$/.test(s)) return end ? `${s}-12-31` : `${s}-01-01`;
  if (/^\d{4}-\d{2}$/.test(s)) return end ? `${s}-28` : `${s}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}

const list = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw : String(raw ?? '').split(/[;,]/))
    .map((x) => str(x, 200))
    .filter(Boolean);

const safeUrl = (u: string) => /^https?:\/\//i.test(u);

/** Checks one record (from the form or a spreadsheet row). Returns the clean values + problems. */
async function check(
  b: Record<string, unknown>,
  ctx: { programmes: { id: string; short: string; name: string }[]; funders: { short: string; name: string }[]; codes: Set<string> },
) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const title = str(b.title, 300);
  if (!title) errors.push('titleRequired');
  const code = str(b.code, 60);
  if (code && ctx.codes.has(code.toLowerCase())) errors.push('codeTaken');
  const start = dateOf(b.start, false);
  const end = dateOf(b.end, true);
  if (!start || !end) errors.push('datesInvalid');
  else if (end < start) errors.push('endBeforeStart');

  let programmeId: string | null = null;
  const prog = str(b.programme ?? b.programmeId, 120).toLowerCase();
  if (prog) {
    const found = ctx.programmes.find((p) => [p.id, p.short, p.name].some((x) => x.toLowerCase() === prog));
    if (found) programmeId = found.id;
    else errors.push('programmeUnknown');
  }

  const funders = list(b.funders);
  for (const f of funders) {
    if (!ctx.funders.some((x) => x.short.toLowerCase() === f.toLowerCase() || x.name.toLowerCase() === f.toLowerCase())) warnings.push(`newFunder:${f}`);
  }

  const ctry = list(b.countries).map((c) => c.toUpperCase());
  const badCountry = ctry.filter((c) => !COUNTRIES.has(c));
  if (badCountry.length) errors.push(`countryUnknown:${badCountry.join(' ')}`);

  const budgetRaw = String(b.budgetEUR ?? '').replace(/[\s,€]/g, '');
  const budget = budgetRaw === '' ? 0 : Number(budgetRaw);
  if (!Number.isFinite(budget) || budget < 0) errors.push('budgetInvalid');

  const links: { label: string; url: string }[] = Array.isArray(b.links)
    ? (b.links as { label?: unknown; url?: unknown }[]).map((l) => ({ label: str(l.label, 120), url: str(l.url, 1000) })).filter((l) => l.url)
    : str(b.finalReportUrl, 1000)
      ? [{ label: 'Final report', url: str(b.finalReportUrl, 1000) }]
      : [];
  if (links.some((l) => !safeUrl(l.url))) errors.push('linkInvalid');

  const roleRaw = str(b.role, 40).toLowerCase();
  const role: PastRole | '' = roleRaw ? (ROLES[roleRaw] ?? (Object.values(ROLES).includes(roleRaw as PastRole) ? (roleRaw as PastRole) : '')) : '';
  if (roleRaw && !role) errors.push(`roleUnknown:${roleRaw}`);
  const kindRaw = str(b.kind ?? b.type, 40).toLowerCase();
  const kind: PastKind | '' = kindRaw ? (KINDS[kindRaw] ?? '') : '';
  if (kindRaw && !kind) errors.push(`kindUnknown:${kindRaw}`);
  const shareRaw = String(b.wascalShareEUR ?? '').replace(/[\s,€]/g, '');
  const share = shareRaw === '' ? 0 : Number(shareRaw);
  if (!Number.isFinite(share) || share < 0) errors.push('shareInvalid');
  else if (budget > 0 && share > budget) errors.push('shareOverBudget');

  const conf = b.confidential;
  const confidential = conf === true || /^(yes|oui|true|1)$/i.test(String(conf ?? ''));

  return {
    errors,
    warnings,
    value: {
      code,
      title,
      summary: str(b.summary, 4000),
      programmeId,
      funders,
      start: start ?? '',
      end: end ?? '',
      budgetEUR: Math.round(budget || 0),
      countries: ctry,
      partners: list(b.partners),
      leadName: str(b.leadName, 200),
      results: str(b.results, 4000),
      links,
      confidential,
      role,
      wascalShareEUR: Math.round(share || 0),
      grantNumber: str(b.grantNumber, 120),
      kind,
    },
  };
}

async function context(exceptId?: string) {
  const programmes = await all<{ id: string; short: string; name: string }>('SELECT id, short, name FROM programmes');
  const funders = await all<{ short: string; name: string }>('SELECT short, name FROM funders');
  const codes = new Set(
    [
      ...(await all<{ code: string; id: string }>('SELECT code, id FROM past_projects')).filter((r) => r.id !== exceptId).map((r) => r.code),
      ...(await all<{ code: string }>('SELECT code FROM projects')).map((r) => r.code),
    ]
      .filter(Boolean)
      .map((c) => c.toLowerCase()),
  );
  return { programmes, funders, codes };
}

type Clean = Awaited<ReturnType<typeof check>>['value'];

async function save(v: Viewer, c: Clean, id?: string) {
  const fids = await funderIds(c.funders);
  const cols = [
    c.code, c.title, c.summary, c.programmeId, JSON.stringify(fids), c.start, c.end, c.budgetEUR, JSON.stringify(c.countries),
    JSON.stringify(c.partners), c.leadName, c.results, JSON.stringify(c.links), c.confidential ? 1 : 0,
    c.role, c.wascalShareEUR, c.grantNumber, c.kind,
  ];
  if (id) {
    await run(
      `UPDATE past_projects SET code = ?, title = ?, summary = ?, programmeId = ?, funderIds = ?, startDate = ?, endDate = ?, budgetEUR = ?,
         countries = ?, partners = ?, leadName = ?, results = ?, links = ?, confidential = ?, role = ?, wascalShareEUR = ?,
         grantNumber = ?, kind = ? WHERE id = ?`,
      ...cols, id,
    );
    return id;
  }
  const nid = newId('pp');
  await run(
    `INSERT INTO past_projects (code, title, summary, programmeId, funderIds, startDate, endDate, budgetEUR, countries, partners, leadName,
       results, links, confidential, role, wascalShareEUR, grantNumber, kind, id, addedBy, addedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ...cols, nid, v.id, new Date().toISOString(),
  );
  return nid;
}

export async function archiveRoutes(app: FastifyInstance) {
  app.get('/api/past-projects', async (req) => {
    const v = await identify(req);
    const rows = await all<PastRow>('SELECT * FROM past_projects ORDER BY endDate DESC, title');
    return rows.filter((r) => !r.confidential || seesMoney(v)).map((r) => toPast(r, v));
  });

  app.post<{ Body: Record<string, unknown> & { id?: string } }>('/api/past-projects', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageArchive) throw new HttpError(403, 'forbidden');
    const id = str(req.body?.id) || undefined;
    if (id) need(await one('SELECT id FROM past_projects WHERE id = ?', id), 'notFound');
    // editing without seeing budgets must not wipe the budget: finance/leadership only reach here anyway
    const { errors, value } = await check(req.body ?? {}, await context(id));
    if (errors.length) throw new HttpError(400, errors[0].split(':')[0]);
    return { id: await tx(() => save(v, value, id)) };
  });

  app.delete<{ Params: { id: string } }>('/api/past-projects/:id', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageArchive) throw new HttpError(403, 'forbidden');
    await run('DELETE FROM past_projects WHERE id = ?', req.params.id);
    return { ok: true };
  });

  /** Spreadsheet import. Rows use the template's column names (see src/features/archive/template.ts). */
  app.post<{ Body: { rows: Record<string, unknown>[]; commit?: boolean } }>('/api/past-projects/import', async (req) => {
    const v = await identify(req);
    if (!userPermissions(v).manageArchive) throw new HttpError(403, 'forbidden');
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 2000) : [];
    need(rows.length > 0, 'noRows');
    const ctx = await context();
    const checked: Awaited<ReturnType<typeof check>>[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      const c = await check(r, ctx);
      const code = c.value.code.toLowerCase();
      if (code && seen.has(code)) c.errors.push('codeTwice');
      if (code) seen.add(code);
      checked.push(c);
    }
    const bad = checked.filter((c) => c.errors.length).length;
    let imported = 0;
    if (req.body?.commit && !bad) {
      await tx(async () => {
        for (const c of checked) {
          await save(v, c.value);
          imported++;
        }
      });
    }
    return {
      rows: checked.map((c, n) => ({ n: n + 1, title: c.value.title, errors: c.errors, warnings: c.warnings })),
      errors: bad,
      imported,
    };
  });
}

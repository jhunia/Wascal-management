/* ==========================================================================
   SEED: wipes the database and loads the demo data (people, programmes,
   funders, 11 projects, updates). All the writes go in ONE batch, so it is
   quick even on the cloud database.
   Run with:  npm run db:reset    (or Settings → Prototype tools → Reset)
   Deadlines are relative to the day you run it, so the demo always has
   overdue, this-week and upcoming items.
   ========================================================================== */
import { batch } from '../src/db';
import { people } from './seed/people';
import { funders, programmes } from './seed/reference';
import { buildProjects } from './seed/projects';
import { seedUpdates } from './seed/updates';
import { pastProjects } from './seed/past';

export async function seed(): Promise<void> {
  const writes: [string, ...unknown[]][] = [];
  const run = (sql: string, ...params: unknown[]) => void writes.push([sql, ...params]);
  {
    // Order matters: children before parents.
    for (const table of [
      'assistants', 'past_projects', 'alert_reads', 'due_requests', 'spending_updates', 'activity', 'updates', 'evidence', 'extensions', 'items', 'work_packages', 'memberships',
      'project_funders', 'projects', 'programme_heads', 'programmes', 'funders', 'users',
    ]) {
      run(`DELETE FROM ${table}`);
    }

    for (const p of people) {
      run('INSERT INTO users (id, email, name, title, unit, role, country) VALUES (?, ?, ?, ?, ?, ?, ?)', p.id, p.email, p.name, p.title, p.unit, p.role, p.country);
    }
    for (const p of people) for (const l of p.assists ?? []) run('INSERT INTO assistants (assistantId, leaderId) VALUES (?, ?)', p.id, l);
    for (const f of funders) run('INSERT INTO funders (id, name, short) VALUES (?, ?, ?)', f.id, f.name, f.short);
    for (const pg of programmes) {
      run('INSERT INTO programmes (id, name, short, kind) VALUES (?, ?, ?, ?)', pg.id, pg.name, pg.short, pg.kind);
      for (const u of pg.headIds) run('INSERT INTO programme_heads (programmeId, userId) VALUES (?, ?)', pg.id, u);
    }

    for (const p of buildProjects()) {
      run(
        `INSERT INTO projects (id, code, title, summary, programmeId, status, confidential, startDate, endDate, budgetEUR, spentEUR, countries, partners)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id, p.code, p.title, p.summary, p.programmeId, p.status, !!p.confidential, p.start, p.end, p.budgetEUR, p.spentEUR,
        JSON.stringify(p.countries), JSON.stringify(p.partners),
      );
      for (const f of p.funderIds) run('INSERT INTO project_funders (projectId, funderId) VALUES (?, ?)', p.id, f);
      const deputies = p.deputyIds ?? [];
      for (const u of Array.from(new Set([p.leadId, ...deputies, ...p.teamIds]))) {
        run('INSERT INTO memberships (projectId, userId, role) VALUES (?, ?, ?)', p.id, u, u === p.leadId ? 'lead' : deputies.includes(u) ? 'deputy' : 'member');
      }
      for (const w of p.workPackages) {
        run('INSERT INTO work_packages (id, projectId, code, title, leadId, startDate, endDate) VALUES (?, ?, ?, ?, ?, ?, ?)', w.id, p.id, w.code, w.title, w.leadId, w.start, w.end);
      }
      for (const d of p.deliverables) {
        run(
          `INSERT INTO items (id, projectId, itemType, code, title, type, workPackageId, ownerId, due, status, progress, isMilestone, completedOn)
           VALUES (?, ?, 'deliverable', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          d.id, p.id, d.code, d.title, d.type, d.workPackageId, d.ownerId, d.due, d.status, d.progress, d.isMilestone, d.completedOn,
        );
      }
      for (const r of p.reports) {
        run(`INSERT INTO items (id, projectId, itemType, title, type, ownerId, due, status) VALUES (?, ?, 'report', ?, ?, ?, ?, ?)`, r.id, p.id, r.title, r.kind, r.ownerId, r.due, r.status);
      }
      run('INSERT INTO activity (id, projectId, actorId, at, action, detail) VALUES (?, ?, ?, ?, ?, ?)', `seed-${p.id}`, p.id, p.leadId, `${p.start}T09:00:00`, 'project_created', p.code);
    }

    for (const u of seedUpdates) {
      run(
        'INSERT INTO updates (id, projectId, authorId, date, summary, blockers, nextSteps, deliverableId, newProgress) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        u.id, u.projectId, u.authorId, u.date, u.summary, u.blockers, u.nextSteps, u.deliverableId, u.newProgress,
      );
    }

    for (const pp of pastProjects) {
      run(
        `INSERT INTO past_projects (id, code, title, summary, programmeId, funderIds, startDate, endDate, budgetEUR, countries, partners, leadName,
           results, links, confidential, role, wascalShareEUR, grantNumber, kind, addedBy, addedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        pp.id, pp.code, pp.title, pp.summary, pp.programmeId, JSON.stringify(pp.funderIds), pp.start, pp.end, pp.budgetEUR,
        JSON.stringify(pp.countries), JSON.stringify(pp.partners), pp.leadName, pp.results, JSON.stringify(pp.links), pp.confidential ? 1 : 0,
        pp.role, pp.wascalShareEUR, pp.grantNumber, pp.kind,
        'u-kwame', '2026-12-01T09:00:00',
      );
    }
  }
  await batch(writes); // all or nothing
}

// Run directly (npm run db:reset) → seed and exit.
if (process.argv[1]?.replace(/\\/g, '/').endsWith('server/db/seed.ts')) {
  seed().then(
    () => console.log('✓ Database seeded with demo data'),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}

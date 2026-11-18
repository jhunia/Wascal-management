/* ==========================================================================
   SEED: wipes the database and loads the demo data (people, programmes,
   funders, 11 projects, updates, one pending project request).
   Run with:  npm run db:reset    (or Settings → Prototype tools → Reset)
   Deadlines are relative to the day you run it, so the demo always has
   overdue, this-week and upcoming items.
   ========================================================================== */
import { run, tx } from '../src/db';
import { people } from './seed/people';
import { funders, programmes } from './seed/reference';
import { buildProjects } from './seed/projects';
import { seedUpdates } from './seed/updates';
import { fromToday } from '../../src/lib/day';

export function seed(): void {
  tx(() => {
    // Order matters: children before parents.
    for (const table of [
      'alert_reads', 'activity', 'updates', 'evidence', 'extensions', 'items', 'work_packages', 'memberships',
      'project_funders', 'projects', 'project_requests', 'programme_heads', 'programmes', 'funders', 'users',
    ]) {
      run(`DELETE FROM ${table}`);
    }

    for (const p of people) {
      run('INSERT INTO users (id, email, name, title, unit, role, country) VALUES (?, ?, ?, ?, ?, ?, ?)', p.id, p.email, p.name, p.title, p.unit, p.role, p.country);
    }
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

    // A pending request from ICT, to show the request → approval flow.
    run(
      `INSERT INTO project_requests (id, title, description, reason, programmeId, proposedLeadId, countries, expectedStart, requestedById, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      'rq-wadi',
      'Upgrade the WADI data portal',
      'Move the WASCAL data portal to a new platform with single sign-on and an API for partner universities.',
      'The current portal is slow and partners keep asking for direct data access.',
      'pr-cicles',
      'u-kossi',
      JSON.stringify(['BF', 'GH']),
      fromToday(60),
      'u-kossi',
      new Date(Date.now() - 3 * 864e5).toISOString(),
    );
  });
}

// Run directly (npm run db:reset) → seed and exit.
if (process.argv[1]?.replace(/\\/g, '/').endsWith('server/db/seed.ts')) {
  seed();
  console.log('✓ Database seeded with demo data');
}

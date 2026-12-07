/* ==========================================================================
   PROJECT → SUMMARY: the first thing you see on a project. One question:
   how is it going, and what is next?
     Left  : Where it stands (% done vs. where it should be by now, plus
             Late / Due this month / Done) · Coming up (next 5 dated items,
             with owners) · Latest update (with what is blocked and next)
     Right : About · Key facts (lead, programme, funders, budget, dates,
             countries) · Team
   "Where it should be" = how much of the project's time has passed
   (timeElapsedPct in src/lib/health.ts).
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { DeadlineItem, Project } from '@/types/domain';
import { budgetSpentPct, deadlinesOf, dueWithin, isItemOpen, overdueCount, projectHealth, projectProgress, timeElapsedPct } from '@/lib/health';
import { formatDate, formatShort } from '@/lib/dates';
import { countries } from '@/lib/countries';
import { money } from '@/lib/cx';
import { usePrefs } from '@/settings/PrefsContext';
import { useLookup, useUpdates } from '@/api/hooks';
import { useAuth } from '@/auth/AuthContext';
import { canPostUpdate } from '@/lib/permissions';
import { useComposer } from '@/layout/Composer';
import { NotePencil } from '@phosphor-icons/react';
import { Avatar, AvatarStack, Card } from '@/ui';
import { WorkList } from '@/features/shared/WorkList';
import { DecisionList } from '@/features/shared/DecisionList';
import { SpendingSheet } from '../sheets/SpendingSheet';
import l from '@/features/shared/layout.module.css';
import s from './SummaryTab.module.css';

const COMING_UP = 5;

export function SummaryTab({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { prefs } = usePrefs();
  const { person, programme, funder } = useLookup();
  const { data: updates } = useUpdates(p.id);
  const { user } = useAuth();
  const { openComposer } = useComposer();
  const paused = p.status === 'on_hold' || p.status === 'cancelled' || p.status === 'closed';
  const canPost = canPostUpdate(user!, p) && !paused;
  const [spendingOpen, setSpendingOpen] = useState(false);

  const pct = projectProgress(p);
  const elapsed = timeElapsedPct(p);
  const health = projectHealth(p);
  const started = health !== 'not_started';
  const gap = pct - elapsed;
  const standKey = !started ? 'notStarted' : gap > 5 ? 'ahead' : gap >= -5 ? 'onPace' : gap >= -15 ? 'littleBehind' : 'behind';

  const items = deadlinesOf(p);
  const done = items.filter((i) => i.status === 'done' || i.status === 'submitted').length;
  const upcoming = items
    .filter((i) => isItemOpen(i.status))
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, COMING_UP);

  // second line of a "Coming up" row: the work package, or the funder for a report
  const subOf = (i: DeadlineItem) => {
    if (i.kind === 'report') return p.funderIds.map((f) => funder(f)?.short).join(', ');
    const wp = p.workPackages.find((w) => w.id === p.deliverables.find((d) => d.id === i.id)?.workPackageId);
    return wp ? `${wp.code} · ${wp.title}` : undefined;
  };

  const latest = updates?.[0];
  const team = [p.leadId, ...p.deputyIds, ...p.teamIds].filter((id, n, a) => a.indexOf(id) === n);

  return (
    <div className={l.split}>
      <div className={l.stack}>
        {/* Due-date requests waiting for the lead/deputy (or leadership) */}
        {p.can.manage && <DecisionList items={items.filter((i) => i.asked && isItemOpen(i.status))} title={t('dueRequest.waitingTitle')} />}

        {/* Where it stands */}
        <section className={s.panel}>
          <div className={s.stand}>
            <div className={s.big}>
              <b>{pct}%</b>
              <span>{t('summary.done')}</span>
            </div>
            <div className={s.bar} role="img" aria-label={t('summary.barLabel', { pct, elapsed })}>
              <i style={{ width: `${pct}%` }} />
              {started && <b style={{ left: `${elapsed}%` }} />}
            </div>
            <p className={standKey === 'behind' || standKey === 'littleBehind' ? s.warnText : undefined}>
              {t(`summary.stand.${standKey}`, { elapsed, date: formatDate(p.start) })}
            </p>
          </div>
          <div className={s.trio}>
            <div className={overdueCount(p) ? s.trioLate : undefined}>
              <b>{overdueCount(p)}</b>
              <small>{t('summary.late')}</small>
            </div>
            <div>
              <b>{dueWithin(p, 30)}</b>
              <small>{t('summary.dueMonth')}</small>
            </div>
            <div>
              <b>{done}</b>
              <small>{t('summary.doneCount')}</small>
            </div>
          </div>
        </section>

        {/* Coming up */}
        <section>
          <div className={s.head}>
            <h2>{t('summary.comingUp')}</h2>
            <Link to={`/projects/${p.id}/deliverables`}>{t('summary.allWork')}</Link>
          </div>
          {upcoming.length ? (
            <WorkList items={upcoming} showProject={false} showOwner subOf={subOf} />
          ) : (
            <p className={s.empty}>{t('project.nothingSoon')}</p>
          )}
        </section>

        {/* Latest update */}
        <section>
          <div className={s.head}>
            <h2>{t('summary.latest')}</h2>
            <span className={s.headLinks}>
              {canPost && (
                <button className={s.postLink} onClick={() => openComposer({ projectId: p.id })}>
                  <NotePencil size={15} weight="bold" /> {t('updates.post')}
                </button>
              )}
              <Link to={`/projects/${p.id}/updates`}>{t('summary.allUpdates')}</Link>
            </span>
          </div>
          <div className={s.panel}>
            {latest ? (
              <div className={s.quote}>
                <div className={s.who}>
                  <Avatar person={person(latest.authorId)} size={36} />
                  <div>
                    <b>{person(latest.authorId)?.name}</b>
                    <small>{formatShort(latest.date)}</small>
                  </div>
                </div>
                <p>{latest.summary}</p>
                {latest.blockers && (
                  <p className={s.blocked}>
                    <b>{t('summary.blocked')}</b> {latest.blockers}
                  </p>
                )}
                {latest.nextSteps && (
                  <p className={s.next}>
                    <b>{t('summary.next')}</b> {latest.nextSteps}
                  </p>
                )}
              </div>
            ) : (
              <p className={s.empty}>{t('updates.none')}</p>
            )}
          </div>
        </section>
      </div>

      <div className={l.stack}>
        {p.summary && (
          <Card title={t('summary.about')}>
            <p className={s.about}>{p.summary}</p>
          </Card>
        )}

        <Card title={t('summary.facts')}>
          <dl className={s.facts}>
            <div>
              <dt>{t('project.lead')}</dt>
              <dd>{person(p.leadId)?.name}</dd>
            </div>
            <div>
              <dt>{t('project.programme')}</dt>
              <dd>{programme(p.programmeId)?.name}</dd>
            </div>
            <div>
              <dt>{t('project.funders')}</dt>
              <dd>{p.funderIds.map((f) => funder(f)?.short).join(', ') || '—'}</dd>
            </div>
            {p.can.seeBudget && (
              <div>
                <dt>{t('summary.budget')}</dt>
                <dd>
                  {money(p.budgetEUR)}
                  <small>{t('summary.spent', { amount: money(p.spentEUR), pct: budgetSpentPct(p) })}</small>
                  {p.spentAsOf && <small>{t('spending.asOfShort', { date: formatDate(p.spentAsOf) })}</small>}
                  {p.can.editSpent && (
                    <button className={s.postLink} onClick={() => setSpendingOpen(true)}>
                      {t('spending.menu')}
                    </button>
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt>{t('project.dates')}</dt>
              <dd>
                {formatDate(p.start)} – {formatDate(p.end)}
              </dd>
            </div>
            <div>
              <dt>{t('project.countries')}</dt>
              <dd>{p.countries.map((c) => countries[c]?.[prefs.language] ?? c).join(', ') || '—'}</dd>
            </div>
          </dl>
        </Card>

        <Card
          title={t('project.tab.team')}
          actions={
            <Link to={`/projects/${p.id}/team`} className={s.link}>
              {t('summary.seeTeam')}
            </Link>
          }
        >
          <div className={s.team}>
            <AvatarStack people={team.map((id) => person(id))} max={6} />
            <small>{t('summary.people', { count: team.length })}</small>
          </div>
        </Card>
      </div>
      {spendingOpen && <SpendingSheet project={p} onClose={() => setSpendingOpen(false)} />}
    </div>
  );
}

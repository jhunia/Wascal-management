/* ==========================================================================
   OVERVIEW  (/portfolio): management's view of every project.
   Built for a director who opens it once a week and wants to know where to
   look, so problems come first:
     Header : one sentence ("10 active projects worth €9.37M. 7 are on track
              and 3 need attention") · programme filter · Table / Timeline
     1. Needs attention: at-risk and off-track projects, each with the reason
        in plain words ("Field report is 11 days late") and who leads it
        + projects nobody has updated for 30 days (the data may be out of date)
     2. All projects: a plain table (Project, Lead, Health, Progress, Next
        deadline, Updated, Budget), problem projects first. "Timeline" swaps the table
        for the deadline timeline (features/shared/DeadlineStrip.tsx).
     Phone : three numbers (on track / at risk / off track), then two lists.
   Health colours come from src/lib/health.ts (projectHealth).
   ========================================================================== */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CaretRight } from '@phosphor-icons/react';
import type { Health, Project } from '@/types/domain';
import { useDeadlines, useLookup, useProjects } from '@/api/hooks';
import { budgetSpentPct, burnGap, deadlinesOf, isItemOpen, overdueCount, projectHealth, projectProgress, timeElapsedPct } from '@/lib/health';
import { daysUntil, formatShort } from '@/lib/dates';
import { money } from '@/lib/cx';
import { Avatar, Card, FilterSelect, HealthBadge, PageHeader, ProgressBar, Segmented, SkeletonRows } from '@/ui';
import { DeadlineStrip } from '@/features/shared/DeadlineStrip';
import { nextDeadline } from '@/features/shared/ProjectCard';
import { whenOf } from '@/features/shared/WorkList';
import w from '@/features/shared/WorkList.module.css';
import s from './DashboardPage.module.css';

const HEALTH_ORDER: Record<Health, number> = { off_track: 0, at_risk: 1, on_track: 2, not_started: 3, inactive: 4 };
/** A project nobody has updated for this many days needs a look: its figures may be out of date. */
export const STALE_DAYS = 30;
/** Days since the project was last updated (null = never). */
export const daysSinceUpdate = (p: Project): number | null => (p.lastUpdatedOn ? -daysUntil(p.lastUpdatedOn) : null);
export const isStale = (p: Project) => {
  const d = daysSinceUpdate(p);
  return p.status !== 'on_hold' && (d === null || d > STALE_DAYS);
};
const FIRST_ROWS = 8; // the table shows this many, then "Show all"

type View = 'table' | 'timeline';
type T = (k: string, o?: Record<string, unknown>) => string;

/** Why a project needs attention, in plain words. */
function reasonOf(p: Project, t: T): string {
  const late = deadlinesOf(p)
    .filter((i) => isItemOpen(i.status) && daysUntil(i.due) < 0)
    .sort((a, b) => a.due.localeCompare(b.due));
  if (late.length) {
    const first = t('portfolio.reasonLate', { title: late[0].title, count: -daysUntil(late[0].due) });
    return late.length > 1 ? `${first} ${t('portfolio.reasonMore', { count: late.length - 1 })}` : first;
  }
  if (burnGap(p) > 15) {
    return p.can.seeBudget ? t('portfolio.reasonBurn', { spent: budgetSpentPct(p), time: timeElapsedPct(p) }) : t('portfolio.reasonBurnHidden');
  }
  if (isStale(p)) {
    const d = daysSinceUpdate(p);
    return d === null ? t('portfolio.reasonNeverUpdated') : t('portfolio.reasonStale', { count: d });
  }
  return '';
}

/** "3 Dec" when recent; "45 days ago" in red when nobody has updated it for a month. */
export function Updated({ p }: { p: Project }) {
  const { t } = useTranslation();
  const d = daysSinceUpdate(p);
  if (d === null) return <span className={s.red}>{t('portfolio.never')}</span>;
  if (isStale(p)) return <span className={s.red}>{t('portfolio.daysAgo', { count: d })}</span>;
  return <span>{d === 0 ? t('portfolio.today') : formatShort(p.lastUpdatedOn!)}</span>;
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { data: projects, isLoading } = useProjects();
  const { data: deadlines } = useDeadlines();
  const { programmes, programme, person } = useLookup();
  const [prog, setProg] = useState('all');
  const [view, setView] = useState<View>('table');
  const [showAll, setShowAll] = useState(false);

  // Projects this person oversees or works on (full access only). Cancelled and
  // closed projects are left out; on-hold ones sit at the bottom, greyed.
  const list = useMemo(
    () =>
      (projects ?? [])
        .filter((p) => p.access === 'full' && p.status !== 'closed' && p.status !== 'cancelled')
        .filter((p) => prog === 'all' || p.programmeId === prog)
        .sort((a, b) => HEALTH_ORDER[projectHealth(a)] - HEALTH_ORDER[projectHealth(b)] || overdueCount(b) - overdueCount(a)),
    [projects, prog],
  );

  const count = (h: Health) => list.filter((p) => projectHealth(p) === h).length;
  const active = list.filter((p) => projectHealth(p) !== 'inactive');
  const attention = list.filter((p) => ['off_track', 'at_risk'].includes(projectHealth(p)) || (projectHealth(p) !== 'inactive' && isStale(p)));
  const budget = active.reduce((sum, p) => sum + p.budgetEUR, 0);
  const rows = showAll || list.length <= FIRST_ROWS + 1 ? list : list.slice(0, FIRST_ROWS);

  // "10 active projects worth €9.37M. 7 are on track and 3 need attention."
  const lede = (
    <>
      <b>{t('portfolio.ledeCount', { count: active.length })}</b> {t('portfolio.ledeWorth', { budget: money(budget) })}{' '}
      {attention.length ? (
        <>
          {t('portfolio.ledeOk', { count: count('on_track') })} <span className={s.red}>{t('portfolio.ledeAttention', { count: attention.length })}</span>.
        </>
      ) : (
        t('portfolio.ledeAllOk')
      )}
    </>
  );

  return (
    <>
      <PageHeader
        eyebrow={t('nav.portfolio')}
        title={t('portfolio.title')}
        lede={lede}
        actions={
          <div className={s.controls}>
            <FilterSelect label={t('filters.programme')} value={prog} onChange={setProg}>
              <option value="all">{t('filters.allProgrammes')}</option>
              {programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </FilterSelect>
            <span className={s.viewSwitch}>
              <Segmented<View>
                label={t('portfolio.view')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'table', label: t('portfolio.table') },
                  { value: 'timeline', label: t('portfolio.timeline') },
                ]}
              />
            </span>
          </div>
        }
      />

      {/* Phone only: three numbers */}
      <div className={s.sum}>
        <div>
          <b>{count('on_track')}</b>
          <small>{t('health.on_track')}</small>
        </div>
        <div className={s.sumWarn}>
          <b>{count('at_risk')}</b>
          <small>{t('health.at_risk')}</small>
        </div>
        <div className={s.sumRisk}>
          <b>{count('off_track')}</b>
          <small>{t('health.off_track')}</small>
        </div>
      </div>

      {isLoading ? (
        <Card flush>
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className={w.list}>
          {attention.length > 0 && (
            <section className={w.group}>
              <h2 className={`${w.head} ${w.headLate}`}>
                {t('portfolio.attention')}
                <span className={w.n}>{attention.length}</span>
              </h2>
              <ul className={w.panel}>
                {attention.map((p) => (
                  <li key={p.id}>
                    <Link to={`/projects/${p.id}`} className={s.att}>
                      <HealthBadge health={projectHealth(p)} />
                      <span className={s.attWhat}>
                        <b>
                          {p.code} · {p.title}
                        </b>
                        <small className={s.why}>{reasonOf(p, t)}</small>
                      </span>
                      <span className={s.attLead}>
                        <Avatar person={person(p.leadId)} size={28} />
                        <span>{person(p.leadId)?.name}</span>
                      </span>
                      <CaretRight size={16} className={w.chev} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={w.group}>
            <h2 className={w.head}>
              {t('portfolio.all')}
              <span className={w.n}>{list.length}</span>
              {view === 'table' && <small className={s.sorted}>{t('portfolio.sorted')}</small>}
            </h2>

            {view === 'timeline' ? (
              <Card flush>
                <DeadlineStrip projects={list} items={deadlines ?? []} ahead={90} />
              </Card>
            ) : (
              <div className={w.panel}>
                {/* Laptop: table */}
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th>{t('portfolio.col.project')}</th>
                        <th>{t('portfolio.col.lead')}</th>
                        <th>{t('portfolio.col.health')}</th>
                        <th>{t('portfolio.col.progress')}</th>
                        <th>{t('portfolio.col.next')}</th>
                        <th>{t('portfolio.col.updated')}</th>
                        <th className={s.num}>{t('portfolio.col.budget')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((p) => {
                        const h = projectHealth(p);
                        const next = nextDeadline(p);
                        const when = next ? whenOf(next.due, t) : null;
                        const lead = person(p.leadId);
                        const pct = projectProgress(p);
                        return (
                          <tr key={p.id} data-inactive={h === 'inactive' || undefined}>
                            <td>
                              <Link to={`/projects/${p.id}`} className={s.pcell}>
                                <b>{p.title}</b>
                                <small>
                                  {p.code} · {programme(p.programmeId)?.short}
                                </small>
                              </Link>
                            </td>
                            <td>
                              <span className={s.lead}>
                                <Avatar person={lead} size={26} />
                                <span>{lead?.name}</span>
                              </span>
                            </td>
                            <td>
                              <HealthBadge health={h} />
                            </td>
                            <td className={s.bar}>
                              <ProgressBar
                                value={pct}
                                marker={h === 'not_started' || h === 'inactive' ? undefined : timeElapsedPct(p)}
                                label={<span className={s.pct}>{pct}%</span>}
                              />
                            </td>
                            <td className={s.next}>
                              {when ? <span className={w[when.tone]}>{when.text}</span> : <span className="muted">—</span>}
                            </td>
                            <td className={s.next}>
                              <Updated p={p} />
                            </td>
                            <td className={`${s.num} ${s.money}`}>{p.can.seeBudget ? money(p.budgetEUR) : <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phone: plain list */}
                <ul className={s.plist}>
                  {rows.map((p) => {
                    const next = nextDeadline(p);
                    const when = next ? whenOf(next.due, t) : null;
                    return (
                      <li key={p.id}>
                        <Link to={`/projects/${p.id}`} className={s.prow}>
                          <span className={s.attWhat}>
                            <b>{p.title}</b>
                            <small>
                              <HealthBadge health={projectHealth(p)} />
                              {when && (
                                <span className={w[when.tone]}>
                                  · {when.tone === 'late' ? when.text : t('portfolio.nextShort', { when: when.text })}
                                </span>
                              )}
                            </small>
                          </span>
                          <CaretRight size={16} className={w.chev} aria-hidden />
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                {rows.length < list.length ? (
                  <button className={w.more} onClick={() => setShowAll(true)}>
                    {t('portfolio.showAll', { count: list.length })}
                  </button>
                ) : (
                  <p className={s.note}>{t('portfolio.markerNote')}</p>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

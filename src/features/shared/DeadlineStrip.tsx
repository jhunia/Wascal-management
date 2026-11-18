/* ==========================================================================
   DEADLINE RADAR (Portfolio page): every project's deadlines on one timeline.
     • one lane per project: code, title, overdue count
     • window: 2 weeks back → 30 / 60 / 90 days ahead; the past is shaded,
       months are banded, weeks are ticked, the ochre line is today
     • markers: ● deliverable  ◆ milestone  ■ funder report, coloured by urgency
     • deadlines that fall close together are grouped into one numbered bubble
     • hover / focus a marker → a card with what is due, when, status, owner;
       click → opens the item (or the bubble's first item)
   Plain HTML + percentages, so it stretches to any width; scrolls sideways on phones.
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { addDays, startOfMonth, startOfWeek } from 'date-fns';
import type { DeadlineItem, Project } from '@/types/domain';
import { daysUntil, formatShort, relativeDue, today, toISO, urgencyOf, type Urgency } from '@/lib/dates';
import { isItemOpen, overdueCount, projectHealth } from '@/lib/health';
import { useLookup } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { HealthBadge, StatusPill } from '@/ui';
import { cx } from '@/lib/cx';
import s from './DeadlineStrip.module.css';

const PAST = 14;
const RANK: Record<Urgency, number> = { overdue: 0, urgent: 1, soon: 2, later: 3, done: 4 };

interface Cluster {
  left: number;
  items: DeadlineItem[];
  worst: Urgency;
}

export function DeadlineStrip({ projects, items, ahead = 90 }: { projects: Project[]; items: DeadlineItem[]; ahead?: number }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const { openItem } = useItemPanel();
  const [hover, setHover] = useState<{ lane: string; cluster: Cluster } | null>(null);

  const span = PAST + ahead;
  const pos = (iso: string) => ((daysUntil(iso) + PAST) / span) * 100;
  const todayPos = pos(toISO(today()));
  const first = addDays(today(), -PAST);

  // Month bands + labels
  const months: { left: number; width: number; label: string; odd: boolean }[] = [];
  let m = startOfMonth(first);
  let k = 0;
  while (daysUntil(toISO(m)) <= ahead) {
    const next = startOfMonth(addDays(m, 32));
    const l = Math.max(0, pos(toISO(m)));
    const r = Math.min(100, pos(toISO(next)));
    if (r > l) months.push({ left: l, width: r - l, label: formatShort(toISO(m)).replace(/^\d+\s*/, ''), odd: k % 2 === 1 });
    m = next;
    k++;
  }
  // Week ticks (Mondays)
  const weeks: number[] = [];
  for (let w = startOfWeek(first, { weekStartsOn: 1 }); daysUntil(toISO(w)) <= ahead; w = addDays(w, 7)) {
    const p = pos(toISO(w));
    if (p > 0 && p < 100) weeks.push(p);
  }

  const lanes = projects
    .map((p) => {
      const rows = items
        .filter((i) => i.projectId === p.id && !i.limited && daysUntil(i.due) >= -PAST && daysUntil(i.due) <= ahead)
        .sort((a, b) => a.due.localeCompare(b.due));
      // group deadlines closer than ~1.6% of the width into one bubble
      const clusters: Cluster[] = [];
      for (const r of rows) {
        const left = pos(r.due);
        const u = urgencyOf(r.due, !isItemOpen(r.status));
        const last = clusters[clusters.length - 1];
        if (last && left - last.left < 1.6) {
          last.items.push(r);
          if (RANK[u] < RANK[last.worst]) last.worst = u;
        } else clusters.push({ left, items: [r], worst: u });
      }
      return { p, clusters };
    })
    .filter((l) => l.clusters.length);

  if (!lanes.length) return <p className={s.empty}>{t('portfolio.noDeadlines')}</p>;

  return (
    <div className={s.scroller}>
      <div className={s.strip} onMouseLeave={() => setHover(null)}>
        {/* time axis */}
        <div className={s.row}>
          <div className={s.labelHead}>{t('portfolio.col.project')}</div>
          <div className={s.axis}>
            {months.map((mo) => (
              <span key={mo.left} className={s.monthLabel} style={{ left: `${mo.left}%`, width: `${mo.width}%` }}>
                {mo.label}
              </span>
            ))}
            <span className={s.todayLabel} style={{ left: `${todayPos}%` }}>
              {t('due.todayShort')}
            </span>
          </div>
        </div>

        {lanes.map(({ p, clusters }) => {
          const late = overdueCount(p);
          return (
            <div key={p.id} className={s.row}>
              <Link to={`/projects/${p.id}`} className={s.label}>
                <span className={s.labelTop}>
                  <HealthBadge health={projectHealth(p)} compact />
                  <b className="mono">{p.code}</b>
                  {late > 0 && <em className={s.lateBadge}>{late}</em>}
                </span>
                <small>{p.title}</small>
              </Link>
              <div className={s.lane}>
                {/* background: past shading, month bands, week ticks, today */}
                <i className={s.past} style={{ width: `${todayPos}%` }} />
                {months.filter((mo) => mo.odd).map((mo) => (
                  <i key={mo.left} className={s.band} style={{ left: `${mo.left}%`, width: `${mo.width}%` }} />
                ))}
                {weeks.map((w) => (
                  <i key={w} className={s.week} style={{ left: `${w}%` }} />
                ))}
                <i className={s.today} style={{ left: `${todayPos}%` }} />

                {clusters.map((c) => {
                  const one = c.items.length === 1 ? c.items[0] : null;
                  const label = c.items.map((i) => `${i.code} ${i.title} · ${formatShort(i.due)}`).join('\n');
                  return (
                    <button
                      key={c.left}
                      className={cx(s.mark, one ? s[one.kind] : s.cluster, s[`u_${c.worst}`])}
                      style={{ left: `${c.left}%` }}
                      aria-label={label}
                      onMouseEnter={() => setHover({ lane: p.id, cluster: c })}
                      onFocus={() => setHover({ lane: p.id, cluster: c })}
                      onBlur={() => setHover(null)}
                      onClick={() => openItem({ projectId: p.id, itemId: c.items[0].id })}
                    >
                      {!one && <span>{c.items.length}</span>}
                    </button>
                  );
                })}

                {hover?.lane === p.id && (
                  <div className={cx(s.tip, hover.cluster.left > 60 && s.tipLeft)} style={{ left: `${hover.cluster.left}%` }} role="tooltip">
                    {hover.cluster.items.slice(0, 4).map((i) => (
                      <div key={i.id} className={s.tipItem}>
                        <div className={s.tipHead}>
                          <b>{i.code}</b> {i.title}
                        </div>
                        <div className={s.tipMeta}>
                          <span className={cx(s.tipDue, s[`t_${urgencyOf(i.due, !isItemOpen(i.status))}`])}>
                            {formatShort(i.due)}
                            {isItemOpen(i.status) ? ` · ${relativeDue(i.due)}` : ''}
                          </span>
                          <StatusPill status={i.status} />
                        </div>
                        <div className={s.tipOwner}>
                          {t(`kind.${i.kind}`)} · {person(i.ownerId)?.name}
                        </div>
                      </div>
                    ))}
                    {hover.cluster.items.length > 4 && <div className={s.tipMore}>+{hover.cluster.items.length - 4}</div>}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        <div className={s.legend}>
          <span><i className={cx(s.key, s.deliverable)} /> {t('kind.deliverable')}</span>
          <span><i className={cx(s.key, s.milestone)} /> {t('kind.milestone')}</span>
          <span><i className={cx(s.key, s.report)} /> {t('kind.report')}</span>
          <span><i className={cx(s.key, s.clusterKey)}>3</i> {t('portfolio.grouped')}</span>
          <span className={s.sep} />
          <span><i className={cx(s.swatch, s.u_overdue)} /> {t('bucket.overdue')}</span>
          <span><i className={cx(s.swatch, s.u_urgent)} /> {t('bucket.week')}</span>
          <span><i className={cx(s.swatch, s.u_soon)} /> {t('bucket.month')}</span>
          <span><i className={cx(s.swatch, s.u_later)} /> {t('bucket.later')}</span>
          <span><i className={cx(s.swatch, s.u_done)} /> {t('bucket.done')}</span>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   CHARTS VIEW (like Planner's Charts):
     • Status    : doughnut of Not started / In progress / Late / Completed
     • Bucket    : tasks per work package, stacked by status
     • Members   : tasks per person, stacked by status
   Plain SVG/CSS, no chart library.
   ========================================================================== */
import { useTranslation } from 'react-i18next';
import type { Project } from '@/types/domain';
import { useLookup } from '@/api/hooks';
import { Avatar, Card } from '@/ui';
import { REPORTS_BUCKET, bucketsOf, type Task } from './planModel';
import s from './planner.module.css';

type Slice = 'late' | 'not_started' | 'in_progress' | 'completed';
const SLICES: Slice[] = ['not_started', 'in_progress', 'late', 'completed'];
const sliceOf = (x: Task): Slice => (x.late ? 'late' : x.group);

function counts(list: Task[]) {
  const c: Record<Slice, number> = { not_started: 0, in_progress: 0, late: 0, completed: 0 };
  for (const x of list) c[sliceOf(x)]++;
  return c;
}

function Donut({ c }: { c: Record<Slice, number> }) {
  const { t } = useTranslation();
  const total = SLICES.reduce((a, k) => a + c[k], 0);
  const r = 60;
  const len = 2 * Math.PI * r;
  let offset = 0;
  const remaining = total - c.completed;
  return (
    <div className={s.donutWrap}>
      <svg viewBox="0 0 160 160" className={s.donut} role="img" aria-label={t('plan.chart.status')}>
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--c-paper-2)" strokeWidth="22" />
        {total > 0 &&
          SLICES.map((k) => {
            const part = (c[k] / total) * len;
            const el = (
              <circle
                key={k}
                cx="80"
                cy="80"
                r={r}
                fill="none"
                className={s[`sl_${k}`]}
                strokeWidth="22"
                strokeDasharray={`${part} ${len - part}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 80 80)"
              />
            );
            offset += part;
            return el;
          })}
        <text x="80" y="76" textAnchor="middle" className={s.donutNum}>{remaining}</text>
        <text x="80" y="96" textAnchor="middle" className={s.donutTxt}>{t('plan.chart.remaining')}</text>
      </svg>
      <ul className={s.legend}>
        {SLICES.map((k) => (
          <li key={k}>
            <i className={s[`bg_${k}`]} /> {t(`plan.slice.${k}`)} <b>{c[k]}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StackBar({ c, max }: { c: Record<Slice, number>; max: number }) {
  return (
    <div className={s.stackBar}>
      {SLICES.map((k) => (c[k] ? <span key={k} className={s[`bg_${k}`]} style={{ width: `${(c[k] / max) * 100}%` }} title={String(c[k])} /> : null))}
    </div>
  );
}

export function PlanCharts({ project: p, tasks }: { project: Project; tasks: Task[] }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const buckets = bucketsOf(p).map((b) => ({ ...b, list: tasks.filter((x) => x.bucketId === b.id) })).filter((b) => b.list.length);
  const owners = Array.from(new Set(tasks.map((x) => x.ownerId))).map((id) => ({ id, list: tasks.filter((x) => x.ownerId === id) }));
  const maxB = Math.max(1, ...buckets.map((b) => b.list.length));
  const maxO = Math.max(1, ...owners.map((o) => o.list.length));

  return (
    <div className={s.charts}>
      <Card title={t('plan.chart.status')}>
        <Donut c={counts(tasks)} />
      </Card>
      <Card title={t('plan.chart.bucket')}>
        <ul className={s.barList}>
          {buckets.map((b) => (
            <li key={b.id}>
              <span className={s.barLabel}>{b.id === REPORTS_BUCKET ? t('project.funderReports') : `${b.code} · ${b.name}`}</span>
              <StackBar c={counts(b.list)} max={maxB} />
              <b>{b.list.length}</b>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={t('plan.chart.members')}>
        <ul className={s.barList}>
          {owners.map((o) => (
            <li key={o.id}>
              <span className={s.barLabel}>
                <Avatar person={person(o.id)} size={22} /> {person(o.id)?.name}
              </span>
              <StackBar c={counts(o.list)} max={maxO} />
              <b>{o.list.length}</b>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

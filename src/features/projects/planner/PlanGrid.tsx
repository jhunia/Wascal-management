/* ==========================================================================
   GRID VIEW (like Planner's Grid): every task in one sortable table.
   Columns: ◯ · Task name · Bucket · Progress · Due · Assigned to · Labels
   Click a column header to sort; click a row to open the task.
   ========================================================================== */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretDown, CaretUp, Check } from '@phosphor-icons/react';
import type { Project } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { formatDate } from '@/lib/dates';
import { Avatar, Notice } from '@/ui';
import { cx } from '@/lib/cx';
import { REPORTS_BUCKET, canReopen, completeAction, type Task } from './planModel';
import { LabelChips, ProgressIcon } from './TaskCard';
import s from './planner.module.css';

type SortKey = 'title' | 'bucket' | 'progress' | 'due' | 'owner';
const PROGRESS_ORDER = { not_started: 0, in_progress: 1, completed: 2 };

export function PlanGrid({ project: p, tasks }: { project: Project; tasks: Task[] }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { openItem } = useItemPanel();
  const life = useLifecycle();
  const { error, go } = useBusy();
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'due', asc: true });

  const bucketName = (x: Task) =>
    x.bucketId === REPORTS_BUCKET ? t('project.funderReports') : p.workPackages.find((w) => w.id === x.bucketId)?.code ?? '—';
  const value = (x: Task): string | number => {
    switch (sort.key) {
      case 'title': return x.title.toLowerCase();
      case 'bucket': return bucketName(x);
      case 'progress': return PROGRESS_ORDER[x.group];
      case 'owner': return person(x.ownerId)?.name ?? '';
      default: return x.due;
    }
  };
  const rows = [...tasks].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    const c = va < vb ? -1 : va > vb ? 1 : 0;
    return sort.asc ? c : -c;
  });

  const Head = ({ k, children }: { k: SortKey; children: ReactNode }) => (
    <th>
      <button className={s.sortBtn} onClick={() => setSort((cur) => ({ key: k, asc: cur.key === k ? !cur.asc : true }))}>
        {children}
        {sort.key === k && (sort.asc ? <CaretUp size={12} /> : <CaretDown size={12} />)}
      </button>
    </th>
  );

  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={s.gridWrap}>
        <table className={s.grid}>
          <thead>
            <tr>
              <th className={s.gCheck} />
              <Head k="title">{t('plan.col.task')}</Head>
              <Head k="bucket">{t('plan.col.bucket')}</Head>
              <Head k="progress">{t('plan.col.progress')}</Head>
              <Head k="due">{t('plan.col.due')}</Head>
              <Head k="owner">{t('plan.col.assigned')}</Head>
              <th>{t('plan.col.labels')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const next = completeAction(x, user!, p);
              const reopen = !next && canReopen(x, user!, p);
              const done = x.group === 'completed';
              return (
                <tr key={x.id} onClick={() => openItem({ projectId: p.id, itemId: x.id })} className={done ? s.rowDone : undefined}>
                  <td className={s.gCheck}>
                    <button
                      className={cx(s.check, done && s.checkDone, !next && !reopen && s.checkOff)}
                      disabled={!next && !reopen}
                      aria-label={reopen ? t('reopen.button') : t('plan.markComplete')}
                      title={reopen ? t('reopen.button') : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (next) go(() => life.setItemStatus(p.id, x.id, next));
                        else if (reopen && window.confirm(t('reopen.confirm', { title: x.title }))) go(() => life.setItemStatus(p.id, x.id, 'in_progress'));
                      }}
                    >
                      <Check size={11} weight="bold" />
                    </button>
                  </td>
                  <td className={s.gTitle}>
                    {x.kind === 'deliverable' && <b className={s.cardCode}>{x.code}</b>} {x.title}
                  </td>
                  <td>{bucketName(x)}</td>
                  <td>
                    <span className={s.gProgress}>
                      <ProgressIcon task={x} /> {t(`plan.progress.${x.group}`)}
                    </span>
                  </td>
                  <td className={cx(x.late && s.lateText)}>{formatDate(x.due)}</td>
                  <td>
                    <span className={s.gOwner}>
                      <Avatar person={person(x.ownerId)} size={22} /> {person(x.ownerId)?.name}
                    </span>
                  </td>
                  <td>
                    <LabelChips task={x} />
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={7} className={s.gEmpty}>{t('plan.noTasks')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

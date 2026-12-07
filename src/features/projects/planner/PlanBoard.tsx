/* ==========================================================================
   BOARD VIEW (like Planner's Board): columns of task cards.
   Group by:  Bucket (work packages + Funder reports) · Progress · Assigned to · Due date
   Drag a card to another column:
     Bucket      → moves it to that work package        (managers)
     Progress    → changes its status (owner or manager)
     Assigned to → gives it to that person              (managers)
     Due date    → not draggable (date changes need a reason: open the task)
   "+ Add task" at the bottom of a bucket creates a deliverable there (managers).
   Completed tasks fold into a "Completed" section at the bottom of each column.
   ========================================================================== */
import { useState, type DragEventHandler, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretDown, CaretRight, Plus } from '@phosphor-icons/react';
import type { ItemStatus, Project } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { canWorkOnItem } from '@/lib/permissions';
import { Notice } from '@/ui';
import { cx } from '@/lib/cx';
import { REPORTS_BUCKET, bucketsOf, canReopen, completeAction, dueGroup, type DueGroup, type ProgressGroup, type Task } from './planModel';
import { TaskCard } from './TaskCard';
import s from './planner.module.css';

export type GroupBy = 'bucket' | 'progress' | 'assignee' | 'due';

interface Column {
  id: string;
  title: string;
  code?: string;
  tasks: Task[];
  canAdd?: boolean;
}

export function PlanBoard({ project: p, tasks, groupBy }: { project: Project; tasks: Task[]; groupBy: GroupBy }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { openItem } = useItemPanel();
  const life = useLifecycle();
  const { error, go, setError } = useBusy();
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const manage = p.can.manage;

  // ---- build the columns for the chosen grouping ----
  let columns: Column[] = [];
  if (groupBy === 'bucket') {
    columns = bucketsOf(p).map((b) => ({
      id: b.id,
      title: b.id === REPORTS_BUCKET ? t('project.funderReports') : b.name,
      code: b.code,
      tasks: tasks.filter((x) => x.bucketId === b.id),
      canAdd: manage && b.id !== REPORTS_BUCKET,
    }));
  } else if (groupBy === 'progress') {
    columns = (['not_started', 'in_progress', 'completed'] as ProgressGroup[]).map((g) => ({
      id: g,
      title: t(`plan.progress.${g}`),
      tasks: tasks.filter((x) => x.group === g),
    }));
  } else if (groupBy === 'assignee') {
    const ids = Array.from(new Set([p.leadId, ...p.teamIds, ...tasks.map((x) => x.ownerId)]));
    columns = ids.map((id) => ({ id, title: person(id)?.name ?? id, tasks: tasks.filter((x) => x.ownerId === id) }));
  } else {
    columns = (['late', 'today', 'tomorrow', 'thisWeek', 'nextWeek', 'future', 'completed'] as DueGroup[]).map((g) => ({
      id: g,
      title: t(`plan.due.${g}`),
      tasks: tasks.filter((x) => dueGroup(x) === g),
    }));
  }

  // ---- may this task be dragged in this grouping? ----
  const canDrag = (x: Task) => {
    if (groupBy === 'bucket') return manage && x.kind === 'deliverable';
    if (groupBy === 'progress') return canWorkOnItem(user!, p, x.ownerId);
    if (groupBy === 'assignee') return manage;
    return false;
  };

  // ---- dropping a task on a column ----
  const drop = (colId: string, taskId: string) => {
    const x = tasks.find((k) => k.id === taskId);
    if (!x) return;
    const d = p.deliverables.find((k) => k.id === x.id);
    const r = p.reports.find((k) => k.id === x.id);
    if (groupBy === 'bucket') {
      if (!d || colId === REPORTS_BUCKET || colId === d.workPackageId) return;
      go(() => life.saveItem(p.id, { itemType: 'deliverable', code: d.code, title: d.title, type: d.type, workPackageId: colId, ownerId: d.ownerId, due: d.due, isMilestone: d.isMilestone }, d.id));
    } else if (groupBy === 'assignee') {
      if (colId === x.ownerId) return;
      if (d) go(() => life.saveItem(p.id, { itemType: 'deliverable', code: d.code, title: d.title, type: d.type, workPackageId: d.workPackageId, ownerId: colId, due: d.due, isMilestone: d.isMilestone }, d.id));
      else if (r) go(() => life.saveItem(p.id, { itemType: 'report', title: r.title, kind: r.kind, ownerId: colId, due: r.due }, r.id));
    } else if (groupBy === 'progress') {
      if (colId === x.group) return;
      let status: ItemStatus;
      if (colId === 'not_started') status = 'not_started';
      else if (colId === 'in_progress') status = 'in_progress';
      else status = x.kind === 'report' ? 'submitted' : 'done';
      if (colId === 'not_started' && !manage) return setError(t('errors.forbidden'));
      go(() => life.setItemStatus(p.id, x.id, status));
    }
  };

  const addTask = (bucketId: string) => {
    const title = newTitle.trim();
    if (!title) return setAdding(null);
    const wp = p.workPackages.find((w) => w.id === bucketId);
    const nums = p.deliverables.map((d) => Number(d.code.replace(/\D+/g, '')) || 0);
    const code = `D${(Math.max(0, ...nums) + 1)}`;
    go(
      () =>
        life.saveItem(p.id, {
          itemType: 'deliverable',
          code,
          title,
          type: 'other',
          workPackageId: bucketId,
          ownerId: user!.id,
          due: wp?.end ?? p.end,
          isMilestone: false,
        }),
      () => {
        setNewTitle('');
        setAdding(null);
      },
    );
  };

  return (
    <>
      {error && (
        <div className={s.boardError}>
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <div className={s.board}>
        {columns.map((col) => (
          <BoardColumn
            key={col.id}
            col={col}
            over={over === col.id}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col.id);
            }}
            onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              drop(col.id, e.dataTransfer.getData('text/plain'));
            }}
            renderTask={(x) => {
              const next = completeAction(x, user!, p);
              return (
                <TaskCard
                  key={x.id}
                  task={x}
                  owner={person(x.ownerId)}
                  draggable={canDrag(x)}
                  onOpen={() => openItem({ projectId: p.id, itemId: x.id })}
                  onComplete={
                    next
                      ? () => go(() => life.setItemStatus(p.id, x.id, next))
                      : canReopen(x, user!, p)
                        ? () => window.confirm(t('reopen.confirm', { title: x.title })) && go(() => life.setItemStatus(p.id, x.id, 'in_progress'))
                        : undefined
                  }
                />
              );
            }}
            footer={
              col.canAdd &&
              (adding === col.id ? (
                <input
                  className={s.addInput}
                  autoFocus
                  value={newTitle}
                  placeholder={t('plan.taskName')}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTask(col.id);
                    if (e.key === 'Escape') setAdding(null);
                  }}
                  onBlur={() => addTask(col.id)}
                />
              ) : (
                <button className={s.addTask} onClick={() => setAdding(col.id)}>
                  <Plus size={14} weight="bold" /> {t('plan.addTask')}
                </button>
              ))
            }
          />
        ))}
      </div>
    </>
  );
}

function BoardColumn({
  col,
  over,
  renderTask,
  footer,
  ...dnd
}: {
  col: Column;
  over: boolean;
  renderTask: (t: Task) => ReactNode;
  footer?: ReactNode;
  onDragOver: DragEventHandler;
  onDragLeave: DragEventHandler;
  onDrop: DragEventHandler;
}) {
  const { t } = useTranslation();
  const [showDone, setShowDone] = useState(false);
  const open = col.tasks.filter((x) => x.group !== 'completed');
  const done = col.tasks.filter((x) => x.group === 'completed');
  // In the "Completed" / "progress: completed" columns everything is done, so just list them.
  const allDone = col.id === 'completed';
  return (
    <section className={cx(s.column, over && s.columnOver)} {...dnd}>
      <header className={s.colHead}>
        <h3>
          {col.code && <span className={s.colCode}>{col.code}</span>} {col.title}
        </h3>
        <span className={s.colCount}>{col.tasks.length}</span>
      </header>
      {footer}
      <div className={s.colBody}>
        {(allDone ? col.tasks : open).map(renderTask)}
        {!allDone && done.length > 0 && (
          <>
            <button className={s.doneToggle} onClick={() => setShowDone((v) => !v)}>
              {showDone ? <CaretDown size={12} /> : <CaretRight size={12} />} {t('plan.completedN', { count: done.length })}
            </button>
            {showDone && done.map(renderTask)}
          </>
        )}
      </div>
    </section>
  );
}

/* ==========================================================================
   TASK CARD (Board view), like a Planner card:
     coloured label chips · ◯ complete circle + title · due date (red when late)
     · progress icon · attachment count · assignee
   Click the card to open it; click the circle to complete it (owner or
   manager; no sign-off step, see planModel.ts). Draggable when allowed.
   ========================================================================== */
import { useTranslation } from 'react-i18next';
import { CheckCircle, Circle, CircleHalf, Paperclip, CalendarBlank, Check } from '@phosphor-icons/react';
import type { Person } from '@/types/domain';
import { formatShort } from '@/lib/dates';
import { Avatar } from '@/ui';
import { cx } from '@/lib/cx';
import type { Task } from './planModel';
import s from './planner.module.css';

export function ProgressIcon({ task, size = 16 }: { task: Task; size?: number }) {
  if (task.group === 'completed') return <CheckCircle size={size} weight="fill" className={s.icDone} />;
  if (task.group === 'in_progress') return <CircleHalf size={size} weight="fill" className={s.icProgress} />;
  return <Circle size={size} className={s.icIdle} />;
}

export function LabelChips({ task }: { task: Task }) {
  const { t } = useTranslation();
  if (!task.labels.length) return null;
  return (
    <div className={s.labels}>
      {task.labels.map((l) => (
        <span key={l} className={cx(s.label, s[`l_${l}`])}>
          {t(`plan.label.${l}`)}
        </span>
      ))}
    </div>
  );
}

export function TaskCard({
  task,
  owner,
  draggable,
  onOpen,
  onComplete,
}: {
  task: Task;
  owner?: Person;
  draggable: boolean;
  onOpen: () => void;
  /** undefined = the circle is read-only for this person */
  onComplete?: () => void;
}) {
  const { t } = useTranslation();
  const done = task.group === 'completed';
  return (
    <div
      className={cx(s.card, done && s.cardDone, draggable && s.draggable)}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <LabelChips task={task} />
      <div className={s.cardTitleRow}>
        <button
          className={cx(s.check, done && s.checkDone, !onComplete && s.checkOff)}
          aria-label={done ? (onComplete ? t('reopen.button') : t('plan.completed')) : t('plan.markComplete')}
          title={onComplete ? (done ? t('reopen.button') : t('plan.markComplete')) : undefined}
          disabled={!onComplete}
          onClick={(e) => {
            e.stopPropagation();
            onComplete?.();
          }}
        >
          <Check size={11} weight="bold" />
        </button>
        <span className={s.cardTitle}>
          {task.kind === 'deliverable' && <b className={s.cardCode}>{task.code}</b>} {task.title}
        </span>
      </div>
      {task.kind === 'deliverable' && task.group === 'in_progress' && task.progress > 0 && (
        <div className={s.cardBar} aria-label={`${task.progress}%`}>
          <span style={{ width: `${task.progress}%` }} />
        </div>
      )}
      <div className={s.cardMeta}>
        <span className={cx(s.cardDue, task.late && s.lateText, done && s.muted)}>
          <CalendarBlank size={14} /> {formatShort(task.due)}
        </span>
        <ProgressIcon task={task} size={15} />
        {task.evidenceCount > 0 && (
          <span className={s.cardAttach}>
            <Paperclip size={14} /> {task.evidenceCount}
          </span>
        )}
        <span className={s.cardOwner}>
          <Avatar person={owner} size={24} />
        </span>
      </div>
    </div>
  );
}

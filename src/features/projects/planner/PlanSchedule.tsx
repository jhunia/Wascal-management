/* ==========================================================================
   SCHEDULE VIEW (like Planner's Schedule): this plan's tasks on a month
   calendar. ‹ › change month, "Today" jumps back. Click a task to open it.
   (Due dates are changed from the task itself so the reason is recorded.)
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import type { Project } from '@/types/domain';
import { useItemPanel } from '@/layout/ItemPanel';
import { formatMonth, toISO, today } from '@/lib/dates';
import { Button } from '@/ui';
import { cx } from '@/lib/cx';
import type { Task } from './planModel';
import s from './planner.module.css';

export function PlanSchedule({ project: p, tasks }: { project: Project; tasks: Task[] }) {
  const { t } = useTranslation();
  const { openItem } = useItemPanel();
  // start on the month of the next open task (or today)
  const firstOpen = tasks.find((x) => x.group !== 'completed' && x.due >= toISO(today()));
  const [cursor, setCursor] = useState(() => startOfMonth(firstOpen ? new Date(firstOpen.due) : today()));
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }) });
  const weekdays = days.slice(0, 7).map((d) => d.toLocaleDateString(t('locale'), { weekday: 'short' }));

  return (
    <div className={s.schedule}>
      <div className={s.schedNav}>
        <Button size="sm" variant="ghost" icon={<CaretLeft size={14} weight="bold" />} aria-label={t('calendar.prev')} onClick={() => setCursor((c) => addMonths(c, -1))} />
        <Button size="sm" variant="ghost" icon={<CaretRight size={14} weight="bold" />} aria-label={t('calendar.next')} onClick={() => setCursor((c) => addMonths(c, 1))} />
        <h3>{formatMonth(cursor)}</h3>
        <Button size="sm" onClick={() => setCursor(startOfMonth(today()))}>{t('calendar.today')}</Button>
      </div>
      <div className={s.schedGrid}>
        {weekdays.map((w) => (
          <div key={w} className={s.schedWd}>{w}</div>
        ))}
        {days.map((d) => {
          const iso = toISO(d);
          const list = tasks.filter((x) => x.due === iso);
          return (
            <div key={iso} className={cx(s.schedDay, !isSameMonth(d, cursor) && s.schedOut, isToday(d) && s.schedToday)}>
              <span className={s.schedNum}>{d.getDate()}</span>
              {list.map((x) => (
                <button
                  key={x.id}
                  className={cx(s.schedTask, x.group === 'completed' && s.schedDone, x.late && s.schedLate, x.kind === 'report' && s.schedReport)}
                  onClick={() => openItem({ projectId: p.id, itemId: x.id })}
                  title={`${x.code} ${x.title}`}
                >
                  {x.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==========================================================================
   WORK LIST: dated items as a plain list, in order of urgency.
     Late · This week · Next 30 days · Later   (each group is its own panel)
   Each row: WHEN ("3 days late", "Today", "Wed 9 Dec") · WHAT (title, and
   the project or work package underneath) · optional owner · arrow.
   No buttons on the rows: the whole row opens the item panel
   (src/features/projects/sheets/ItemSheet.tsx), where the right action is.
   Used by My work and the project Summary tab.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretRight } from '@phosphor-icons/react';
import type { DeadlineItem } from '@/types/domain';
import { daysUntil, formatWeekday } from '@/lib/dates';
import { useLookup, useProjects } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { Avatar } from '@/ui';
import { cx } from '@/lib/cx';
import { bucketOf, type Bucket } from './DeadlineLedger';
import { AskedTag } from './AskedTag';
import s from './WorkList.module.css';

/** "3 days late" / "Today" / "Tomorrow" / "Wed 9 Dec", plus its colour. */
export function whenOf(due: string, t: (k: string, o?: Record<string, unknown>) => string) {
  const d = daysUntil(due);
  if (d < 0) return { text: t('due.lateShort', { count: -d }), tone: 'late' as const };
  if (d === 0) return { text: t('due.todayShort'), tone: 'today' as const };
  if (d === 1) return { text: t('due.tomorrowShort'), tone: 'plain' as const };
  return { text: formatWeekday(due), tone: 'plain' as const };
}

export function WorkRow({ item, showProject = true, showOwner = false, sub }: { item: DeadlineItem; showProject?: boolean; showOwner?: boolean; sub?: string }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const { data: projects } = useProjects();
  const { openItem, openProjectInfo } = useItemPanel();
  const when = whenOf(item.due, t);
  const project = projects?.find((p) => p.id === item.projectId);
  const open = () => (item.limited ? openProjectInfo(item.projectId) : openItem({ projectId: item.projectId, itemId: item.id }));
  const owner = showOwner ? person(item.ownerId) : undefined;

  return (
    <li>
      <button className={s.row} onClick={open}>
        <span className={s.when}>
          <span className={s[when.tone]}>{when.text}</span>
          {/* phones: "3 days late · DAS-CLIM" on one line under the title */}
          <span className={s.whenSub}> · {showProject ? item.projectCode : (sub ?? t(`kind.${item.kind}`))}</span>
        </span>
        <span className={s.what}>
          <b>{item.title}</b>
          <small>
            {item.kind === 'report' && <em className={s.rep}>{t('kind.report')}</em>}
            {sub ?? (showProject ? `${item.projectCode}${project ? ` · ${project.title}` : ''}` : t(`kind.${item.kind}`))}
          </small>
          {item.asked && (
            <span className={s.asked}>
              <AskedTag to={item.asked.to} />
            </span>
          )}
        </span>
        {owner && <Avatar person={owner} size={28} />}
        <CaretRight size={16} className={s.chev} aria-hidden />
      </button>
    </li>
  );
}

const LONG_GROUP = 6; // longer groups (usually "Later") show this many, then "Show all"

export function WorkList({
  items,
  groups = ['overdue', 'week', 'month', 'later'],
  showProject = true,
  showOwner = false,
  subOf,
}: {
  items: DeadlineItem[];
  groups?: Bucket[];
  showProject?: boolean;
  showOwner?: boolean;
  /** custom second line for a row (e.g. the work package on a project page) */
  subOf?: (item: DeadlineItem) => string | undefined;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState<Partial<Record<Bucket, boolean>>>({});
  const grouped = groups
    .map((g) => ({ g, rows: items.filter((i) => bucketOf(i) === g).sort((a, b) => a.due.localeCompare(b.due)) }))
    .filter((x) => x.rows.length);

  return (
    <div className={s.list}>
      {grouped.map(({ g, rows }) => {
        const all = expanded[g] || rows.length <= LONG_GROUP + 1;
        const shown = all ? rows : rows.slice(0, LONG_GROUP);
        return (
          <section key={g} className={s.group}>
            <h2 className={cx(s.head, g === 'overdue' && s.headLate)}>
              {t(g === 'overdue' ? 'worklist.late' : `bucket.${g}`)}
              <span className={s.n}>{rows.length}</span>
            </h2>
            <ul className={s.panel}>
              {shown.map((i) => (
                <WorkRow key={i.id} item={i} showProject={showProject} showOwner={showOwner} sub={subOf?.(i)} />
              ))}
              {!all && (
                <li>
                  <button className={s.more} onClick={() => setExpanded((x) => ({ ...x, [g]: true }))}>
                    {t('worklist.showAll', { count: rows.length })}
                  </button>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

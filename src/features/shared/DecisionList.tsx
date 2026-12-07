/* ==========================================================================
   DECISION LIST: open "Ask to move due date" requests waiting for the
   lead/deputy. Used at the top of the project Summary ("Waiting for your
   decision") and on My work ("Needs your decision"), so a request is never
   only an alert.
   Each row: what · from → to · who asked and why · [Approve] [Open]
   "Open" opens the item panel, where Decline (with a note) also lives.
   ========================================================================== */
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarPlus } from '@phosphor-icons/react';
import type { DeadlineItem } from '@/types/domain';
import { formatShort } from '@/lib/dates';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { Button, Notice } from '@/ui';
import s from './DecisionList.module.css';

export function DecisionList({ items, title, showProject = false }: { items: DeadlineItem[]; title: string; showProject?: boolean }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const { openItem } = useItemPanel();
  const rows = items.filter((i) => i.asked);
  if (!rows.length) return null;

  return (
    <section className={s.box}>
      <h2 className={s.head}>
        <CalendarPlus size={18} weight="bold" aria-hidden /> {title}
        <span className={s.n}>{rows.length}</span>
      </h2>
      <ul className={s.list}>
        {rows.map((i) => (
          <li key={i.id} className={s.row}>
            <div className={s.what}>
              <b>
                {showProject && <span className={s.code}>{i.projectCode} · </span>}
                {i.title}
              </b>
              <span className={s.dates}>
                {formatShort(i.due)} <ArrowRight size={12} weight="bold" aria-hidden /> <b>{formatShort(i.asked!.to)}</b>
              </span>
              <small>
                {t('dueRequest.byLine', { name: person(i.asked!.byId)?.name ?? '', reason: i.asked!.reason })}
              </small>
            </div>
            <div className={s.acts}>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => go(() => life.answerDueRequest(i.projectId, i.asked!.id, true))}>
                {t('dueRequest.approveShort')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => openItem({ projectId: i.projectId, itemId: i.id })}>
                {t('dueRequest.open')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {error && <Notice tone="danger">{error}</Notice>}
    </section>
  );
}

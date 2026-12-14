/* ==========================================================================
   HISTORY LIST: "who changed what, and when". Used by the project's History
   tab and at the bottom of each item sheet. Entries come from the activity
   log (src/api/lifecycle.ts writes one for every change).
   ========================================================================== */
import { useTranslation } from 'react-i18next';
import { format, parseISO } from 'date-fns';
import type { ActivityEntry } from '@/types/domain';
import { useLookup } from '@/api/hooks';
import { Avatar } from '@/ui';
import s from './sheets.module.css';

const ITEM_STATUS = /\b(not_started|in_progress|review|submitted|done|blocked)\b/g;
const PROJECT_STATUS = /\b(planned|active|on_hold|closing|closed|cancelled)\b/g;
const PERSON_ID = /\bu-[a-z0-9]+\b/g;
const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})\b/g;

/** Turns stored codes into readable words: ids → names, status codes → labels, dates → "12 Dec 2026". */
export function usePrettyDetail() {
  const { t } = useTranslation();
  const { person } = useLookup();
  return (e: ActivityEntry) =>
    e.action === 'project_edited'
      ? // "title, budgetEUR" → "title, budget"
        (e.detail ?? '')
          .split(/,\s*/)
          .map((k) => t(`editedField.${k}`, { defaultValue: k }))
          .join(', ')
      : (e.detail ?? '')
      .replace(PERSON_ID, (id) => person(id)?.name ?? id)
      .replace(ITEM_STATUS, (st) => t(`status.${st}`))
      .replace(PROJECT_STATUS, (st) => t(`projectStatus.${st}`))
      .replace(ISO_DATE, (d) => format(parseISO(d), 'd MMM yyyy'));
}

export function HistoryList({ entries, compact }: { entries: ActivityEntry[]; compact?: boolean }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const pretty = usePrettyDetail();

  if (!entries.length) return <p className="muted">{t('history.none')}</p>;

  return (
    <ol className={compact ? s.historyCompact : s.history}>
      {entries.map((e) => (
        <li key={e.id}>
          <Avatar person={person(e.actorId)} size={compact ? 24 : 30} />
          <div>
            <p>
              <b>{e.actorId === 'system' ? t('history.system') : person(e.actorId)?.name ?? e.actorId}</b>
              {e.onBehalfOf && <span className="muted"> {t('history.forWhom', { name: person(e.onBehalfOf)?.name ?? '' })}</span>} {t(`activity.${e.action}`)}
              {e.detail && <span className={s.detail}> · {pretty(e)}</span>}
            </p>
            <time className="muted" dateTime={e.at}>
              {format(parseISO(e.at), e.at.endsWith('T09:00:00') ? 'd MMM yyyy' : 'd MMM yyyy, HH:mm')}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}

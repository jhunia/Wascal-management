/* ==========================================================================
   ASKED TAG: "Date change asked → 15 Jan" on any item row whose owner has
   asked the lead to move its due date (see ItemSheet → Ask to move due date).
   Shown to the whole team so nobody misses an open request.
   ========================================================================== */
import { useTranslation } from 'react-i18next';
import { CalendarPlus } from '@phosphor-icons/react';
import { formatShort } from '@/lib/dates';
import s from './AskedTag.module.css';

export function AskedTag({ to }: { to?: string }) {
  const { t } = useTranslation();
  if (!to) return null;
  return (
    <span className={s.tag} title={t('dueRequest.tagHint')}>
      <CalendarPlus size={12} weight="bold" aria-hidden /> {t('dueRequest.tag', { date: formatShort(to) })}
    </span>
  );
}

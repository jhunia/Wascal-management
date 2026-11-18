/* ==========================================================================
   CHANGE STATUS SHEET: put a project on hold, cancel it, start closing it,
   close it, or bring it back. Which choices appear depends on the current
   status (NEXT below). A reason is required for on hold / cancelled / closed
   and is shown on the project page afterwards.
   Closing shows a checklist of anything still open (items, final report).
   Cancel / close / reinstate need an overseer (executive or programme head);
   leads can put on hold, resume and start closing. The server checks the same.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project, ProjectStatus } from '@/types/domain';
import { useBusy, useLifecycle } from '@/api/hooks';
import { isItemOpen } from '@/lib/health';
import { Button, Field, Notice, Sheet, TextArea } from '@/ui';
import { cx } from '@/lib/cx';
import s from './sheets.module.css';

/** Allowed next statuses for each current status. */
const NEXT: Record<ProjectStatus, ProjectStatus[]> = {
  planned: ['active', 'on_hold', 'cancelled'],
  active: ['on_hold', 'closing', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  closing: ['closed', 'active'],
  closed: ['active'],
  cancelled: ['active'],
};
const NEEDS_REASON: ProjectStatus[] = ['on_hold', 'cancelled', 'closed'];

export function StatusSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const needsOverseer = (o: ProjectStatus) => o === 'cancelled' || o === 'closed' || p.status === 'cancelled' || p.status === 'closed';
  const options = NEXT[p.status].filter((o) => p.can.changeLifecycle || !needsOverseer(o));
  const hiddenForLead = NEXT[p.status].length - options.length;
  const [to, setTo] = useState<ProjectStatus>(options[0] ?? p.status);
  const [reason, setReason] = useState('');
  const needsReason = NEEDS_REASON.includes(to);

  // Closing checklist
  const openItems = [...p.deliverables, ...p.reports].filter((i) => isItemOpen(i.status) || i.status === 'review');
  const finalOpen = p.reports.filter((r) => r.kind === 'final' && r.status !== 'submitted' && r.status !== 'done');

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('statusSheet.sheetTitle', { code: p.code })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant={to === 'cancelled' ? 'danger' : 'primary'}
            disabled={busy || !options.length || (needsReason && reason.trim().length < 3)}
            onClick={() => go(() => life.setProjectStatus(p.id, to, reason), onClose)}
          >
            {busy ? t('common.saving') : t(`statusSheet.do.${to}`)}
          </Button>
        </>
      }
    >
      <p className={s.note}>{t('statusSheet.current', { status: t(`projectStatus.${p.status}`) })}</p>
      {hiddenForLead > 0 && <Notice tone="info">{t('statusSheet.overseerOnly')}</Notice>}
      <div className={s.radioList} role="radiogroup">
        {options.map((o) => (
          <label key={o} className={cx(s.radio, to === o && s.radioOn)}>
            <input type="radio" name="status" checked={to === o} onChange={() => setTo(o)} />
            <b>{t(`statusSheet.do.${o}`)}</b>
            <span>{t(`statusSheet.explain.${o}`)}</span>
          </label>
        ))}
      </div>

      {(to === 'closed' || to === 'closing') && (openItems.length > 0 || finalOpen.length > 0) && (
        <Notice tone="warn" title={t('statusSheet.checklist')}>
          {openItems.length > 0 && <div>{t('statusSheet.openItems', { count: openItems.length })}</div>}
          {finalOpen.length > 0 && <div>{t('statusSheet.finalOpen')}</div>}
        </Notice>
      )}

      <Field label={needsReason ? t('statusSheet.reason') : t('statusSheet.reasonOptional')} hint={t('statusSheet.reasonHint')}>
        <TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t(`statusSheet.ph.${to}`, { defaultValue: '' })} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

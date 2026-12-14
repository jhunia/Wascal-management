/* ==========================================================================
   BUDGET & SPENDING SHEET (Finance only): records how much a project has spent
   so far and, when the grant changes, corrects the total budget.
   The real records stay in WASCAL's accounting system; this copies ONE number
   from it (usually after the month-end close) so leadership can compare
   spending with time passed (health rules in src/lib/health.ts).
     • Spent so far (€)   the total from the books
     • As of              the date that figure is valid for (e.g. 30 Nov)
     • Where from         a short note or link (ledger report, SharePoint)
   Who: finance staff only, so money comes from one place
   (permissions.editSpent, decided in server/src/access.ts).
   Every update is kept (table spending_updates) and shows in History.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project } from '@/types/domain';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { formatDate, toISO, today } from '@/lib/dates';
import { money } from '@/lib/cx';
import { Button, Field, Notice, Sheet, TextInput } from '@/ui';
import s from './sheets.module.css';

/** The last day of the previous month: the usual "books closed" date. */
function lastMonthEnd(): string {
  const d = today();
  return toISO(new Date(d.getFullYear(), d.getMonth(), 0));
}

export function SpendingSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const life = useLifecycle();
  const { person } = useLookup();
  const { busy, error, go } = useBusy();
  const [amount, setAmount] = useState(String(p.spentEUR || ''));
  const [budget, setBudget] = useState(String(p.budgetEUR || ''));
  const budgetValue = Number(budget);
  const [asOf, setAsOf] = useState(lastMonthEnd());
  const [note, setNote] = useState('');

  const value = Number(amount);
  const valid =
    amount.trim() !== '' && Number.isFinite(value) && value >= 0 && !!asOf && asOf <= toISO(today()) &&
    budget.trim() !== '' && Number.isFinite(budgetValue) && budgetValue >= 0;
  const pct = budgetValue ? Math.round((value / budgetValue) * 100) : 0;

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('spending.title', { code: p.code })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" disabled={busy || !valid} onClick={() => go(() => life.updateSpending(p.id, { amountEUR: value, asOf, note: note.trim(), budgetEUR: budgetValue }), onClose)}>
            {busy ? t('common.saving') : t('spending.save')}
          </Button>
        </>
      }
    >
      <p className={`${s.note} ${s.introGap}`}>{t('spending.intro')}</p>

      <dl className={s.facts}>
        <dt>{t('spending.budget')}</dt>
        <dd>{money(p.budgetEUR)}</dd>
        <dt>{t('spending.current')}</dt>
        <dd>
          {money(p.spentEUR)}
          {p.spentAsOf && (
            <span className="muted">
              {' '}
              · {t('spending.asOfShort', { date: formatDate(p.spentAsOf) })}
              {p.spentBy && ` · ${person(p.spentBy)?.name ?? ''}`}
            </span>
          )}
        </dd>
      </dl>

      <Field label={t('spending.budgetField')} hint={budgetValue !== p.budgetEUR ? t('spending.budgetChanged', { from: money(p.budgetEUR) }) : t('spending.budgetHint')}>
        <TextInput type="number" min={0} step={1000} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
      </Field>
      <Field label={t('spending.amount')} hint={valid && budgetValue ? t('spending.ofBudget', { amount: money(value), pct }) : undefined}>
        <TextInput type="number" min={0} step={1000} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
      </Field>
      <Field label={t('spending.asOf')} hint={t('spending.asOfHint')}>
        <TextInput type="date" max={toISO(today())} value={asOf} onChange={(e) => setAsOf(e.target.value)} />
      </Field>
      <Field label={t('spending.source')} hint={t('spending.sourceHint')}>
        <TextInput value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={t('spending.sourcePlaceholder')} />
      </Field>

      {valid && budgetValue > 0 && value > budgetValue && <Notice tone="warn">{t('spending.overBudget')}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

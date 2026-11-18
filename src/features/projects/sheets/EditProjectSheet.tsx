/* ==========================================================================
   EDIT DETAILS SHEET: change a project's title, summary, programme,
   funders, countries, partners, dates and budget/spending.
   (Code, lead and team are changed elsewhere: the code stays fixed so
   reports and links keep working; lead and team live on the Team tab.)
   Funders are typed as names (new names are added automatically).
   "Spent so far" can only be changed by Finance and Executives (can.editSpent).
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CountryCode, Project } from '@/types/domain';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { countries } from '@/lib/countries';
import { usePrefs } from '@/settings/PrefsContext';
import { money } from '@/lib/cx';
import { Button, ChipPicker, Field, Notice, Select, Sheet, TagInput, TextArea, TextInput } from '@/ui';
import s from './sheets.module.css';

export function EditProjectSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const { programmes, funders, funder } = useLookup();
  const { prefs } = usePrefs();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();

  const [title, setTitle] = useState(p.title);
  const [summary, setSummary] = useState(p.summary);
  const [programmeId, setProgrammeId] = useState(p.programmeId);
  const [funderNames, setFunderNames] = useState<string[]>(p.funderIds.map((f) => funder(f)?.short ?? f));
  const [ctry, setCtry] = useState<CountryCode[]>(p.countries);
  const [partners, setPartners] = useState(p.partners.join(', '));
  const [start, setStart] = useState(p.start);
  const [end, setEnd] = useState(p.end);
  const [budget, setBudget] = useState(String(p.budgetEUR));
  const [spent, setSpent] = useState(String(p.spentEUR));

  const valid = title.trim().length > 1 && funderNames.length > 0 && end > start;
  const outside = [...p.deliverables, ...p.reports].filter((i) => i.status !== 'cancelled' && (i.due < start || i.due > end)).length;

  const save = () =>
    go(
      () =>
        life.updateProject(p.id, {
          title: title.trim(),
          summary: summary.trim(),
          programmeId,
          funders: funderNames,
          countries: ctry,
          partners: partners.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
          start,
          end,
          ...(p.can.seeBudget ? { budgetEUR: Number(budget) || 0 } : {}),
          ...(p.can.editSpent ? { spentEUR: Number(spent) || 0 } : {}),
        }),
      onClose,
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('editProject.title', { code: p.code })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || !valid} onClick={save}>
            {busy ? t('common.saving') : t('common.save')}
          </Button>
        </>
      }
    >
      <Field label={t('newProject.titleField')}>
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label={t('newProject.summary')}>
        <TextArea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </Field>
      <Field label={t('project.programme')}>
        <Select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
          {programmes.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('project.funders')}>
        <TagInput label={t('project.funders')} value={funderNames} onChange={setFunderNames} suggestions={funders.map((f) => f.short)} placeholder={t('newProject.funderPh')} />
      </Field>
      <div className={s.grid2}>
        <Field label={t('newProject.start')}>
          <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label={t('newProject.end')} error={end <= start ? t('errors.endBeforeStart') : undefined}>
          <TextInput type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      {outside > 0 && <Notice tone="warn">{t('editProject.outside', { count: outside })}</Notice>}
      {p.can.seeBudget && (
        <div className={s.grid2}>
          <Field label={t('newProject.budget')} hint={money(Number(budget) || 0)}>
            <TextInput type="number" min={0} step={1000} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Field label={t('editProject.spent')} hint={p.can.editSpent ? money(Number(spent) || 0) : t('editProject.spentFinance')}>
            <TextInput type="number" min={0} step={1000} value={spent} onChange={(e) => setSpent(e.target.value)} disabled={!p.can.editSpent} />
          </Field>
        </div>
      )}
      <Field label={t('project.countries')}>
        <ChipPicker
          label={t('project.countries')}
          value={ctry}
          onChange={setCtry}
          options={(Object.keys(countries) as CountryCode[]).map((c) => ({ value: c, label: countries[c][prefs.language] }))}
        />
      </Field>
      <Field label={t('project.partners')} hint={t('newProject.partnersHint')}>
        <TextInput value={partners} onChange={(e) => setPartners(e.target.value)} />
      </Field>
      <p className={s.note}>{t('editProject.note')}</p>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

/* ==========================================================================
   EDIT DETAILS SHEET: change a project's title, summary, programme,
   funders, countries, partners, dates and budget/spending.
   (Code, lead and team are changed elsewhere: the code stays fixed so
   reports and links keep working; lead and team live on the Team tab.)
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CountryCode, Project } from '@/types/domain';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { countries } from '@/mocks/reference';
import { usePrefs } from '@/settings/PrefsContext';
import { money } from '@/lib/cx';
import { Button, ChipPicker, Field, Notice, Select, Sheet, TextArea, TextInput } from '@/ui';
import s from './sheets.module.css';

export function EditProjectSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const { programmes, funders } = useLookup();
  const { prefs } = usePrefs();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();

  const [title, setTitle] = useState(p.title);
  const [summary, setSummary] = useState(p.summary);
  const [programmeId, setProgrammeId] = useState(p.programmeId);
  const [funderIds, setFunderIds] = useState(p.funderIds);
  const [ctry, setCtry] = useState<CountryCode[]>(p.countries);
  const [partners, setPartners] = useState(p.partners.join(', '));
  const [start, setStart] = useState(p.start);
  const [end, setEnd] = useState(p.end);
  const [budget, setBudget] = useState(String(p.budgetEUR));
  const [spent, setSpent] = useState(String(p.spentEUR));

  const valid = title.trim().length > 1 && funderIds.length > 0 && end > start;
  const outside = [...p.deliverables, ...p.reports].filter((i) => i.status !== 'cancelled' && (i.due < start || i.due > end)).length;

  const save = () =>
    go(
      () =>
        life.updateProject(p.id, {
          title: title.trim(),
          summary: summary.trim(),
          programmeId,
          funderIds,
          countries: ctry,
          partners: partners.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
          start,
          end,
          budgetEUR: Number(budget) || 0,
          spentEUR: Number(spent) || 0,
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
        <ChipPicker label={t('project.funders')} value={funderIds} onChange={setFunderIds} options={funders.map((f) => ({ value: f.id, label: f.short }))} />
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
      <div className={s.grid2}>
        <Field label={t('newProject.budget')} hint={money(Number(budget) || 0)}>
          <TextInput type="number" min={0} step={1000} value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <Field label={t('editProject.spent')} hint={money(Number(spent) || 0)}>
          <TextInput type="number" min={0} step={1000} value={spent} onChange={(e) => setSpent(e.target.value)} />
        </Field>
      </div>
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

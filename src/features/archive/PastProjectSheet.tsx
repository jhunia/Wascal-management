/* ==========================================================================
   PAST PROJECT SHEET: one archived project.
     View : summary, key facts (programme, funders, years, budget*, countries,
            partners, lead), results, links (final report etc. in SharePoint),
            "Added by … on …". Leadership + finance: Edit · Delete.
     Edit : the short form (no tasks or deadlines: it is a record).
   No id = add a new one. * budget for leadership + finance only.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LinkSimple, PencilSimple, Trash, X } from '@phosphor-icons/react';
import type { CountryCode, PastKind, PastProject, PastRole } from '@/types/domain';
import { KINDS } from './PastProjectsPage';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup, usePastProjects } from '@/api/hooks';
import { usePrefs } from '@/settings/PrefsContext';
import { countries } from '@/lib/countries';
import { formatDate } from '@/lib/dates';
import { money } from '@/lib/cx';
import { Button, ChipPicker, Field, Notice, Select, Sheet, TagInput, TextArea, TextInput } from '@/ui';
import s from '@/features/projects/sheets/sheets.module.css';
import a from './PastProjectSheet.module.css';

export function PastProjectSheet({ id, startEditing, onClose }: { id?: string; startEditing?: boolean; onClose: () => void }) {
  const { data } = usePastProjects();
  const p = id ? data?.find((x) => x.id === id) : undefined;
  const [editing, setEditing] = useState(!!startEditing || !id);
  if (id && !p) return null;
  return editing ? <PastForm existing={p} onClose={p ? () => setEditing(false) : onClose} /> : <PastView p={p!} onEdit={() => setEditing(true)} onClose={onClose} />;
}

function PastView({ p, onEdit, onClose }: { p: PastProject; onEdit: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { prefs } = usePrefs();
  const { funder, programme, person } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [confirm, setConfirm] = useState(false);
  const can = user!.can.manageArchive;

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <span className={s.sheetTitle}>
          {p.code && <span className={s.code}>{p.code}</span>} {p.title}
        </span>
      }
      footer={
        can && (
          <>
            {confirm ? (
              <>
                <span className="muted">{t('past.deleteConfirm')}</span>
                <Button variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
                <Button variant="danger" disabled={busy} onClick={() => go(() => life.deletePastProject(p.id), onClose)}>
                  {t('common.delete')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" icon={<Trash size={16} />} onClick={() => setConfirm(true)}>{t('common.delete')}</Button>
                <Button variant="primary" icon={<PencilSimple size={16} />} onClick={onEdit}>{t('past.edit')}</Button>
              </>
            )}
          </>
        )
      }
    >
      {p.confidential && <Notice tone="warn">{t('past.confidentialNote')}</Notice>}
      {p.summary && <p>{p.summary}</p>}
      <dl className={s.facts}>
        <dt>{t('past.roleLabel')}</dt>
        <dd>{p.role ? t(`past.role.${p.role}`) : '—'}</dd>
        <dt>{t('past.kindLabel')}</dt>
        <dd>{p.kind ? t(`past.kind.${p.kind}`) : '—'}</dd>
        <dt>{t('project.programme')}</dt>
        <dd>{p.programmeId ? programme(p.programmeId)?.name : '—'}</dd>
        <dt>{t('project.funders')}</dt>
        <dd>{p.funderIds.map((f) => funder(f)?.short).filter(Boolean).join(', ') || '—'}</dd>
        <dt>{t('project.dates')}</dt>
        <dd>{formatDate(p.start)} – {formatDate(p.end)}</dd>
        {can && (
          <>
            <dt>{t('summary.budget')}</dt>
            <dd>{p.budgetEUR ? money(p.budgetEUR) : '—'}</dd>
            <dt>{t('past.share')}</dt>
            <dd>{p.wascalShareEUR ? money(p.wascalShareEUR) : '—'}</dd>
            <dt>{t('past.grantNumber')}</dt>
            <dd>{p.grantNumber || '—'}</dd>
          </>
        )}
        <dt>{t('project.lead')}</dt>
        <dd>{p.leadName || '—'}</dd>
        <dt>{t('project.countries')}</dt>
        <dd>{p.countries.map((c) => countries[c]?.[prefs.language] ?? c).join(', ') || '—'}</dd>
        <dt>{t('past.partners')}</dt>
        <dd>{p.partners.join(', ') || '—'}</dd>
      </dl>
      {p.results && (
        <section className={s.section}>
          <h3 className={s.h3}>{t('past.results')}</h3>
          <p>{p.results}</p>
        </section>
      )}
      <section className={s.section}>
        <h3 className={s.h3}>{t('past.links')}</h3>
        {p.links.length ? (
          <ul className={a.links}>
            {p.links.map((l, n) => (
              <li key={n}>
                <a href={l.url} target="_blank" rel="noreferrer">
                  <LinkSimple size={14} /> {l.label || l.url}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{t('past.noLinks')}</p>
        )}
      </section>
      <p className="muted">{t('past.addedBy', { name: person(p.addedBy)?.name ?? '', date: formatDate(p.addedAt.slice(0, 10)) })}</p>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

function PastForm({ existing: e, onClose }: { existing?: PastProject; onClose: () => void }) {
  const { t } = useTranslation();
  const { prefs } = usePrefs();
  const { funder, funders, programmes } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [code, setCode] = useState(e?.code ?? '');
  const [title, setTitle] = useState(e?.title ?? '');
  const [summary, setSummary] = useState(e?.summary ?? '');
  const [prog, setProg] = useState(e?.programmeId ?? '');
  const [fund, setFund] = useState<string[]>(e ? e.funderIds.map((f) => funder(f)?.short ?? '').filter(Boolean) : []);
  const [start, setStart] = useState(e?.start ?? '');
  const [end, setEnd] = useState(e?.end ?? '');
  const [budget, setBudget] = useState(e?.budgetEUR ? String(e.budgetEUR) : '');
  const [ctry, setCtry] = useState<CountryCode[]>(e?.countries ?? []);
  const [partners, setPartners] = useState<string[]>(e?.partners ?? []);
  const [lead, setLead] = useState(e?.leadName ?? '');
  const [results, setResults] = useState(e?.results ?? '');
  const [links, setLinks] = useState<{ label: string; url: string }[]>(e?.links.length ? e.links : [{ label: '', url: '' }]);
  const [conf, setConf] = useState(e?.confidential ?? false);
  const [role, setRole] = useState<PastRole | ''>(e?.role ?? '');
  const [kind, setKind] = useState<PastKind | ''>(e?.kind ?? '');
  const [share, setShare] = useState(e?.wascalShareEUR ? String(e.wascalShareEUR) : '');
  const [grant, setGrant] = useState(e?.grantNumber ?? '');
  const shareTooBig = Number(share) > 0 && Number(budget) > 0 && Number(share) > Number(budget);

  const valid = title.trim() && start && end && end >= start && !shareTooBig;
  const save = () =>
    go(
      () =>
        life.savePastProject({
          id: e?.id, code: code.trim(), title: title.trim(), summary, programme: prog, funders: fund, start, end, budgetEUR: budget,
          countries: ctry, partners, leadName: lead.trim(), results, links: links.filter((l) => l.url.trim()), confidential: conf,
          role, kind, wascalShareEUR: share, grantNumber: grant.trim(),
        }),
      onClose,
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={e ? t('past.editTitle') : t('past.addTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || !valid} onClick={save}>
            {busy ? t('common.saving') : t('common.save')}
          </Button>
        </>
      }
    >
      <p className={s.note}>{t('past.formIntro')}</p>
      <div className={s.grid2}>
        <Field label={t('past.code')} hint={t('past.codeHint')}>
          <TextInput value={code} onChange={(x) => setCode(x.target.value)} />
        </Field>
        <Field label={t('project.programme')}>
          <Select value={prog} onChange={(x) => setProg(x.target.value)}>
            <option value="">—</option>
            {programmes.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div className={s.grid2}>
        <Field label={t('past.roleLabel')} hint={t('past.roleHint')}>
          <Select value={role} onChange={(x) => setRole(x.target.value as PastRole | '')}>
            <option value="">—</option>
            {(['lead', 'partner', 'subcontractor'] as const).map((r) => (
              <option key={r} value={r}>{t(`past.role.${r}`)}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('past.kindLabel')}>
          <Select value={kind} onChange={(x) => setKind(x.target.value as PastKind | '')}>
            <option value="">—</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>{t(`past.kind.${k}`)}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t('past.titleField')}>
        <TextInput value={title} onChange={(x) => setTitle(x.target.value)} autoFocus />
      </Field>
      <Field label={t('past.summary')}>
        <TextArea rows={2} value={summary} onChange={(x) => setSummary(x.target.value)} />
      </Field>
      <Field label={t('project.funders')}>
        <TagInput label={t('project.funders')} value={fund} onChange={setFund} suggestions={funders.map((f) => f.short)} placeholder={t('newProject.funderPh')} />
      </Field>
      <div className={s.grid2}>
        <Field label={t('newProject.start')}>
          <TextInput type="date" value={start} onChange={(x) => setStart(x.target.value)} />
        </Field>
        <Field label={t('newProject.end')} error={start && end && end < start ? t('errors.endBeforeStart') : undefined}>
          <TextInput type="date" value={end} onChange={(x) => setEnd(x.target.value)} />
        </Field>
      </div>
      <div className={s.grid2}>
        <Field label={t('past.budget')}>
          <TextInput type="number" min={0} step={1000} value={budget} onChange={(x) => setBudget(x.target.value)} />
        </Field>
        <Field label={t('past.share')} hint={t('past.shareHint')} error={shareTooBig ? t('past.problem.shareOverBudget') : undefined}>
          <TextInput type="number" min={0} step={1000} value={share} onChange={(x) => setShare(x.target.value)} />
        </Field>
      </div>
      <div className={s.grid2}>
        <Field label={t('past.grantNumber')} hint={t('past.grantHint')}>
          <TextInput value={grant} onChange={(x) => setGrant(x.target.value)} />
        </Field>
        <Field label={t('project.lead')} hint={t('past.leadHint')}>
          <TextInput value={lead} onChange={(x) => setLead(x.target.value)} />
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
      <Field label={t('past.partners')}>
        <TagInput label={t('past.partners')} value={partners} onChange={setPartners} placeholder={t('past.partnersPh')} />
      </Field>
      <Field label={t('past.results')}>
        <TextArea rows={3} value={results} onChange={(x) => setResults(x.target.value)} placeholder={t('past.resultsPh')} />
      </Field>
      <Field label={t('past.links')} hint={t('past.linksHint')}>
        <div className={a.stack}>
          {links.map((l, n) => (
            <div key={n} className={s.grid2}>
              <TextInput value={l.label} placeholder={t('past.linkLabel')} onChange={(x) => setLinks(links.map((k, i) => (i === n ? { ...k, label: x.target.value } : k)))} />
              <span className={a.linkRow}>
                <TextInput value={l.url} placeholder="https://…" onChange={(x) => setLinks(links.map((k, i) => (i === n ? { ...k, url: x.target.value } : k)))} />
                {links.length > 1 && (
                  <Button size="sm" variant="ghost" icon={<X size={14} />} aria-label={t('common.delete')} onClick={() => setLinks(links.filter((_, i) => i !== n))} />
                )}
              </span>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setLinks([...links, { label: '', url: '' }])}>{t('past.addLink')}</Button>
        </div>
      </Field>
      <label className={a.check}>
        <input type="checkbox" checked={conf} onChange={(x) => setConf(x.target.checked)} /> {t('past.confidential')}
      </label>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

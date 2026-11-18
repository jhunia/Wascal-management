/* ==========================================================================
   NEW PROJECT WIZARD  (/projects/new)
   Five steps:
     1. Template  : blank, research project, graduate cohort, event / call
     2. Basics    : code, title, programme, funders, lead, team, countries, dates, budget
     3. Plan      : work packages + deliverables/milestones (pre-filled by the template)
     4. Reports   : funder reporting deadlines (pre-filled: annual + final reports)
     5. Review    : check and create
   Only admins, executives and programme heads can create projects
   (src/lib/permissions.ts → canCreateProject).
   ========================================================================== */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { addMonths } from 'date-fns';
import { ArrowLeft, ArrowRight, Check, FolderPlus, Plus, Trash } from '@phosphor-icons/react';
import type { CountryCode, DeliverableType, ReportObligation } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup, useProjects, useRequests } from '@/api/hooks';
import { canCreateProject } from '@/lib/permissions';
import { countries } from '@/lib/countries';
import { usePrefs } from '@/settings/PrefsContext';
import { formatDate, today, toISO } from '@/lib/dates';
import { money, cx } from '@/lib/cx';
import { Button, Card, ChipPicker, EmptyState, Field, Notice, PageHeader, Select, TagInput, TextArea, TextInput } from '@/ui';
import { TEMPLATES, planFromTemplate, tempId, type DraftDeliverable, type DraftReport, type DraftWP, type Template } from './templates';
import s from './NewProjectPage.module.css';

const STEPS = ['template', 'basics', 'plan', 'reports', 'review'] as const;
type Step = (typeof STEPS)[number];
const TYPES: DeliverableType[] = ['report', 'dataset', 'model', 'policy_brief', 'publication', 'workshop', 'training', 'software', 'other'];
const REPORT_KINDS: ReportObligation['kind'][] = ['technical', 'financial', 'final'];

export function NewProjectPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { people, programmes, funders } = useLookup();
  const { prefs } = usePrefs();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>('template');
  const [tpl, setTpl] = useState<Template>(TEMPLATES[1]);
  const [planFor, setPlanFor] = useState(''); // which template+dates the plan was generated for

  // ---- basics ----
  const start0 = toISO(addMonths(today(), 1));
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [funderNames, setFunderNames] = useState<string[]>([]);
  const [confidential, setConfidential] = useState(false);
  const [leadId, setLeadId] = useState(user!.id);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [ctry, setCtry] = useState<CountryCode[]>([]);
  const [partners, setPartners] = useState('');
  const [start, setStart] = useState(start0);
  const [end, setEnd] = useState(toISO(addMonths(today(), 25)));
  const [budget, setBudget] = useState('');

  // ---- plan ----
  const [wps, setWps] = useState<DraftWP[]>([]);

  // Started from an approved request (/projects/new?request=rq-…): pre-fill what the requester gave.
  const [params] = useSearchParams();
  const { data: projects } = useProjects();
  const { data: requests } = useRequests();
  const request = requests?.find((r) => r.id === params.get('request') && r.status === 'pending');
  useEffect(() => {
    if (!request) return;
    setTitle((v) => v || request.title);
    setSummary((v) => v || request.description);
    if (request.programmeId) setProgrammeId((v) => v || request.programmeId!);
    if (request.proposedLeadId) setLeadId(request.proposedLeadId);
    if (request.countries.length) setCtry(request.countries);
    if (request.expectedStart) setStart(request.expectedStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);
  const [items, setItems] = useState<DraftDeliverable[]>([]);
  const [reports, setReports] = useState<DraftReport[]>([]);

  const financeId = people.find((p) => p.role === 'finance')?.id;
  const usableCountries = Object.keys(countries) as CountryCode[];

  if (!canCreateProject(user!)) {
    return (
      <EmptyState icon={<FolderPlus size={40} />} title={t('newProject.notAllowed')}>
        {t('newProject.notAllowedHint')} <Link to="/projects">{t('project.back')}</Link>
      </EmptyState>
    );
  }

  // ---- validation per step ----
  // Codes must be unique. The server checks all projects (including ones you can't see).
  const codeOk = code.trim().length >= 2 && !(projects ?? []).some((p) => p.code.toUpperCase() === code.trim().toUpperCase());
  const basicsErrors = [
    !code.trim() && t('newProject.err.code'),
    code.trim() && !codeOk && t('errors.codeTaken'),
    !title.trim() && t('newProject.err.title'),
    !programmeId && t('newProject.err.programme'),
    !funderNames.length && t('newProject.err.funder'),
    end <= start && t('errors.endBeforeStart'),
  ].filter(Boolean) as string[];
  const planErrors = [
    wps.some((w) => !w.title.trim() || !w.code.trim()) && t('newProject.err.wpTitle'),
    items.some((d) => !d.title.trim() || !d.code.trim()) && t('newProject.err.itemTitle'),
    new Set(items.map((d) => d.code.trim().toUpperCase())).size !== items.length && t('newProject.err.itemCodes'),
    items.some((d) => d.due < start || d.due > end) && t('newProject.warn.outside'),
  ].filter(Boolean) as string[];
  const reportErrors = [reports.some((r) => !r.title.trim()) && t('newProject.err.reportTitle')].filter(Boolean) as string[];

  const idx = STEPS.indexOf(step);
  const canNext =
    step === 'template' ||
    (step === 'basics' && !basicsErrors.length) ||
    (step === 'plan' && !planErrors.filter((e) => e !== t('newProject.warn.outside')).length) ||
    (step === 'reports' && !reportErrors.length);

  const next = () => {
    const to = STEPS[idx + 1];
    // Build the plan from the template the first time we reach it (or after template/date changes).
    const key = `${tpl.id}|${start}|${end}`;
    if (to === 'plan' && planFor !== key) {
      const plan = planFromTemplate(tpl, start, end, leadId, financeId);
      setWps(plan.workPackages);
      setItems(plan.deliverables);
      setReports(plan.reports);
      setPlanFor(key);
    }
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const back = () => setStep(STEPS[Math.max(0, idx - 1)]);

  const create = () =>
    go(async () => {
      const p = await life.createProject({
        code,
        title,
        summary,
        programmeId,
        funders: funderNames,
        deputyIds: [],
        confidential,
        requestId: request?.id,
        leadId,
        teamIds,
        countries: ctry,
        partners: partners.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
        start,
        end,
        budgetEUR: Number(budget) || 0,
        workPackages: wps.map(({ tempId, code, title, leadId, start, end }) => ({ tempId, code, title, leadId, start, end })),
        deliverables: items.map(({ wpTempId, code, title, type, ownerId, due, isMilestone }) => ({ wpTempId, code, title, type, ownerId, due, isMilestone })),
        reports: reports.map(({ title, kind, ownerId, due }) => ({ title, kind, ownerId, due })),
      });
      navigate(`/projects/${p.id}`);
    });

  const team = Array.from(new Set([leadId, ...teamIds]));
  const personOptions = people.filter((p) => team.includes(p.id));

  return (
    <>
      <PageHeader eyebrow={t('nav.projects')} title={t('newProject.title')} lede={t('newProject.lede')}>
        <ol className={s.stepper}>
          {STEPS.map((st, i) => (
            <li key={st} className={cx(i === idx && s.stepOn, i < idx && s.stepDone)}>
              <span>{i < idx ? <Check size={12} weight="bold" /> : i + 1}</span>
              {t(`newProject.step.${st}`)}
            </li>
          ))}
        </ol>
      </PageHeader>

      {request && (
        <div className={s.requestNote}>
          <Notice tone="info" title={t('requests.fromRequest', { title: request.title })}>
            {request.reason}
          </Notice>
        </div>
      )}

      {/* ---------------- 1. Template ---------------- */}
      {step === 'template' && (
        <div className={s.templates}>
          {TEMPLATES.map((x) => (
            <button
              key={x.id}
              className={cx(s.tpl, tpl.id === x.id && s.tplOn)}
              onClick={() => {
                setTpl(x);
                if (x.programmeId) setProgrammeId(x.programmeId);
              }}
              aria-pressed={tpl.id === x.id}
            >
              <b>{t(`newProject.tpl.${x.id}.name`)}</b>
              <span>{t(`newProject.tpl.${x.id}.desc`)}</span>
              <small>
                {t('newProject.tplCounts', { wps: x.workPackages.length, items: x.deliverables.length })}
              </small>
            </button>
          ))}
        </div>
      )}

      {/* ---------------- 2. Basics ---------------- */}
      {step === 'basics' && (
        <Card>
          <div className={s.grid2}>
            <Field label={t('newProject.code')} hint={t('newProject.codeHint')} error={code.trim() && !codeOk ? t('errors.codeTaken') : undefined}>
              <TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. AGRI-SAHEL" maxLength={20} />
            </Field>
            <Field label={t('project.programme')}>
              <Select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
                <option value="">{t('newProject.choose')}</option>
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={t('newProject.titleField')}>
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t('newProject.summary')} hint={t('common.optional')}>
            <TextArea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} />
          </Field>
          <Field label={t('project.funders')}>
            <TagInput
              label={t('project.funders')}
              value={funderNames}
              onChange={setFunderNames}
              suggestions={funders.map((f) => f.short)}
              placeholder={t('newProject.funderPh')}
            />
          </Field>
          <div className={s.grid3}>
            <Field label={t('newProject.start')}>
              <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('newProject.end')} error={end <= start ? t('errors.endBeforeStart') : undefined}>
              <TextInput type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <Field label={t('newProject.budget')} hint={budget ? money(Number(budget) || 0) : t('common.optional')}>
              <TextInput type="number" min={0} step={1000} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0" />
            </Field>
          </div>
          <Field label={t('project.lead')}>
            <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name} · {p.title}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('newProject.team')} hint={t('newProject.teamHint')}>
            <ChipPicker
              label={t('newProject.team')}
              value={teamIds.filter((x) => x !== leadId)}
              onChange={setTeamIds}
              options={people.filter((p) => p.id !== leadId).map((p) => ({ value: p.id, label: p.name.replace(/^(Dr\.?|Prof\.?)\s+/, '') }))}
            />
          </Field>
          <Field label={t('project.countries')}>
            <ChipPicker label={t('project.countries')} value={ctry} onChange={setCtry} options={usableCountries.map((c) => ({ value: c, label: countries[c][prefs.language] }))} />
          </Field>
          <Field label={t('project.partners')} hint={t('newProject.partnersHint')}>
            <TextInput value={partners} onChange={(e) => setPartners(e.target.value)} placeholder="University of Ghana, FZ Jülich" />
          </Field>
          <label className={s.confRow}>
            <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} />
            <span>
              <b>{t('confidential.make')}</b>
              <small>{t('confidential.hint')}</small>
            </span>
          </label>
          {basicsErrors.length > 0 && <Notice tone="warn" title={t('newProject.toContinue')}>{basicsErrors.join(' · ')}</Notice>}
        </Card>
      )}

      {/* ---------------- 3. Plan ---------------- */}
      {step === 'plan' && (
        <div className={s.stack}>
          <Card
            title={t('project.workPackages')}
            meta={String(wps.length)}
            actions={
              <Button size="sm" icon={<Plus size={14} weight="bold" />} onClick={() => setWps([...wps, { tempId: tempId(), code: `WP${wps.length + 1}`, title: '', leadId, start, end }])}>
                {t('newProject.addWp')}
              </Button>
            }
            flush
          >
            {wps.length === 0 && <p className={s.emptyRow}>{t('newProject.noWps')}</p>}
            {wps.map((w, i) => (
              <div key={w.tempId} className={cx(s.row, s.rowWp)}>
                <TextInput aria-label={t('newProject.code')} value={w.code} onChange={(e) => setWps(wps.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} />
                <TextInput aria-label={t('newProject.titleField')} placeholder={t('newProject.titleField')} value={w.title} onChange={(e) => setWps(wps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <Select aria-label={t('project.lead')} value={w.leadId} onChange={(e) => setWps(wps.map((x, j) => (j === i ? { ...x, leadId: e.target.value } : x)))}>
                  {personOptions.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
                <TextInput type="date" aria-label={t('newProject.start')} value={w.start} onChange={(e) => setWps(wps.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <TextInput type="date" aria-label={t('newProject.end')} value={w.end} onChange={(e) => setWps(wps.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash size={16} />}
                  aria-label={t('common.remove')}
                  onClick={() => {
                    setWps(wps.filter((_, j) => j !== i));
                    setItems(items.filter((d) => d.wpTempId !== w.tempId));
                  }}
                />
              </div>
            ))}
          </Card>

          <Card
            title={t('newProject.items')}
            meta={String(items.length)}
            actions={
              <Button
                size="sm"
                icon={<Plus size={14} weight="bold" />}
                disabled={!wps.length}
                onClick={() =>
                  setItems([
                    ...items,
                    { tempId: tempId(), wpTempId: wps[wps.length - 1].tempId, code: `D${items.length + 1}`, title: '', type: 'report', ownerId: leadId, due: end, isMilestone: false },
                  ])
                }
              >
                {t('newProject.addItem')}
              </Button>
            }
            flush
          >
            {items.length === 0 && <p className={s.emptyRow}>{wps.length ? t('newProject.noItems') : t('newProject.addWpFirst')}</p>}
            {items.map((d, i) => {
              const set = (patch: Partial<DraftDeliverable>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={d.tempId} className={cx(s.row, s.rowItem)}>
                  <TextInput aria-label={t('newProject.code')} value={d.code} onChange={(e) => set({ code: e.target.value })} />
                  <TextInput aria-label={t('newProject.titleField')} placeholder={t('newProject.titleField')} value={d.title} onChange={(e) => set({ title: e.target.value })} />
                  <Select aria-label={t('item.workPackage')} value={d.wpTempId} onChange={(e) => set({ wpTempId: e.target.value })}>
                    {wps.map((w) => (
                      <option key={w.tempId} value={w.tempId}>{w.code}</option>
                    ))}
                  </Select>
                  <Select aria-label={t('item.type')} value={d.type} onChange={(e) => set({ type: e.target.value as DeliverableType })}>
                    {TYPES.map((x) => (
                      <option key={x} value={x}>{t(`dtype.${x}`)}</option>
                    ))}
                  </Select>
                  <Select aria-label={t('item.owner')} value={d.ownerId} onChange={(e) => set({ ownerId: e.target.value })}>
                    {personOptions.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  <TextInput type="date" aria-label={t('item.due')} value={d.due} onChange={(e) => set({ due: e.target.value })} className={d.due < start || d.due > end ? s.warnInput : undefined} />
                  <label className={s.check} title={t('kind.milestone')}>
                    <input type="checkbox" checked={d.isMilestone} onChange={(e) => set({ isMilestone: e.target.checked })} />
                    <span>◆</span>
                  </label>
                  <Button variant="ghost" size="sm" icon={<Trash size={16} />} aria-label={t('common.remove')} onClick={() => setItems(items.filter((_, j) => j !== i))} />
                </div>
              );
            })}
          </Card>
          {planErrors.length > 0 && <Notice tone="warn">{planErrors.join(' · ')}</Notice>}
          <p className={s.hint}>{t('newProject.planHint')}</p>
        </div>
      )}

      {/* ---------------- 4. Funder reports ---------------- */}
      {step === 'reports' && (
        <div className={s.stack}>
          <Card
            title={t('project.funderReports')}
            meta={String(reports.length)}
            actions={
              <Button size="sm" icon={<Plus size={14} weight="bold" />} onClick={() => setReports([...reports, { tempId: tempId(), title: '', kind: 'technical', ownerId: leadId, due: end }])}>
                {t('newProject.addReport')}
              </Button>
            }
            flush
          >
            {reports.length === 0 && <p className={s.emptyRow}>{t('newProject.noReports')}</p>}
            {reports.map((r, i) => {
              const set = (patch: Partial<DraftReport>) => setReports(reports.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={r.tempId} className={cx(s.row, s.rowReport)}>
                  <TextInput aria-label={t('newProject.titleField')} placeholder={t('newProject.titleField')} value={r.title} onChange={(e) => set({ title: e.target.value })} />
                  <Select aria-label={t('item.type')} value={r.kind} onChange={(e) => set({ kind: e.target.value as ReportObligation['kind'] })}>
                    {REPORT_KINDS.map((k) => (
                      <option key={k} value={k}>{t(`reportKind.${k}`)}</option>
                    ))}
                  </Select>
                  <Select aria-label={t('item.owner')} value={r.ownerId} onChange={(e) => set({ ownerId: e.target.value })}>
                    {people.filter((p) => team.includes(p.id) || p.role === 'finance').map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  <TextInput type="date" aria-label={t('item.due')} value={r.due} onChange={(e) => set({ due: e.target.value })} />
                  <Button variant="ghost" size="sm" icon={<Trash size={16} />} aria-label={t('common.remove')} onClick={() => setReports(reports.filter((_, j) => j !== i))} />
                </div>
              );
            })}
          </Card>
          <p className={s.hint}>{t('newProject.reportsHint')}</p>
        </div>
      )}

      {/* ---------------- 5. Review ---------------- */}
      {step === 'review' && (
        <Card title={t('newProject.reviewTitle')}>
          <dl className={s.review}>
            <dt>{t('newProject.code')}</dt>
            <dd><b>{code}</b> · {title}</dd>
            <dt>{t('project.programme')}</dt>
            <dd>{programmes.find((p) => p.id === programmeId)?.name}</dd>
            <dt>{t('project.funders')}</dt>
            <dd>{funderNames.join(', ')}</dd>
            <dt>{t('confidential.label')}</dt>
            <dd>{confidential ? t('confidential.yes') : t('confidential.no')}</dd>
            <dt>{t('project.dates')}</dt>
            <dd>{formatDate(start)} → {formatDate(end)}</dd>
            <dt>{t('project.lead')}</dt>
            <dd>{people.find((p) => p.id === leadId)?.name}</dd>
            <dt>{t('newProject.team')}</dt>
            <dd>{team.length} · {team.map((id) => people.find((p) => p.id === id)?.name).join(', ')}</dd>
            <dt>{t('newProject.plan')}</dt>
            <dd>{t('newProject.planSummary', { wps: wps.length, items: items.length, ms: items.filter((d) => d.isMilestone).length, reports: reports.length })}</dd>
            <dt>{t('newProject.budget')}</dt>
            <dd>{budget ? money(Number(budget)) : '—'}</dd>
            <dt>{t('newProject.startsAs')}</dt>
            <dd>{start > toISO(today()) ? t('newProject.startsPlanned', { date: formatDate(start) }) : t('newProject.startsActive')}</dd>
          </dl>
          {error && <Notice tone="danger">{error}</Notice>}
        </Card>
      )}

      {/* ---------------- footer ---------------- */}
      <div className={s.footer}>
        {idx > 0 ? (
          <Button icon={<ArrowLeft size={16} />} onClick={back}>
            {t('common.back')}
          </Button>
        ) : (
          <Link to="/projects" className={s.cancel}>{t('common.cancel')}</Link>
        )}
        {step !== 'review' ? (
          <Button variant="primary" onClick={next} disabled={!canNext}>
            {t('common.next')} <ArrowRight size={16} />
          </Button>
        ) : (
          <Button variant="accent" icon={<FolderPlus size={18} weight="bold" />} onClick={create} disabled={busy}>
            {busy ? t('common.saving') : t('newProject.create')}
          </Button>
        )}
      </div>
    </>
  );
}

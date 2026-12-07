/* ==========================================================================
   PAST PROJECTS  (/past-projects): WASCAL's project record.
     • Projects from before the tracker (the archive, server/src/routes/archive.ts)
     • plus projects that were closed inside the tracker
   Used for funder "track record" tables, leadership numbers ("BMFTR funding
   since 2012") and memory when people leave.
     Header : one sentence (how many, which years, total value*) and buttons:
              Export track record (everyone) · Import · Add (leadership + finance)
     Filters: search · funder · programme · country · from year · to year
     List   : project · funders · years · lead · countries · budget*
   * budgets only for leadership + finance.
   Past projects never count in health, alerts, the Overview or My work.
   ========================================================================== */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Archive, DownloadSimple, MagnifyingGlass, Plus, UploadSimple } from '@phosphor-icons/react';
import type { CountryCode, PastKind, PastRole } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useLookup, usePastProjects, useProjects } from '@/api/hooks';
import { usePrefs } from '@/settings/PrefsContext';
import { countries } from '@/lib/countries';
import { money } from '@/lib/cx';
import { Button, Card, EmptyState, FilterSelect, PageHeader, SkeletonRows, Tag, TextInput } from '@/ui';
import { PastProjectSheet } from './PastProjectSheet';
import { ImportSheet } from './ImportSheet';
import { download, toCsv } from './csv';
import s from './PastProjectsPage.module.css';

export const KINDS: PastKind[] = ['research', 'capacity', 'advisory', 'infrastructure', 'event', 'other'];

/** One row of the list, from either source. */
interface Row {
  id: string;
  source: 'archive' | 'tracker';
  code: string;
  title: string;
  programmeId?: string;
  funderIds: string[];
  start: string;
  end: string;
  budget: number | null; // null = not allowed to see
  share: number | null; // WASCAL's part (null = not known / not allowed)
  grantNumber: string;
  role: PastRole | '';
  kind: PastKind | '';
  countries: CountryCode[];
  lead: string;
  results: string;
}

export function PastProjectsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { prefs } = usePrefs();
  const { data: past, isLoading } = usePastProjects();
  const { data: projects } = useProjects();
  const { funder, funders, programme, programmes, person } = useLookup();
  const canManage = user!.can.manageArchive;
  const seesMoney = canManage; // same people: leadership + finance

  const [q, setQ] = useState('');
  const [fund, setFund] = useState('all');
  const [prog, setProg] = useState('all');
  const [ctry, setCtry] = useState('all');
  const [from, setFrom] = useState('all');
  const [to, setTo] = useState('all');
  const [role, setRole] = useState('all');
  const [kind, setKind] = useState('all');
  const [open, setOpen] = useState<null | { id?: string; edit?: boolean }>(null);
  const [importing, setImporting] = useState(false);

  const rows: Row[] = useMemo(() => {
    const a: Row[] = (past ?? []).map((p) => ({
      id: p.id, source: 'archive', code: p.code, title: p.title, programmeId: p.programmeId, funderIds: p.funderIds, start: p.start, end: p.end,
      budget: seesMoney ? p.budgetEUR : null, share: seesMoney && p.wascalShareEUR ? p.wascalShareEUR : null, grantNumber: p.grantNumber,
      role: p.role, kind: p.kind, countries: p.countries, lead: p.leadName, results: p.results,
    }));
    const b: Row[] = (projects ?? [])
      .filter((p) => p.status === 'closed')
      .map((p) => ({
        id: p.id, source: 'tracker', code: p.code, title: p.title, programmeId: p.programmeId, funderIds: p.funderIds, start: p.start, end: p.end,
        budget: p.can.seeBudget ? p.budgetEUR : null, share: null, grantNumber: '', role: 'lead', kind: '',
        countries: p.countries, lead: person(p.leadId)?.name ?? '', results: p.summary,
      }));
    return [...a, ...b].sort((x, y) => y.end.localeCompare(x.end) || x.title.localeCompare(y.title));
  }, [past, projects, seesMoney, person]);

  const years = useMemo(() => {
    const ys = rows.flatMap((r) => [Number(r.start.slice(0, 4)), Number(r.end.slice(0, 4))]);
    if (!ys.length) return [];
    const out: number[] = [];
    for (let y = Math.max(...ys); y >= Math.min(...ys); y--) out.push(y);
    return out;
  }, [rows]);

  const list = rows.filter((r) => {
    const needle = q.trim().toLowerCase();
    if (needle && ![r.title, r.code, r.lead, r.results].some((x) => x.toLowerCase().includes(needle))) return false;
    if (fund !== 'all' && !r.funderIds.includes(fund)) return false;
    if (prog !== 'all' && r.programmeId !== prog) return false;
    if (ctry !== 'all' && !r.countries.includes(ctry as CountryCode)) return false;
    if (role !== 'all' && r.role !== role) return false;
    if (kind !== 'all' && r.kind !== kind) return false;
    // year range: the project ran at some point in it
    if (from !== 'all' && Number(r.end.slice(0, 4)) < Number(from)) return false;
    if (to !== 'all' && Number(r.start.slice(0, 4)) > Number(to)) return false;
    return true;
  });

  const yearsOf = (r: Row) => {
    const a = r.start.slice(0, 4);
    const b = r.end.slice(0, 4);
    return a === b ? a : `${a}–${b}`;
  };
  const fundersOf = (r: Row) => r.funderIds.map((f) => funder(f)?.short ?? '').filter(Boolean).join(', ');
  const countriesOf = (r: Row) => r.countries.map((c) => countries[c]?.[prefs.language] ?? c).join(', ');
  const total = list.reduce((sum, r) => sum + (r.budget ?? 0), 0);
  const shareTotal = list.reduce((sum, r) => sum + (r.share ?? 0), 0);
  const firstYear = list.length ? Math.min(...list.map((r) => Number(r.start.slice(0, 4)))) : 0;
  const lastYear = list.length ? Math.max(...list.map((r) => Number(r.end.slice(0, 4)))) : 0;

  // "Track record" CSV of what is on screen (what proposals ask for)
  const exportCsv = () => {
    const data = list.map((r) => ({
      Project: r.title, Code: r.code, Funders: fundersOf(r), Years: yearsOf(r), Programme: r.programmeId ? programme(r.programmeId)?.name ?? '' : '',
      'WASCAL role': r.role ? t(`past.role.${r.role}`) : '', Type: r.kind ? t(`past.kind.${r.kind}`) : '',
      Countries: countriesOf(r), Lead: r.lead,
      ...(seesMoney ? { 'Total budget (EUR)': r.budget ?? '', 'WASCAL share (EUR)': r.share ?? '', 'Grant number': r.grantNumber } : {}),
      Results: r.results,
    }));
    const cols = [
      'Project', 'Code', 'Funders', 'Years', 'Programme', 'WASCAL role', 'Type', 'Countries', 'Lead',
      ...(seesMoney ? ['Total budget (EUR)', 'WASCAL share (EUR)', 'Grant number'] : []), 'Results',
    ];
    download('wascal-track-record.csv', toCsv(data, cols));
  };

  return (
    <>
      <PageHeader
        eyebrow={t('nav.projects')}
        title={t('past.title')}
        lede={
          list.length ? (
            <>
              {t('past.lede', { count: list.length, from: firstYear, to: lastYear })}
              {seesMoney && total > 0 && ` ${t('past.ledeWorth', { total: money(total) })}`}
              {seesMoney && shareTotal > 0 && ` ${t('past.ledeShare', { share: money(shareTotal) })}`}
            </>
          ) : (
            t('past.ledeEmpty')
          )
        }
        actions={
          <div className={s.actions}>
            <Button icon={<DownloadSimple size={16} />} onClick={exportCsv} disabled={!list.length}>
              {t('past.export')}
            </Button>
            {canManage && (
              <>
                <Button icon={<UploadSimple size={16} />} onClick={() => setImporting(true)}>
                  {t('past.import')}
                </Button>
                <Button variant="primary" icon={<Plus size={16} weight="bold" />} onClick={() => setOpen({ edit: true })}>
                  {t('past.add')}
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className={s.filters}>
        <label className={s.search}>
          <MagnifyingGlass size={16} aria-hidden />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('past.search')} aria-label={t('past.search')} />
        </label>
        <FilterSelect label={t('project.funders')} value={fund} onChange={setFund}>
          <option value="all">{t('past.allFunders')}</option>
          {funders.map((f) => (
            <option key={f.id} value={f.id}>{f.short}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('filters.programme')} value={prog} onChange={setProg}>
          <option value="all">{t('filters.allProgrammes')}</option>
          {programmes.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('project.countries')} value={ctry} onChange={setCtry}>
          <option value="all">{t('past.allCountries')}</option>
          {(Object.keys(countries) as CountryCode[]).map((c) => (
            <option key={c} value={c}>{countries[c][prefs.language]}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('past.roleLabel')} value={role} onChange={setRole}>
          <option value="all">{t('past.anyRole')}</option>
          {(['lead', 'partner', 'subcontractor'] as const).map((r) => (
            <option key={r} value={r}>{t(`past.role.${r}`)}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('past.kindLabel')} value={kind} onChange={setKind}>
          <option value="all">{t('past.anyKind')}</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>{t(`past.kind.${k}`)}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('past.from')} value={from} onChange={setFrom}>
          <option value="all">{t('past.anyYear')}</option>
          {[...years].reverse().map((y) => (
            <option key={y} value={y}>{t('past.fromYear', { year: y })}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('past.to')} value={to} onChange={setTo}>
          <option value="all">{t('past.anyYear')}</option>
          {years.map((y) => (
            <option key={y} value={y}>{t('past.toYear', { year: y })}</option>
          ))}
        </FilterSelect>
      </div>

      <Card flush>
        {isLoading ? (
          <SkeletonRows rows={6} />
        ) : !list.length ? (
          <EmptyState icon={<Archive size={40} weight="duotone" />} title={t('past.none')}>
            {canManage ? t('past.noneHintManage') : t('past.noneHint')}
          </EmptyState>
        ) : (
          <ul className={s.list}>
            {list.map((r) => {
              const inner = (
                <>
                  <span className={s.what}>
                    <b>{r.title}</b>
                    <small>
                      {[r.code, r.programmeId ? programme(r.programmeId)?.short : '', r.role ? t(`past.role.${r.role}`) : '', r.kind ? t(`past.kind.${r.kind}`) : '']
                        .filter(Boolean)
                        .join(' · ')}
                      {r.source === 'tracker' && <Tag>{t('past.inTracker')}</Tag>}
                    </small>
                  </span>
                  <span className={s.col}>
                    <small>{t('project.funders')}</small>
                    {fundersOf(r) || '—'}
                  </span>
                  <span className={s.col}>
                    <small>{t('past.years')}</small>
                    {yearsOf(r)}
                  </span>
                  <span className={s.col}>
                    <small>{t('project.lead')}</small>
                    {r.lead || '—'}
                  </span>
                  {seesMoney && (
                    <span className={`${s.col} ${s.num}`}>
                      <small>{t('summary.budget')}</small>
                      {r.budget ? money(r.budget) : '—'}
                      {r.share && r.share !== r.budget ? <em className={s.share}>{t('past.shareShort', { share: money(r.share) })}</em> : null}
                    </span>
                  )}
                </>
              );
              return (
                <li key={`${r.source}-${r.id}`}>
                  {r.source === 'tracker' ? (
                    <Link to={`/projects/${r.id}`} className={s.row}>
                      {inner}
                    </Link>
                  ) : (
                    <button className={s.row} onClick={() => setOpen({ id: r.id })}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className={s.note}>{t('past.note')}</p>

      {open && <PastProjectSheet id={open.id} startEditing={!!open.edit} onClose={() => setOpen(null)} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} />}
    </>
  );
}

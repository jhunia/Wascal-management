/* ==========================================================================
   PROJECT PAGE  (/projects/:projectId/:tab?)
   Header : Projects › CODE · title · one meta line (health · status ·
            programme · led by · dates) · "More" menu
   Four tabs:
     Summary          how it is going and what is next (./tabs/SummaryTab)
     Work             the plan, seen several ways:
                        Board · Grid · Schedule · Charts (like Planner)
                        Timeline (Gantt) · Deliverables (outputs + reports)
     Updates          the progress diary · History (every change)
     Team & reports   who is on it · the funder reporting calendar
   "More" menu: Status report (PDF), Update spending (finance on the team,
   executives), and for leads, programme heads,
   executives and admins: Edit details · Change status · Change lead ·
   Confidential on/off.
   The view is part of the URL so it can be linked or bookmarked, and old
   links keep working: /projects/p-pv2h/timeline opens Work → Timeline,
   /projects/p-pv2h/reports opens Team & reports, /overview opens Summary.
   ========================================================================== */
import { useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CaretDown, CaretRight, Crown, CurrencyEur, FilePdf, LockKey, LockKeyOpen, PencilSimple, Swap } from '@phosphor-icons/react';
import { useBusy, useLifecycle, useLookup, useProject } from '@/api/hooks';
import { LimitedProjectView } from './LimitedProjectView';
import { projectHealth } from '@/lib/health';
import { Button, EmptyState, HealthBadge, Menu, Notice, PageHeader, Skeleton } from '@/ui';
import { formatDate, formatMonthYear } from '@/lib/dates';
import { EditProjectSheet } from './sheets/EditProjectSheet';
import { StatusSheet } from './sheets/StatusSheet';
import { ChangeLeadSheet } from './sheets/TeamSheets';
import { SpendingSheet } from './sheets/SpendingSheet';
import { HistoryTab } from './tabs/HistoryTab';
import { SummaryTab } from './tabs/SummaryTab';
import { TimelineTab } from './tabs/TimelineTab';
import { DeliverablesTab } from './tabs/DeliverablesTab';
import { UpdatesTab } from './tabs/UpdatesTab';
import { ReportsTab } from './tabs/ReportsTab';
import { TeamTab } from './tabs/TeamTab';
import { PlanTab, type PlanView } from './planner/PlanTab';
import { cx } from '@/lib/cx';
import l from '@/features/shared/layout.module.css';
import s from './ProjectDetailPage.module.css';

type Top = 'summary' | 'work' | 'updates' | 'team';
const PLAN_VIEWS: PlanView[] = ['board', 'grid', 'schedule', 'charts'];
const WORK_VIEWS = ['board', 'grid', 'schedule', 'charts', 'timeline', 'deliverables'] as const;
const UPDATE_VIEWS = ['updates', 'history'] as const;

/** Which of the four tabs a view in the address belongs to. */
function topOf(view: string): Top {
  if ((WORK_VIEWS as readonly string[]).includes(view)) return 'work';
  if ((UPDATE_VIEWS as readonly string[]).includes(view)) return 'updates';
  if (view === 'team' || view === 'reports') return 'team';
  return 'summary'; // 'summary', the old 'overview', or anything unknown
}
const TOPS: { key: Top; to: string }[] = [
  { key: 'summary', to: 'summary' },
  { key: 'work', to: 'board' },
  { key: 'updates', to: 'updates' },
  { key: 'team', to: 'team' },
];

export function ProjectDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { projectId = '', tab = 'summary' } = useParams();
  const { data: p, isLoading } = useProject(projectId);
  const { person, programme } = useLookup();
  const [sheet, setSheet] = useState<null | 'edit' | 'status' | 'lead' | 'spending'>(null);
  const life = useLifecycle();
  const conf = useBusy();

  if (isLoading) {
    return (
      <div className={s.loading}>
        <Skeleton h={14} w={120} />
        <Skeleton h={36} w="60%" />
        <Skeleton h={200} r={10} />
      </div>
    );
  }
  if (!p) {
    return (
      <EmptyState title={t('project.notFound')}>
        <Link to="/projects">{t('project.back')}</Link>
      </EmptyState>
    );
  }

  // Not on this project: general information + key dates only
  if (p.access === 'limited') return <LimitedProjectView project={p} />;

  const top = topOf(tab);
  const manage = p.can.manage;
  const paused = p.status === 'on_hold' || p.status === 'cancelled' || p.status === 'closed';
  const sub = (views: readonly string[]) => (
    <nav className={s.sub} aria-label={t(`project.top.${top}`)}>
      {views.map((k) => (
        <NavLink key={k} to={`/projects/${p.id}/${k}`} className={cx(s.subItem, tab === k && s.subOn, k === 'charts' && s.subSplit)} replace>
          {t(`project.tab.${k}`)}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <>
      <PageHeader
        above={
          <div className={s.crumb}>
            <Link to="/projects">{t('nav.projects')}</Link>
            <CaretRight size={13} aria-hidden />
            <span>{p.code}</span>
            {p.confidential && (
              <span className={s.confidential} title={t('confidential.hint')}>
                <LockKey size={13} weight="fill" /> {t('confidential.label')}
              </span>
            )}
          </div>
        }
        title={p.title}
        lede={
          <span className={s.meta}>
            <HealthBadge health={projectHealth(p)} />
            {p.status !== 'active' && <span className={cx(s.status, s[p.status])}>{t(`projectStatus.${p.status}`)}</span>}
            <span>{programme(p.programmeId)?.short}</span>
            <span>{t('project.ledBy', { name: person(p.leadId)?.name })}</span>
            <span>
              {formatMonthYear(p.start)} – {formatMonthYear(p.end)}
            </span>
          </span>
        }
        actions={
          <Menu
            label={t('project.more')}
            align="right"
            trigger={<Button icon={<CaretDown size={14} weight="bold" />}>{t('project.more')}</Button>}
            items={[
              { label: t('project.statusReport'), icon: <FilePdf size={18} />, onSelect: () => navigate(`/reports?project=${p.id}`) },
              { label: t('spending.menu'), icon: <CurrencyEur size={18} />, hidden: !p.can.editSpent, onSelect: () => setSheet('spending') },
              { label: t('project.editDetails'), icon: <PencilSimple size={18} />, hidden: !manage, onSelect: () => setSheet('edit') },
              { label: t('project.changeStatus'), icon: <Swap size={18} />, hidden: !manage && !p.can.changeLifecycle, onSelect: () => setSheet('status') },
              { label: t('project.changeLead'), icon: <Crown size={18} />, hidden: !manage, onSelect: () => setSheet('lead') },
              {
                label: p.confidential ? t('confidential.makeOpen') : t('confidential.make'),
                icon: p.confidential ? <LockKeyOpen size={18} /> : <LockKey size={18} />,
                hidden: !p.can.setConfidential,
                onSelect: () => {
                  if (confirm(p.confidential ? t('confidential.confirmOff') : t('confidential.confirmOn'))) conf.go(() => life.setConfidential(p.id, !p.confidential));
                },
              },
            ]}
          />
        }
      />

      {paused && (
        <div className={s.statusNotice}>
          <Notice tone={p.status === 'cancelled' ? 'danger' : p.status === 'closed' ? 'ok' : 'warn'} title={t(`project.statusNotice.${p.status}`, { date: p.statusChangedOn ? formatDate(p.statusChangedOn) : '' })}>
            {p.statusReason && <>“{p.statusReason}”</>}
            {manage && (
              <>
                {' '}
                <button className={s.inlineLink} onClick={() => setSheet('status')}>{t('project.changeStatus')}</button>
              </>
            )}
          </Notice>
        </div>
      )}

      <nav className={s.tabs} aria-label={t('project.sections')}>
        {TOPS.map(({ key, to }) => (
          <NavLink key={key} to={`/projects/${p.id}/${to}`} className={cx(s.tab, top === key && s.tabOn)} replace>
            {key === 'team' ? (
              <>
                <b className={s.wide}>{t('project.top.team')}</b>
                <b className={s.narrow}>{t('project.tab.team')}</b>
              </>
            ) : (
              t(`project.top.${key}`)
            )}
            {key === 'work' && <span>{p.deliverables.length}</span>}
          </NavLink>
        ))}
      </nav>

      <div className={s.body}>
        {top === 'summary' && <SummaryTab project={p} />}

        {top === 'work' && (
          <>
            {sub(WORK_VIEWS)}
            {(PLAN_VIEWS as string[]).includes(tab) && <PlanTab project={p} view={tab as PlanView} />}
            {tab === 'timeline' && <TimelineTab project={p} />}
            {tab === 'deliverables' && <DeliverablesTab project={p} />}
          </>
        )}

        {top === 'updates' && (
          <>
            {sub(UPDATE_VIEWS)}
            {tab === 'history' ? <HistoryTab project={p} /> : <UpdatesTab project={p} />}
          </>
        )}

        {top === 'team' && (
          <div className={l.stack}>
            <TeamTab project={p} />
            <div id="reports">
              <ReportsTab project={p} />
            </div>
          </div>
        )}
      </div>

      {sheet === 'edit' && <EditProjectSheet project={p} onClose={() => setSheet(null)} />}
      {sheet === 'status' && <StatusSheet project={p} onClose={() => setSheet(null)} />}
      {sheet === 'lead' && <ChangeLeadSheet project={p} onClose={() => setSheet(null)} />}
      {sheet === 'spending' && <SpendingSheet project={p} onClose={() => setSheet(null)} />}
    </>
  );
}

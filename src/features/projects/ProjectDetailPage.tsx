/* ==========================================================================
   PROJECT DETAIL  (/projects/:projectId/:tab?)
   Header with the project's vital signs, then tabs:
     board · grid · schedule · charts   (the Plans views, like Planner)
     overview · timeline · deliverables · updates · reports · team · history
   "Manage" menu (leads, programme heads, executives, admins):
     Edit details · Change status (on hold / cancel / close / resume) · Change lead
   Each tab's content is in ./tabs/. The tab is part of the URL so it can
   be linked/bookmarked (e.g. /projects/p-pv2h/timeline).
   ========================================================================== */
import { useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageGuide } from '@/features/tour/PageGuide';
import { ArrowLeft, CaretDown, Crown, FilePdf, LockKey, LockKeyOpen, NotePencil, PencilSimple, Swap } from '@phosphor-icons/react';
import { useBusy, useLifecycle, useLookup, useProject } from '@/api/hooks';
import { LimitedProjectView } from './LimitedProjectView';
import { useAuth } from '@/auth/AuthContext';
import { formatDate } from '@/lib/dates';
import { projectHealth } from '@/lib/health';
import { canPostUpdate } from '@/lib/permissions';
import { useComposer } from '@/layout/Composer';
import { Avatar, Button, ButtonLink, EmptyState, HealthBadge, Menu, Notice, PageHeader, Skeleton, Tag } from '@/ui';
import { EditProjectSheet } from './sheets/EditProjectSheet';
import { StatusSheet } from './sheets/StatusSheet';
import { ChangeLeadSheet } from './sheets/TeamSheets';
import { HistoryTab } from './tabs/HistoryTab';
import { OverviewTab } from './tabs/OverviewTab';
import { TimelineTab } from './tabs/TimelineTab';
import { DeliverablesTab } from './tabs/DeliverablesTab';
import { UpdatesTab } from './tabs/UpdatesTab';
import { ReportsTab } from './tabs/ReportsTab';
import { TeamTab } from './tabs/TeamTab';
import { PlanTab, type PlanView } from './planner/PlanTab';
import { cx } from '@/lib/cx';
import s from './ProjectDetailPage.module.css';

const PLAN_VIEWS: PlanView[] = ['board', 'grid', 'schedule', 'charts'];
const TABS = ['board', 'grid', 'schedule', 'charts', 'overview', 'timeline', 'deliverables', 'updates', 'reports', 'team', 'history'] as const;
type TabKey = (typeof TABS)[number];

export function ProjectDetailPage() {
  const { t } = useTranslation();
  const { projectId = '', tab = 'board' } = useParams();
  const { data: p, isLoading } = useProject(projectId);
  const { person, funder, programme } = useLookup();
  const { openComposer } = useComposer();
  const { user } = useAuth();
  const [sheet, setSheet] = useState<null | 'edit' | 'status' | 'lead'>(null);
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

  const active: TabKey = (TABS as readonly string[]).includes(tab) ? (tab as TabKey) : 'board';
  const lead = person(p.leadId);
  const manage = p.can.manage;
  const paused = p.status === 'on_hold' || p.status === 'cancelled' || p.status === 'closed';

  return (
    <>
      <PageHeader
        above={
          <>
            <Link to="/projects" className={s.back}>
              <ArrowLeft size={14} /> {t('nav.projects')}
            </Link>
            <div className={s.headTop}>
              <span className={s.code}>{p.code}</span>
              {p.confidential && (
                <span className={s.confidential} title={t('confidential.hint')}>
                  <LockKey size={13} weight="fill" /> {t('confidential.label')}
                </span>
              )}
              <HealthBadge health={projectHealth(p)} />
              <span className={cx(s.status, s[p.status])}>{t(`projectStatus.${p.status}`)}</span>
            </div>
          </>
        }
        title={p.title}
        lede={p.summary}
        actions={
          <>
            {manage && (
              <Menu
                label={t('project.manage')}
                trigger={<Button icon={<CaretDown size={14} weight="bold" />}>{t('project.manage')}</Button>}
                items={[
                  { label: t('project.editDetails'), icon: <PencilSimple size={18} />, onSelect: () => setSheet('edit') },
                  { label: t('project.changeStatus'), icon: <Swap size={18} />, onSelect: () => setSheet('status') },
                  { label: t('project.changeLead'), icon: <Crown size={18} />, onSelect: () => setSheet('lead') },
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
            )}
            <ButtonLink to={`/reports?project=${p.id}`} icon={<FilePdf size={18} />}>
              {t('project.statusReport')}
            </ButtonLink>
            {canPostUpdate(user!, p) && !paused && (
              <Button variant="accent" icon={<NotePencil size={18} weight="bold" />} onClick={() => openComposer({ projectId: p.id })}>
                {t('updates.post')}
              </Button>
            )}
          </>
        }
      >
        <dl className={s.facts}>
          <div>
            <dt>{t('project.lead')}</dt>
            <dd className={s.lead}>
              <Avatar person={lead} size={22} /> {lead?.name}
            </dd>
          </div>
          <div>
            <dt>{t('project.programme')}</dt>
            <dd>{programme(p.programmeId)?.short}</dd>
          </div>
          <div>
            <dt>{t('project.funders')}</dt>
            <dd className={s.tags}>
              {p.funderIds.map((f) => (
                <Tag key={f} title={funder(f)?.name}>{funder(f)?.short}</Tag>
              ))}
            </dd>
          </div>
          <div>
            <dt>{t('project.dates')}</dt>
            <dd className="mono">
              {formatDate(p.start)} → {formatDate(p.end)}
            </dd>
          </div>
          <div>
            <dt>{t('project.countries')}</dt>
            <dd className={s.tags}>
              {p.countries.map((c) => (
                <Tag key={c}>{c}</Tag>
              ))}
            </dd>
          </div>
        </dl>
      </PageHeader>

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

      <PageGuide page="project" />

      <nav className={s.tabs} aria-label={t('project.sections')}>
        {TABS.map((k) => (
          <NavLink key={k} to={`/projects/${p.id}/${k}`} className={cx(s.tab, active === k && s.tabOn, k === 'charts' && s.tabSplit)} replace>
            {t(`project.tab.${k}`)}
            {k === 'deliverables' && <span className="mono">{p.deliverables.length}</span>}
            {k === 'reports' && p.reports.length > 0 && <span className="mono">{p.reports.length}</span>}
          </NavLink>
        ))}
      </nav>

      <div className={s.body}>
        {(PLAN_VIEWS as string[]).includes(active) && <PlanTab project={p} view={active as PlanView} />}
        {active === 'overview' && <OverviewTab project={p} />}
        {active === 'timeline' && <TimelineTab project={p} />}
        {active === 'deliverables' && <DeliverablesTab project={p} />}
        {active === 'updates' && <UpdatesTab project={p} />}
        {active === 'reports' && <ReportsTab project={p} />}
        {active === 'team' && <TeamTab project={p} />}
        {active === 'history' && <HistoryTab project={p} />}
      </div>

      {sheet === 'edit' && <EditProjectSheet project={p} onClose={() => setSheet(null)} />}
      {sheet === 'status' && <StatusSheet project={p} onClose={() => setSheet(null)} />}
      {sheet === 'lead' && <ChangeLeadSheet project={p} onClose={() => setSheet(null)} />}
    </>
  );
}

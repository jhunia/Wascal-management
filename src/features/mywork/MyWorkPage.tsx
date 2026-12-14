/* ==========================================================================
   MY WORK  (/my-work): each person's home screen. One question: what do I
   need to do, and what first?
     Header : today's date · greeting · one plain sentence
              ("2 things are late and 3 are due this week")
     Left   : one list in order of urgency: Late · This week · Next 30 days ·
              Later (features/shared/WorkList.tsx). The Late group IS the
              deadline alert on this page (no strip on top).
     Right  : my projects (health + progress) and latest updates on them
   Toggle: "My tasks" = items I own (the default);
           "Whole team" = every open item on the projects I'm on, whoever owns it.
   UPDATERS (secretaries, project leads and deputies) also get "Projects to
   keep up to date" first: each project they update, the ones not updated for
   the longest on top. A SECRETARY owns no deadlines, so they see every open
   deadline on their directors' projects (no toggle).
   ========================================================================== */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { useDeadlines, useLookup, useProjects, useUpdates } from '@/api/hooks';
import { formatLongDay, formatShort, today } from '@/lib/dates';
import { isItemOpen, overdueCount, projectHealth, projectProgress } from '@/lib/health';
import { Avatar, Card, EmptyState, HealthBadge, PageHeader, Segmented, SkeletonRows } from '@/ui';
import { bucketOf } from '@/features/shared/DeadlineLedger';
import { WorkList } from '@/features/shared/WorkList';
import { DecisionList } from '@/features/shared/DecisionList';
import { Updated, daysSinceUpdate, isStale } from '@/features/portfolio/DashboardPage';
import l from '@/features/shared/layout.module.css';
import s from './MyWorkPage.module.css';

type Scope = 'mine' | 'projects';

function greeting(t: (k: string) => string) {
  const h = new Date().getHours();
  return t(h < 12 ? 'mywork.morning' : h < 17 ? 'mywork.afternoon' : 'mywork.evening');
}

export function MyWorkPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { data: deadlines, isLoading } = useDeadlines();
  const { data: projects } = useProjects();
  const { data: updates } = useUpdates();
  const secretary = user!.role === 'assistant';
  const [scope, setScope] = useState<Scope>(secretary ? 'projects' : 'mine');

  const myProjects = useMemo(
    () =>
      (projects ?? []).filter((p) =>
        secretary
          ? p.can.manage && !['closed', 'cancelled'].includes(p.status) // my directors' projects
          : !!p.myRole, // projects I'm on (lead / deputy / member)
      ),
    [projects, secretary],
  );
  // the projects I keep up to date, the longest without an update first
  const toUpdate = useMemo(
    () =>
      myProjects
        .filter((p) => (secretary || p.myRole === 'lead' || p.myRole === 'deputy') && !['closed', 'cancelled'].includes(p.status))
        .sort((a, b) => (daysSinceUpdate(b) ?? 9999) - (daysSinceUpdate(a) ?? 9999)),
    [myProjects, secretary],
  );
  const staleN = toUpdate.filter(isStale).length;
  const myProjectIds = new Set(myProjects.map((p) => p.id));

  const open = useMemo(() => {
    const all = (deadlines ?? []).filter((i) => !i.limited && isItemOpen(i.status)); // only projects I can see in full
    const ids = new Set(myProjects.map((p) => p.id));
    return scope === 'mine' ? all.filter((i) => i.ownerId === user!.id) : all.filter((i) => ids.has(i.projectId));
  }, [deadlines, scope, user, myProjects]);

  // due-date requests on projects I lead or deputise: always shown, whatever the toggle
  const decisions = useMemo(() => {
    const mine = new Set(myProjects.filter((p) => p.myRole === 'lead' || p.myRole === 'deputy').map((p) => p.id));
    return (deadlines ?? []).filter((i) => i.asked && mine.has(i.projectId) && isItemOpen(i.status));
  }, [deadlines, myProjects]);

  const late = open.filter((i) => bucketOf(i) === 'overdue').length;
  const week = open.filter((i) => bucketOf(i) === 'week').length;
  const firstName = user!.name.replace(/^(Dr\.?|Prof\.?)\s+/i, '').split(' ')[0];

  // "2 things are late and 3 are due this week. Start with the late ones."
  // On "Whole team" it starts with "Across your projects:" so it is clear the
  // numbers are everyone's, not just yours.
  const sentence = late ? (
    <>
      <span className={s.lateText}>{t('mywork.ledeLate', { count: late })}</span>
      {week ? ` ${t('mywork.ledeAndWeek', { count: week })}` : '.'} {t('mywork.ledeStart')}
    </>
  ) : week ? (
    t('mywork.ledeWeek', { count: week })
  ) : (
    t('mywork.ledeClear')
  );
  const lede = secretary ? (
    <>
      {t('mywork.secretaryLede', { count: toUpdate.length })}{' '}
      {staleN ? <span className={s.lateText}>{t('mywork.needUpdate', { count: staleN })}</span> : t('mywork.allUpdated')}
    </>
  ) : scope === 'projects' ? (
      <>
        {t('mywork.teamPrefix')} {sentence}
      </>
    ) : (
      sentence
    );

  return (
    <>
      <PageHeader
        eyebrow={formatLongDay(today())}
        title={`${greeting(t)}, ${firstName}`}
        lede={lede}
        actions={
          myProjects.length > 0 && !secretary && (
            <Segmented<Scope>
              label={t('mywork.scope')}
              value={scope}
              onChange={setScope}
              options={[
                { value: 'mine', label: t('mywork.justMe') },
                { value: 'projects', label: t('mywork.wholeTeam') },
              ]}
            />
          )
        }
      />

      <div className={l.split}>
        <div className={l.stack}>
          {toUpdate.length > 0 && (
            <Card title={t('mywork.toUpdate')} meta={String(toUpdate.length)} flush>
              <p className={s.updHint}>{t('mywork.toUpdateHint')}</p>
              <ul className={s.upd}>
                {toUpdate.map((p) => {
                  const lateN = overdueCount(p);
                  return (
                    <li key={p.id}>
                      <Link to={`/projects/${p.id}`} className={s.updRow}>
                        <span className={s.updWhat}>
                          <b>{p.title}</b>
                          <small>
                            {p.code} · {person(p.leadId)?.name}
                            {lateN > 0 && <span className={s.lateText}> · {t('mywork.nLate', { count: lateN })}</span>}
                          </small>
                        </span>
                        <span className={s.updWhen}>
                          <small className="muted">{t('mywork.updated')}</small>
                          <Updated p={p} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <DecisionList items={decisions} title={t('dueRequest.myWorkTitle')} showProject />
          {isLoading ? (
            <Card flush>
              <SkeletonRows rows={5} />
            </Card>
          ) : open.length ? (
            <WorkList items={open} />
          ) : (
            <Card>
              <EmptyState icon={<CheckCircle size={40} weight="duotone" />} title={t('mywork.nothingOpen')}>
                {t('mywork.nothingOpenHint')}
              </EmptyState>
            </Card>
          )}
        </div>

        <div className={`${l.stack} ${s.side}`}>
          {myProjects.length > 0 && (
            <Card
              title={t('mywork.myProjects')}
              actions={
                <Link to="/projects" className={s.cardLink}>
                  {t('mywork.allProjects')}
                </Link>
              }
              flush
            >
              <ul className={s.mini}>
                {myProjects.slice(0, 5).map((p) => {
                  const pct = projectProgress(p);
                  const lateN = overdueCount(p);
                  const next = p.deliverables
                    .filter((d) => isItemOpen(d.status))
                    .map((d) => d.due)
                    .concat(p.reports.filter((r) => isItemOpen(r.status)).map((r) => r.due))
                    .sort()[0];
                  return (
                    <li key={p.id}>
                      <Link to={`/projects/${p.id}`} className={s.miniRow}>
                        <span className={s.miniTop}>
                          <b>{p.title}</b>
                          <HealthBadge health={projectHealth(p)} />
                        </span>
                        <span className={s.miniBar}>
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <small>
                          {t('mywork.pctDone', { pct })}
                          {lateN > 0 ? ` · ${t('mywork.nLate', { count: lateN })}` : next ? ` · ${t('mywork.next', { date: formatShort(next) })}` : ''}
                        </small>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {myProjects.length > 5 && (
                <Link to="/projects" className={s.more}>
                  {t('mywork.seeAll', { count: myProjects.length })}
                </Link>
              )}
            </Card>
          )}

          <Card title={t('mywork.recent')} flush>
            <ol className={s.feed}>
              {(updates ?? [])
                .filter((u) => myProjectIds.has(u.projectId))
                .slice(0, 4)
                .map((u) => {
                  const p = myProjects.find((x) => x.id === u.projectId);
                  return (
                    <li key={u.id}>
                      <Avatar person={person(u.authorId)} size={30} />
                      <div>
                        <p>
                          <b>{person(u.authorId)?.name}</b> {t('mywork.on')}{' '}
                          <Link to={`/projects/${u.projectId}/updates`}>{p?.code}</Link>: {u.summary}
                        </p>
                        <small>{formatShort(u.date)}</small>
                      </div>
                    </li>
                  );
                })}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

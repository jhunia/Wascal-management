/* ==========================================================================
   LIMITED VIEW: what someone who is NOT on a project sees.
   General knowledge only: code, title, summary, programme, status, lead,
   funders, dates, countries, and the project's key dates (titles + dates).
   No progress, health, budget, team, updates, evidence or history; the
   server doesn't send those (server/src/serialize.ts).
   - LimitedProjectView : the project page (/projects/:id) for non-members
   - ProjectInfoSheet   : the same information in a slide-in panel, opened
                          from the calendar / deadline lists
   ========================================================================== */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Info } from '@phosphor-icons/react';
import type { Project } from '@/types/domain';
import { useLookup, useProject } from '@/api/hooks';
import { formatDate, formatShort } from '@/lib/dates';
import { countries } from '@/lib/countries';
import { usePrefs } from '@/settings/PrefsContext';
import { Avatar, Card, Notice, PageHeader, Sheet, SkeletonRows, Tag } from '@/ui';
import s from './LimitedProjectView.module.css';

function GeneralFacts({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { person, funder, programme } = useLookup();
  const { prefs } = usePrefs();
  return (
    <dl className={s.facts}>
      <dt>{t('project.lead')}</dt>
      <dd className={s.person}>
        <Avatar person={person(p.leadId)} size={22} /> {person(p.leadId)?.name}
      </dd>
      <dt>{t('project.programme')}</dt>
      <dd>{programme(p.programmeId)?.name}</dd>
      <dt>{t('project.funders')}</dt>
      <dd className={s.tags}>{p.funderIds.map((f) => <Tag key={f}>{funder(f)?.short}</Tag>)}</dd>
      <dt>{t('project.dates')}</dt>
      <dd>{formatDate(p.start)} → {formatDate(p.end)}</dd>
      <dt>{t('limited.status')}</dt>
      <dd>{t(`projectStatus.${p.status}`)}</dd>
      <dt>{t('project.countries')}</dt>
      <dd>{p.countries.map((c) => countries[c]?.[prefs.language] ?? c).join(', ')}</dd>
    </dl>
  );
}

function KeyDates({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const dates = [...(p.calendar ?? [])].sort((a, b) => a.due.localeCompare(b.due));
  if (!dates.length) return <p className="muted">{t('limited.noDates')}</p>;
  return (
    <ul className={s.dates}>
      {dates.map((d) => (
        <li key={d.id}>
          <span className="mono">{formatShort(d.due)}</span>
          <span>
            <b className={s.code}>{d.code}</b> {d.title}
          </span>
          <small className="muted">{t(`kind.${d.kind}`)}</small>
        </li>
      ))}
    </ul>
  );
}

export function LimitedProjectView({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  return (
    <>
      <PageHeader
        above={
          <Link to="/projects" className={s.back}>
            <ArrowLeft size={14} /> {t('nav.projects')}
          </Link>
        }
        eyebrow={`${p.code} · ${t('limited.tag')}`}
        title={p.title}
        lede={p.summary}
      />
      <div className={s.notice}>
        <Notice tone="info" title={t('limited.title')}>
          {t('limited.body', { name: person(p.leadId)?.name })}
        </Notice>
      </div>
      <div className={s.grid}>
        <Card title={t('limited.about')}>
          <GeneralFacts project={p} />
        </Card>
        <Card title={t('limited.keyDates')} meta={String(p.calendar?.length ?? 0)}>
          <KeyDates project={p} />
        </Card>
      </div>
    </>
  );
}

/** Slide-in "about this project" panel for projects you're not on. */
export function ProjectInfoSheet({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: p, isLoading } = useProject(projectId);
  return (
    <Sheet open onClose={onClose} title={p ? `${p.code} · ${p.title}` : t('common.loading')}>
      {isLoading || !p ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          {p.summary && <p className={s.summary}>{p.summary}</p>}
          <GeneralFacts project={p} />
          <Notice tone="info">
            <Info size={14} weight="bold" /> {t('limited.sheetNote')}
          </Notice>
          <h3 className={s.h3}>{t('limited.keyDates')}</h3>
          <KeyDates project={p} />
        </>
      )}
    </Sheet>
  );
}

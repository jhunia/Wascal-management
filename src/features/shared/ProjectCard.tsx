/* ==========================================================================
   PROJECT CARD: compact summary of one project (Projects grid, My Work).
   Full access: health, code, title, programme, progress vs. time elapsed, next deadline.
   Limited access (not on the team): code, title, programme, lead and dates only.
   ========================================================================== */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Project } from '@/types/domain';
import { deadlinesOf, isItemOpen, overdueCount, projectHealth, projectProgress, timeElapsedPct } from '@/lib/health';
import { daysUntil } from '@/lib/dates';
import { useLookup } from '@/api/hooks';
import { LockKey } from '@phosphor-icons/react';
import { formatDate } from '@/lib/dates';
import { Avatar, AvatarStack, DueChip, HealthBadge, ProgressBar, Tag } from '@/ui';
import s from './ProjectCard.module.css';

export function nextDeadline(p: Project) {
  return deadlinesOf(p)
    .filter((i) => isItemOpen(i.status))
    .sort((a, b) => a.due.localeCompare(b.due))[0];
}

export function ProjectCard({ project: p, compact }: { project: Project; compact?: boolean }) {
  const { t } = useTranslation();
  const { programme, funder, person } = useLookup();
  if (p.access === 'limited') {
    return (
      <Link to={`/projects/${p.id}`} className={`${s.card} ${s.limited}`}>
        <div className={s.top}>
          <span className={`mono ${s.code}`}>{p.code}</span>
          <span className={s.limitedTag}>{t('limited.tag')}</span>
        </div>
        <h3 className={s.title}>{p.title}</h3>
        <div className={s.tags}>
          <span className={s.prog}>{programme(p.programmeId)?.short}</span>
          <span className="muted">· {t(`projectStatus.${p.status}`)}</span>
        </div>
        <div className={s.foot}>
          <span className={s.next}>
            <Avatar person={person(p.leadId)} size={22} />
            <span>{person(p.leadId)?.name}</span>
          </span>
          <span className="muted mono">
            {formatDate(p.start)} → {formatDate(p.end)}
          </span>
        </div>
      </Link>
    );
  }
  const health = projectHealth(p);
  const next = nextDeadline(p);
  const late = overdueCount(p);
  const progress = projectProgress(p);
  const elapsed = timeElapsedPct(p);

  return (
    <Link to={`/projects/${p.id}`} className={s.card} data-health={health}>
      <div className={s.top}>
        <span className={`mono ${s.code}`}>
          {p.code} {p.confidential && <LockKey size={13} weight="fill" aria-label={t('confidential.label')} />}
        </span>
        <HealthBadge health={health} />
      </div>
      <h3 className={s.title}>{p.title}</h3>
      {!compact && (
        <div className={s.tags}>
          <span className={s.prog}>{programme(p.programmeId)?.short}</span>
          {p.funderIds.map((f) => (
            <Tag key={f}>{funder(f)?.short}</Tag>
          ))}
        </div>
      )}
      <ProgressBar
        value={progress}
        marker={p.status === 'planned' ? undefined : elapsed}
        tone={health === 'off_track' ? 'risk' : health === 'at_risk' ? 'warn' : 'brand'}
      />
      <div className={s.foot}>
        {next ? (
          <span className={s.next}>
            <DueChip due={next.due} showDate={false} />
            <span>{next.code} {next.title}</span>
          </span>
        ) : (
          <span className="muted">{t('projects.noDeadlines')}</span>
        )}
        {!compact && <AvatarStack people={p.teamIds.map(person)} max={3} />}
      </div>
      {late > 0 && daysUntil(p.start) <= 0 && <span className={s.late}>{t('projects.overdueN', { count: late })}</span>}
    </Link>
  );
}

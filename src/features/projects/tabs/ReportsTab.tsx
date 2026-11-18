/* PROJECT → FUNDER REPORTS: what the funder expects and when (technical, financial, final).
   Click a report to open it (mark as submitted, change due date, attach the file…).
   Managers can add reports. */
import { useTranslation } from 'react-i18next';
import { FileText, Plus } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { canManageProject } from '@/lib/permissions';
import { useItemPanel } from '@/layout/ItemPanel';
import type { Project } from '@/types/domain';
import { isItemOpen } from '@/lib/health';
import { relativeDue } from '@/lib/dates';
import { useLookup } from '@/api/hooks';
import { Avatar, Button, ButtonLink, Card, DueChip, EmptyState, StatusPill } from '@/ui';
import s from './tabs.module.css';

export function ReportsTab({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { person, funder } = useLookup();
  const { user } = useAuth();
  const { openItem, newItem } = useItemPanel();
  const manage = canManageProject(user!, p);
  const reports = [...p.reports].sort((a, b) => a.due.localeCompare(b.due));

  return (
    <Card
      title={t('project.funderReports')}
      meta={p.funderIds.map((f) => funder(f)?.short).join(' · ')}
      actions={
        <div className={s.headActions}>
          <ButtonLink size="sm" to={`/reports?project=${p.id}`}>
            {t('project.statusReport')}
          </ButtonLink>
          {manage && (
            <Button size="sm" icon={<Plus size={14} weight="bold" />} onClick={() => newItem({ projectId: p.id, itemType: 'report' })}>
              {t('newProject.addReport')}
            </Button>
          )}
        </div>
      }
      flush
    >
      {!reports.length ? (
        <EmptyState icon={<FileText size={36} />} title={t('project.noReports')} />
      ) : (
        <ul className={s.reports}>
          {reports.map((r) => (
            <li key={r.id}>
              <DueChip due={r.due} done={!isItemOpen(r.status)} />
              <div className={s.rMain}>
                <button className={s.rowLink} onClick={() => openItem({ projectId: p.id, itemId: r.id })}>{r.title}</button>
                <small>
                  {t(`reportKind.${r.kind}`)} · {relativeDue(r.due)}
                </small>
              </div>
              <StatusPill status={r.status} />
              <Avatar person={person(r.ownerId)} size={26} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* PROJECT → HISTORY: every change to the project, newest first (audit trail). */
import { useTranslation } from 'react-i18next';
import type { Project } from '@/types/domain';
import { useActivity } from '@/api/hooks';
import { Card, SkeletonRows } from '@/ui';
import { HistoryList } from '../sheets/HistoryList';

export function HistoryTab({ project }: { project: Project }) {
  const { t } = useTranslation();
  const { data, isLoading } = useActivity(project.id);
  return (
    <Card title={t('project.tab.history')} meta={data ? String(data.length) : undefined}>
      {isLoading ? <SkeletonRows rows={5} /> : <HistoryList entries={data ?? []} />}
      <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>{t('history.note')}</p>
    </Card>
  );
}

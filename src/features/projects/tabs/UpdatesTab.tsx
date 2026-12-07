/* ==========================================================================
   PROJECT → UPDATES: the project's diary, newest first.
     • Team posts   what people wrote with "Post update"
     • Changes      important changes to the project, taken from History:
                    spending updated, status changed, lead / team changes,
                    details edited, due dates moved, items added / removed,
                    work finished or sent to the funder.
   "Everything" shows both; "Team posts" hides the changes.
   Which changes count is CHANGE_ACTIONS below. The full list of every
   change stays in the History view.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format, parseISO } from 'date-fns';
import { ArrowsClockwise, NotePencil } from '@phosphor-icons/react';
import type { ActivityEntry, ProgressUpdate, Project } from '@/types/domain';
import { formatDate } from '@/lib/dates';
import { useActivity, useLookup, useUpdates } from '@/api/hooks';
import { useComposer } from '@/layout/Composer';
import { Avatar, Button, Card, EmptyState, Segmented, SkeletonRows } from '@/ui';
import { usePrettyDetail } from '../sheets/HistoryList';
import s from './tabs.module.css';

/** Changes worth telling everyone about (the rest stay in History only). */
const CHANGE_ACTIONS = new Set<ActivityEntry['action']>([
  'spending_updated',
  'item_reopened',
  'status_changed',
  'lead_changed',
  'member_added',
  'member_removed',
  'project_edited',
  'confidential_changed',
  'item_extended',
  'item_added',
  'item_removed',
  'wp_added',
  'wp_removed',
  'item_status',
]);
/** For item status changes, only finishing is news (done / sent to the funder). */
const isNews = (e: ActivityEntry) => CHANGE_ACTIONS.has(e.action) && (e.action !== 'item_status' || /→ (done|submitted)\b/.test(e.detail ?? ''));

type Entry = { kind: 'post'; day: string; sort: string; u: ProgressUpdate } | { kind: 'change'; day: string; sort: string; e: ActivityEntry };
type Show = 'all' | 'posts';

export function UpdatesTab({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { person } = useLookup();
  const { data: updates, isLoading } = useUpdates(p.id);
  const { data: activity } = useActivity(p.id);
  const { openComposer } = useComposer();
  const pretty = usePrettyDetail();
  const [show, setShow] = useState<Show>('all');

  const entries: Entry[] = [
    ...(updates ?? []).map((u) => ({ kind: 'post' as const, day: u.date, sort: `${u.date}T12:00:00`, u })),
    ...(show === 'all' ? (activity ?? []).filter(isNews) : []).map((e) => ({ kind: 'change' as const, day: e.at.slice(0, 10), sort: e.at, e })),
  ].sort((a, b) => b.sort.localeCompare(a.sort));

  return (
    <Card
      title={t('project.tab.updates')}
      meta={String(entries.length || '')}
      actions={
        <div className={s.headActions}>
          <Segmented<Show>
            label={t('updates.show')}
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: t('updates.everything') },
              { value: 'posts', label: t('updates.postsOnly') },
            ]}
          />
          {p.can.postUpdate && (
            <Button size="sm" variant="primary" icon={<NotePencil size={15} weight="bold" />} onClick={() => openComposer({ projectId: p.id })}>
              {t('updates.post')}
            </Button>
          )}
        </div>
      }
    >
      {isLoading ? (
        <SkeletonRows rows={4} />
      ) : !entries.length ? (
        <EmptyState title={t('updates.none')}>{t('updates.noneHint')}</EmptyState>
      ) : (
        <ol className={s.diary}>
          {entries.map((x) => {
            if (x.kind === 'change') {
              const e = x.e;
              return (
                <li key={e.id} className={s.changeRow}>
                  <span className={`mono ${s.diaryDate}`}>{formatDate(x.day)}</span>
                  <div className={s.change}>
                    <ArrowsClockwise size={16} className={s.changeIcon} aria-hidden />
                    <p>
                      <b>{e.actorId === 'system' ? t('history.system') : person(e.actorId)?.name}</b> {t(`activity.${e.action}`)}
                      {e.detail && <span className={s.changeDetail}> · {pretty(e)}</span>}
                      <time className={s.changeTime} dateTime={e.at}>
                        {format(parseISO(e.at), 'HH:mm')}
                      </time>
                    </p>
                  </div>
                </li>
              );
            }
            const u = x.u;
            const d = u.deliverableId ? p.deliverables.find((y) => y.id === u.deliverableId) : undefined;
            return (
              <li key={u.id}>
                <span className={`mono ${s.diaryDate}`}>{formatDate(u.date)}</span>
                <div className={s.diaryCard}>
                  <div className={s.feedHead}>
                    <Avatar person={person(u.authorId)} size={24} />
                    <b>{person(u.authorId)?.name}</b>
                    {d && (
                      <span className={s.diaryTag}>
                        <span className="mono">{d.code}</span> → {u.newProgress}%
                      </span>
                    )}
                  </div>
                  <p>{u.summary}</p>
                  {u.blockers && (
                    <p className={s.blocker}>
                      <b>{t('updates.blockers')}:</b> {u.blockers}
                    </p>
                  )}
                  {u.nextSteps && (
                    <p className={s.next}>
                      <b>{t('updates.nextSteps')}:</b> {u.nextSteps}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

/* PROJECT → DELIVERABLES: the plan.
   Top: work packages (managers can add / edit / delete them).
   Below: every deliverable, milestone and funder report, filterable by work
   package. Click any row to open it (status, due date, evidence…).
   Managers can add deliverables and funder reports. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PencilSimple, Plus } from '@phosphor-icons/react';
import type { Project, WorkPackage } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useLookup } from '@/api/hooks';
import { deadlinesOf } from '@/lib/health';
import { formatShort } from '@/lib/dates';
import { canManageProject } from '@/lib/permissions';
import { useItemPanel } from '@/layout/ItemPanel';
import { Avatar, Button, Card, FilterSelect } from '@/ui';
import { DeadlineLedger } from '@/features/shared/DeadlineLedger';
import { useMine } from '../planner/useMine';
import pl from '../planner/planner.module.css';
import { WorkPackageSheet } from '../sheets/WorkPackageSheet';
import s from './tabs.module.css';

export function DeliverablesTab({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { newItem } = useItemPanel();
  const manage = canManageProject(user!, p);
  const [wp, setWp] = useState('all');
  const [mine, setMine] = useMine(p); // "Assigned to me": on by default if you own work here
  const [wpSheet, setWpSheet] = useState<null | { wp?: WorkPackage }>(null);

  const items = deadlinesOf(p, true).filter((i) => {
    if (mine && i.ownerId !== user!.id) return false;
    if (wp === 'all') return true;
    if (wp === 'reports') return i.kind === 'report';
    return p.deliverables.find((d) => d.id === i.id)?.workPackageId === wp;
  });

  return (
    <div className={s.stackGap}>
      <Card
        title={t('project.workPackages')}
        meta={String(p.workPackages.length)}
        actions={
          manage && (
            <Button size="sm" icon={<Plus size={14} weight="bold" />} onClick={() => setWpSheet({})}>
              {t('newProject.addWp')}
            </Button>
          )
        }
        flush
      >
        <ul className={`${s.wps} ${s.wpsEdit}`}>
          {p.workPackages.map((w) => {
            const n = p.deliverables.filter((d) => d.workPackageId === w.id && d.status !== 'cancelled').length;
            return (
              <li key={w.id}>
                <span className={s.wpCode}>{w.code}</span>
                <div className={s.wpMain}>
                  <b>{w.title}</b>
                  <small>
                    {formatShort(w.start)} → {formatShort(w.end)} · {t('project.nDeliverables', { count: n })}
                  </small>
                </div>
                <Avatar person={person(w.leadId)} size={26} />
                {manage ? (
                  <Button size="sm" variant="ghost" icon={<PencilSimple size={16} />} aria-label={t('wp.editTitle', { code: w.code })} onClick={() => setWpSheet({ wp: w })} />
                ) : (
                  <span />
                )}
              </li>
            );
          })}
          {!p.workPackages.length && <li className="muted">{t('newProject.noWps')}</li>}
        </ul>
      </Card>

      <Card
        title={t('project.tab.deliverables')}
        meta={String(items.length)}
        actions={
          <div className={s.headActions}>
            <label className={pl.toolCheck}>
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> {t('plan.onlyMine')}
            </label>
            <FilterSelect label={t('project.workPackages')} value={wp} onChange={setWp}>
              <option value="all">{t('project.allWps')}</option>
              {p.workPackages.map((w) => (
                <option key={w.id} value={w.id}>{w.code} · {w.title}</option>
              ))}
              <option value="reports">{t('project.funderReports')}</option>
            </FilterSelect>
            {manage && (
              <>
                <Button size="sm" icon={<Plus size={14} weight="bold" />} disabled={!p.workPackages.length} onClick={() => newItem({ projectId: p.id, itemType: 'deliverable', workPackageId: wp !== 'all' && wp !== 'reports' ? wp : undefined })}>
                  {t('newProject.addItem')}
                </Button>
                <Button size="sm" icon={<Plus size={14} weight="bold" />} onClick={() => newItem({ projectId: p.id, itemType: 'report' })}>
                  {t('newProject.addReport')}
                </Button>
              </>
            )}
          </div>
        }
        flush
      >
        <DeadlineLedger items={items} showProject={false} groups={['overdue', 'week', 'month', 'later', 'done', 'cancelled']} />
      </Card>

      {wpSheet && <WorkPackageSheet project={p} wp={wpSheet.wp} onClose={() => setWpSheet(null)} />}
    </div>
  );
}

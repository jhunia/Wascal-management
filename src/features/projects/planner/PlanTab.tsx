/* ==========================================================================
   PLAN TAB: the toolbar Planner shows above every view, then the view.
     Filter  : "Assigned to me" · "Show cancelled"
     Group by: Bucket · Progress · Assigned to · Due date   (Board only)
   Group-by and filters live in the URL (?group=progress&mine=1) so a view
   can be bookmarked or shared exactly as you see it.
   ========================================================================== */
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Project } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { tasksOf } from './planModel';
import { PlanBoard, type GroupBy } from './PlanBoard';
import { PlanGrid } from './PlanGrid';
import { PlanSchedule } from './PlanSchedule';
import { PlanCharts } from './PlanCharts';
import s from './planner.module.css';

export type PlanView = 'board' | 'grid' | 'schedule' | 'charts';
const GROUPS: GroupBy[] = ['bucket', 'progress', 'assignee', 'due'];

export function PlanTab({ project: p, view }: { project: Project; view: PlanView }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const groupBy = (GROUPS as string[]).includes(params.get('group') ?? '') ? (params.get('group') as GroupBy) : 'bucket';
  const mine = params.get('mine') === '1';
  const cancelled = params.get('cancelled') === '1';

  const set = (key: string, value: string | null) =>
    setParams(
      (cur) => {
        const next = new URLSearchParams(cur);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );

  let tasks = tasksOf(p, cancelled);
  if (mine) tasks = tasks.filter((x) => x.ownerId === user!.id);

  return (
    <div className={s.planTab}>
      <div className={s.toolbar}>
        <span className={s.toolLabel}>{t('plan.filter')}</span>
        <label className={s.toolCheck}>
          <input type="checkbox" checked={mine} onChange={(e) => set('mine', e.target.checked ? '1' : null)} /> {t('plan.onlyMine')}
        </label>
        <label className={s.toolCheck}>
          <input type="checkbox" checked={cancelled} onChange={(e) => set('cancelled', e.target.checked ? '1' : null)} /> {t('plan.showCancelled')}
        </label>
        {view === 'board' && (
          <label className={s.toolGroup}>
            <span className={s.toolLabel}>{t('plan.groupBy')}</span>
            <select value={groupBy} onChange={(e) => set('group', e.target.value === 'bucket' ? null : e.target.value)}>
              {GROUPS.map((g) => (
                <option key={g} value={g}>{t(`plan.group.${g}`)}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {view === 'board' && <PlanBoard project={p} tasks={tasks} groupBy={groupBy} />}
      {view === 'grid' && <PlanGrid project={p} tasks={tasks} />}
      {view === 'schedule' && <PlanSchedule project={p} tasks={tasks} />}
      {view === 'charts' && <PlanCharts project={p} tasks={tasks} />}
    </div>
  );
}

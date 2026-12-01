/* ==========================================================================
   DEADLINE PRESSURE: works out how loudly the app must shout about deadlines.
   Missed deadlines cost WASCAL money (funders can withhold or cut payments),
   so the app escalates in steps:

     level 'critical'  something YOU are responsible for is LATE,
                       or due TODAY                       → red banner, daily pop-up,
                                                            pulsing bell, tab title,
                                                            desktop alert
     level 'warning'   due in the next 3 days, or a funder
                       report due in the next 14 days      → orange banner, daily pop-up
     level 'calm'      nothing pressing                    → nothing extra

   "Responsible" = you own the item, OR you lead / deputise the project.
   Leadership (executives, programme heads) also get WASCAL-wide numbers:
   every late item on any project they can see.

   Tune the numbers in THRESHOLDS below.
   ========================================================================== */
import { useMemo } from 'react';
import type { DeadlineItem } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useDeadlines, useProjects } from '@/api/hooks';
import { isItemOpen } from '@/lib/health';
import { daysUntil } from '@/lib/day';

export const THRESHOLDS = {
  /** items due within this many days count as "due soon" (orange) */
  soonDays: 3,
  /** funder reports get a longer warning: they take time to write and approve */
  reportSoonDays: 14,
};

export type PressureLevel = 'critical' | 'warning' | 'calm';

export interface PressureItem extends DeadlineItem {
  /** negative = days late, 0 = today, positive = days left */
  days: number;
}

export interface DeadlinePressure {
  level: PressureLevel;
  /** late items you're responsible for (most late first) */
  late: PressureItem[];
  /** due today */
  today: PressureItem[];
  /** due in 1..soonDays days, plus funder reports within reportSoonDays */
  soon: PressureItem[];
  /** everything above, in the order to show it */
  all: PressureItem[];
  /** leadership only: late items on every project you can see */
  orgLate: PressureItem[];
  orgLateProjects: number;
  isLeadership: boolean;
}

export function useDeadlinePressure(): DeadlinePressure {
  const { user } = useAuth();
  const { data: deadlines } = useDeadlines();
  const { data: projects } = useProjects();

  return useMemo(() => {
    const leading = new Set((projects ?? []).filter((p) => p.myRole === 'lead' || p.myRole === 'deputy').map((p) => p.id));
    const isLeadership = user?.role === 'executive' || user?.role === 'programme_head';
    const open = (deadlines ?? [])
      .filter((d) => !d.limited && isItemOpen(d.status))
      .map((d) => ({ ...d, days: daysUntil(d.due) }));
    const mine = open.filter((d) => d.ownerId === user?.id || leading.has(d.projectId));

    const late = mine.filter((d) => d.days < 0).sort((a, b) => a.days - b.days);
    const today = mine.filter((d) => d.days === 0);
    const soon = mine
      .filter((d) => (d.days > 0 && d.days <= THRESHOLDS.soonDays) || (d.kind === 'report' && d.days > 0 && d.days <= THRESHOLDS.reportSoonDays))
      .sort((a, b) => a.days - b.days);

    const orgLate = isLeadership ? open.filter((d) => d.days < 0).sort((a, b) => a.days - b.days) : [];
    const level: PressureLevel = late.length || today.length ? 'critical' : soon.length ? 'warning' : 'calm';

    return {
      level,
      late,
      today,
      soon,
      all: [...late, ...today, ...soon],
      orgLate,
      orgLateProjects: new Set(orgLate.map((d) => d.projectId)).size,
      isLeadership,
    };
  }, [deadlines, projects, user]);
}

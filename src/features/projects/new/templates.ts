/* ==========================================================================
   PROJECT TEMPLATES for the "New project" wizard.
   A template pre-fills work packages, deliverables and funder reports so a
   new project isn't typed from scratch. Everything stays editable in the
   wizard. Dates are worked out from the project's start and end dates.

   To add a template: copy one object in TEMPLATES, give it a new id, and add
   its name/description to src/i18n/en.json + fr.json under "newProject.tpl".
   ========================================================================== */
import { addDays, addMonths, differenceInCalendarDays, parseISO } from 'date-fns';
import type { DeliverableType, ReportObligation } from '@/types/domain';
import { toISO } from '@/lib/dates';

/** Where in the project a date falls: months after start, or days before end. */
type When = { afterStartMonths: number } | { beforeEndDays: number } | { atFraction: number };

interface TplWP {
  key: string;
  code: string;
  title: string;
  from: When;
  to: When;
}
interface TplItem {
  wp: string;
  code: string;
  title: string;
  type: DeliverableType;
  due: When;
  milestone?: boolean;
}

export interface Template {
  id: 'blank' | 'research' | 'graduate' | 'event';
  programmeId?: string;
  workPackages: TplWP[];
  deliverables: TplItem[];
  /** 'annual' = a technical + financial report 3 months after each project year, plus final reports */
  reports: 'none' | 'annual' | 'closure';
}

export const TEMPLATES: Template[] = [
  { id: 'blank', workPackages: [], deliverables: [], reports: 'none' },
  {
    id: 'research',
    reports: 'annual',
    workPackages: [
      { key: 'wp1', code: 'WP1', title: 'Coordination & inception', from: { afterStartMonths: 0 }, to: { afterStartMonths: 4 } },
      { key: 'wp2', code: 'WP2', title: 'Research & data collection', from: { afterStartMonths: 3 }, to: { beforeEndDays: 120 } },
      { key: 'wp3', code: 'WP3', title: 'Dissemination & policy uptake', from: { atFraction: 0.6 }, to: { beforeEndDays: 0 } },
    ],
    deliverables: [
      { wp: 'wp1', code: 'D1.1', title: 'Kick-off workshop', type: 'workshop', due: { afterStartMonths: 1 } },
      { wp: 'wp1', code: 'D1.2', title: 'Inception report', type: 'report', due: { afterStartMonths: 3 }, milestone: true },
      { wp: 'wp2', code: 'D2.1', title: 'Data collection complete', type: 'dataset', due: { atFraction: 0.5 }, milestone: true },
      { wp: 'wp2', code: 'D2.2', title: 'Scientific publication', type: 'publication', due: { beforeEndDays: 150 } },
      { wp: 'wp3', code: 'D3.1', title: 'Policy brief', type: 'policy_brief', due: { beforeEndDays: 60 } },
      { wp: 'wp3', code: 'D3.2', title: 'Final stakeholder workshop', type: 'workshop', due: { beforeEndDays: 30 }, milestone: true },
    ],
  },
  {
    id: 'graduate',
    programmeId: 'pr-gsp',
    reports: 'annual',
    workPackages: [
      { key: 'wp1', code: 'WP1', title: 'Call & admissions', from: { afterStartMonths: 0 }, to: { afterStartMonths: 4 } },
      { key: 'wp2', code: 'WP2', title: 'Coursework', from: { afterStartMonths: 4 }, to: { afterStartMonths: 13 } },
      { key: 'wp3', code: 'WP3', title: 'Research stay & thesis', from: { afterStartMonths: 13 }, to: { beforeEndDays: 0 } },
    ],
    deliverables: [
      { wp: 'wp1', code: 'M1', title: 'Call for applications published', type: 'other', due: { afterStartMonths: 0 }, milestone: true },
      { wp: 'wp1', code: 'M2', title: 'Students selected & enrolled', type: 'training', due: { afterStartMonths: 4 }, milestone: true },
      { wp: 'wp2', code: 'M3', title: 'Semester 1 results ratified', type: 'report', due: { afterStartMonths: 9 }, milestone: true },
      { wp: 'wp2', code: 'M4', title: 'Thesis topics & supervisors approved', type: 'other', due: { afterStartMonths: 12 }, milestone: true },
      { wp: 'wp3', code: 'M5', title: 'Research stay in Germany', type: 'training', due: { atFraction: 0.75 } },
      { wp: 'wp3', code: 'M6', title: 'Theses submitted', type: 'publication', due: { beforeEndDays: 60 }, milestone: true },
      { wp: 'wp3', code: 'M7', title: 'Graduation', type: 'training', due: { beforeEndDays: 0 }, milestone: true },
    ],
  },
  {
    id: 'event',
    programmeId: 'pr-events',
    reports: 'closure',
    workPackages: [{ key: 'wp1', code: 'WP1', title: 'Organisation', from: { afterStartMonths: 0 }, to: { beforeEndDays: 0 } }],
    deliverables: [
      { wp: 'wp1', code: 'E1', title: 'Call / invitations published', type: 'other', due: { atFraction: 0.1 }, milestone: true },
      { wp: 'wp1', code: 'E2', title: 'Registrations close', type: 'other', due: { atFraction: 0.5 }, milestone: true },
      { wp: 'wp1', code: 'E3', title: 'Event day', type: 'workshop', due: { beforeEndDays: 20 }, milestone: true },
      { wp: 'wp1', code: 'E4', title: 'Event report, photos & press release', type: 'report', due: { beforeEndDays: 0 } },
    ],
  },
];

function resolve(when: When, start: string, end: string): string {
  const s = parseISO(start);
  const e = parseISO(end);
  let d: Date;
  if ('afterStartMonths' in when) d = addMonths(s, when.afterStartMonths);
  else if ('beforeEndDays' in when) d = addDays(e, -when.beforeEndDays);
  else d = addDays(s, Math.round(differenceInCalendarDays(e, s) * when.atFraction));
  // keep inside the project
  if (d < s) d = s;
  if (d > e) d = e;
  return toISO(d);
}

export interface DraftWP {
  tempId: string;
  code: string;
  title: string;
  leadId: string;
  start: string;
  end: string;
}
export interface DraftDeliverable {
  tempId: string;
  wpTempId: string;
  code: string;
  title: string;
  type: DeliverableType;
  ownerId: string;
  due: string;
  isMilestone: boolean;
}
export interface DraftReport {
  tempId: string;
  title: string;
  kind: ReportObligation['kind'];
  ownerId: string;
  due: string;
}

let n = 0;
export const tempId = () => `t${++n}`;

/** Builds the draft plan from a template for the given dates. Everyone defaults to the lead. */
export function planFromTemplate(tpl: Template, start: string, end: string, leadId: string, financeId?: string) {
  const wpIds = new Map<string, string>();
  const workPackages: DraftWP[] = tpl.workPackages.map((w) => {
    const id = tempId();
    wpIds.set(w.key, id);
    return { tempId: id, code: w.code, title: w.title, leadId, start: resolve(w.from, start, end), end: resolve(w.to, start, end) };
  });
  const deliverables: DraftDeliverable[] = tpl.deliverables.map((d) => ({
    tempId: tempId(),
    wpTempId: wpIds.get(d.wp) ?? '',
    code: d.code,
    title: d.title,
    type: d.type,
    ownerId: leadId,
    due: resolve(d.due, start, end),
    isMilestone: !!d.milestone,
  }));

  const reports: DraftReport[] = [];
  const s = parseISO(start);
  const e = parseISO(end);
  if (tpl.reports === 'annual') {
    for (let year = 1; addMonths(s, year * 12) < e; year++) {
      const due = toISO(addMonths(s, year * 12 + 3));
      reports.push({ tempId: tempId(), title: `Annual technical report Y${year}`, kind: 'technical', ownerId: leadId, due });
      reports.push({ tempId: tempId(), title: `Financial statement Y${year}`, kind: 'financial', ownerId: financeId ?? leadId, due });
    }
    reports.push({ tempId: tempId(), title: 'Final technical report', kind: 'final', ownerId: leadId, due: toISO(addMonths(e, 3)) });
    reports.push({ tempId: tempId(), title: 'Final financial statement', kind: 'financial', ownerId: financeId ?? leadId, due: toISO(addMonths(e, 3)) });
  } else if (tpl.reports === 'closure') {
    reports.push({ tempId: tempId(), title: 'Closure & expense report', kind: 'financial', ownerId: financeId ?? leadId, due: toISO(addDays(e, 30)) });
  }
  return { workPackages, deliverables, reports };
}

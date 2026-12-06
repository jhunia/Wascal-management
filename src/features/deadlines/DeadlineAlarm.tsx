/* ==========================================================================
   DEADLINE ALARM: the attention-grabbing parts of the app. Missed deadlines cost WASCAL
   money, so they must be impossible to miss. Four signals (all fed by
   ./pressure.ts):

   1. <DeadlineBanner/>       on EVERY page, under the top bar.
        red    = something you're responsible for is late or due today
        orange = due in the next 3 days / funder report in the next 14
        "Remind me in 1 hour" shrinks it to a thin bar; it never disappears
        while something is late. Leadership also see a WASCAL-wide line.
   2. <DailyDeadlineCheck/>   a pop-up the first time you open the app each day
                              ("Before you start, Ibrahim…") listing what can't wait.
   3. useDeadlineSignals()    • browser tab title "(2) late · WASCAL Project Tracker",
                                and it blinks "⚠ 2 deadlines missed" while the tab
                                is in the background
                              • one desktop notification a day (if you allowed it)
   4. The bell in the top bar turns red and rings (AppShell reads `level`).

   Wording: src/i18n/en.json + fr.json → "alarm". Styles: DeadlineAlarm.module.css
   ========================================================================== */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alarm, ArrowRight, BellRinging, CaretDown, Clock, FileText, Siren, WarningOctagon } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { useLookup } from '@/api/hooks';
import { useItemPanel } from '@/layout/ItemPanel';
import { Avatar, Button } from '@/ui';
import { toISO, today } from '@/lib/day';
import { cx } from '@/lib/cx';
import type { DeadlinePressure, PressureItem } from './pressure';
import s from './DeadlineAlarm.module.css';

// ---- small browser-storage helpers (never crash if storage is blocked) ----
const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  },
};
const SNOOZE_MS = 60 * 60 * 1000; // "Remind me in 1 hour"
const todayISO = () => toISO(today());

/** "5 days late" / "Due today" / "2 days left", plus the colour to use. */
function useCountdown() {
  const { t } = useTranslation();
  return (x: PressureItem) => {
    if (x.days < 0) return { num: Math.abs(x.days), unit: t('alarm.unitLate', { count: Math.abs(x.days) }), tone: 'late' as const };
    if (x.days === 0) return { num: '!', unit: t('alarm.unitToday'), tone: 'today' as const };
    return { num: x.days, unit: t('alarm.unitLeft', { count: x.days }), tone: 'soon' as const };
  };
}

// ===========================================================================
// 1. Banner
// ===========================================================================
export function DeadlineBanner({ pressure: p }: { pressure: DeadlinePressure }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { openItem } = useItemPanel();
  const countdown = useCountdown();
  const key = `wascal-tracker:alarm-snooze:${user?.id}`;
  const [snoozedUntil, setSnoozedUntil] = useState(() => Number(store.get(key) ?? 0));
  const [, tick] = useState(0);

  // re-check the snooze every minute so the banner comes back on time
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const snoozed = Date.now() < snoozedUntil;
  const snooze = () => {
    const until = Date.now() + SNOOZE_MS;
    store.set(key, String(until));
    setSnoozedUntil(until);
  };
  const wake = () => {
    store.set(key, '0');
    setSnoozedUntil(0);
  };

  const orgLine =
    p.isLeadership && p.orgLate.length > 0 ? (
      <Link to="/portfolio" className={s.orgLine}>
        <Siren size={16} weight="fill" />
        {t('alarm.org', { count: p.orgLate.length, projects: p.orgLateProjects })}
        <ArrowRight size={14} weight="bold" />
      </Link>
    ) : null;

  if (p.level === 'calm') {
    return orgLine ? <div className={cx(s.banner, s.org)}>{orgLine}</div> : null;
  }

  const critical = p.level === 'critical';
  const title = p.late.length
    ? t('alarm.lateTitle', { count: p.late.length })
    : p.today.length
      ? t('alarm.todayTitle', { count: p.today.length })
      : t('alarm.soonTitle', { count: p.soon.length });
  // "· 1 due today, 2 due soon": only the parts that aren't zero
  const extra = p.late.length
    ? [p.today.length && t('alarm.plusToday', { count: p.today.length }), p.soon.length && t('alarm.plusSoon', { count: p.soon.length })]
        .filter(Boolean)
        .join(', ')
    : p.today.length && p.soon.length
      ? t('alarm.plusSoon', { count: p.soon.length })
      : '';

  // Snoozed: a thin bar that still tells you something is wrong.
  if (snoozed) {
    return (
      <div className={cx(s.thin, critical ? s.critical : s.warning)} role="status">
        {critical ? <WarningOctagon size={16} weight="fill" /> : <Clock size={16} weight="fill" />}
        <b>{title}</b>
        <button onClick={wake}>
          {t('alarm.show')} <CaretDown size={12} weight="bold" />
        </button>
      </div>
    );
  }

  const shown = p.all.slice(0, 3);
  return (
    <section className={cx(s.banner, critical ? s.critical : s.warning)} role="alert" aria-live="assertive">
      <div className={s.bannerHead}>
        <span className={s.siren} aria-hidden>
          {critical ? <WarningOctagon size={20} weight="fill" /> : <Alarm size={20} weight="fill" />}
        </span>
        <div className={s.bannerText}>
          <h2>
            {title}
            {extra && <small> · {extra}</small>}
          </h2>
          <p>{critical ? t('alarm.costCritical') : t('alarm.costWarning')}</p>
        </div>
        <div className={s.bannerActions}>
          <Link to="/my-work" className={s.seeAll}>
            {t('alarm.seeAll', { count: p.all.length })} <ArrowRight size={14} weight="bold" />
          </Link>
          <button className={s.snooze} onClick={snooze}>
            {t('alarm.snooze')}
          </button>
        </div>
      </div>

      <ul className={s.rows}>
        {shown.map((x) => {
          const c = countdown(x);
          return (
            <li key={x.id}>
              <button className={s.row} onClick={() => openItem({ projectId: x.projectId, itemId: x.id })}>
                <span className={cx(s.pill, s[`pill_${c.tone}`])}>{c.tone === 'today' ? c.unit : `${c.num} ${c.unit}`}</span>
                <span className={s.rowTitle}>
                  <b>{x.code}</b> {x.title}
                </span>
                {x.kind === 'report' && (
                  <span className={s.reportFlag}>
                    <FileText size={13} weight="fill" /> {t('alarm.funderReport')}
                  </span>
                )}
                <span className={s.rowProject}>{x.projectCode}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {orgLine}
    </section>
  );
}

// ===========================================================================
// 2. Daily check pop-up
// ===========================================================================
export function DailyDeadlineCheck({ pressure: p }: { pressure: DeadlinePressure }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { openItem } = useItemPanel();
  const countdown = useCountdown();
  const key = `wascal-tracker:alarm-seen:${user?.id}`;
  const [seen, setSeen] = useState(() => store.get(key) === todayISO());
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const open = !seen && p.level !== 'calm' && p.all.length > 0;

  const close = () => {
    store.set(key, todayISO());
    setSeen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  const firstName = (user?.name ?? '').replace(/^(Dr|Prof|Mr|Mrs|Ms)\.?\s+/i, '').split(' ')[0];
  const list = p.all.slice(0, 8);
  const critical = p.level === 'critical';

  return createPortal(
    <div className={s.modalRoot}>
      <div className={s.modalBackdrop} onClick={close} />
      <div className={cx(s.modal, critical ? s.critical : s.warning)} role="alertdialog" aria-modal="true" aria-labelledby="deadline-check-title">
        <div className={s.modalTop}>
          <span className={s.modalIcon} aria-hidden>
            {critical ? <WarningOctagon size={26} weight="fill" /> : <Alarm size={26} weight="fill" />}
          </span>
          <div>
            <p className={s.modalEyebrow}>{t('alarm.checkEyebrow')}</p>
            <h2 id="deadline-check-title">{t('alarm.checkTitle', { name: firstName })}</h2>
            <p className={s.modalLede}>{critical ? t('alarm.checkLedeCritical') : t('alarm.checkLedeWarning')}</p>
          </div>
        </div>

        <ul className={s.modalList}>
          {list.map((x) => {
            const c = countdown(x);
            const owner = person(x.ownerId);
            return (
              <li key={x.id}>
                <button
                  className={s.modalRow}
                  onClick={() => {
                    close();
                    openItem({ projectId: x.projectId, itemId: x.id });
                  }}
                >
                  <span className={cx(s.count, s[`count_${c.tone}`])}>
                    <b>{c.num}</b>
                    <small>{c.unit}</small>
                  </span>
                  <span className={s.modalRowText}>
                    <b>
                      {x.code} {x.title}
                    </b>
                    <small>
                      {x.projectCode}
                      {x.kind === 'report' && <em className={s.reportFlag}><FileText size={12} weight="fill" /> {t('alarm.funderReport')}</em>}
                    </small>
                  </span>
                  <Avatar person={owner} size={28} />
                </button>
              </li>
            );
          })}
        </ul>
        {p.all.length > list.length && <p className={s.more}>{t('alarm.more', { count: p.all.length - list.length })}</p>}

        <div className={s.modalFoot}>
          {perm === 'default' && (
            <Button
              icon={<BellRinging size={18} />}
              onClick={() => Notification.requestPermission().then((r) => setPerm(r))}
            >
              {t('alarm.enableDesktop')}
            </Button>
          )}
          {perm === 'granted' && <span className={s.permOk}><BellRinging size={16} weight="fill" /> {t('alarm.desktopOn')}</span>}
          <Button variant="accent" onClick={close}>
            {t('alarm.seen')}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ===========================================================================
// 3. Tab title, background blinking and the daily desktop notification
// ===========================================================================
export function useDeadlineSignals(p: DeadlinePressure) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const urgent = p.late.length + p.today.length;

  // Tab title: "(2) late · WASCAL Project Tracker"; blinks while the tab is in the background.
  useEffect(() => {
    const base = 'WASCAL Project Tracker';
    if (!urgent) {
      document.title = base;
      return;
    }
    const normal = `(${urgent}) ${t('alarm.tab')} · ${base}`;
    const loud = `⚠ ${p.late.length ? t('alarm.lateTitle', { count: p.late.length }) : t('alarm.todayTitle', { count: p.today.length })}`;
    document.title = normal;
    let flip = false;
    const id = window.setInterval(() => {
      if (document.hidden) {
        flip = !flip;
        document.title = flip ? loud : normal;
      } else if (document.title !== normal) {
        document.title = normal;
      }
    }, 1500);
    return () => {
      window.clearInterval(id);
      document.title = base;
    };
  }, [urgent, p.late.length, p.today.length, t]);

  // One desktop notification per day (only if the person allowed it).
  useEffect(() => {
    if (!urgent || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const key = `wascal-tracker:alarm-desktop:${user?.id}`;
    if (store.get(key) === todayISO()) return;
    store.set(key, todayISO());
    const first = p.all[0];
    const n = new Notification(p.late.length ? t('alarm.lateTitle', { count: p.late.length }) : t('alarm.todayTitle', { count: p.today.length }), {
      body: first ? `${first.code} ${first.title} (${first.projectCode})\n${t('alarm.costCritical')}` : t('alarm.costCritical'),
      icon: '/favicon.png',
      tag: 'wascal-deadlines',
      requireInteraction: true,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  }, [urgent, p.all, p.late.length, p.today.length, t, user?.id]);
}

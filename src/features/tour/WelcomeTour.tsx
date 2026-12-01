/* ==========================================================================
   WELCOME TOUR: a quick (4–5 step) guided tour the first time someone opens
   the app (web or desktop). It dims the screen, lights up one real part of
   the app at a time (the menu, "Post update", the bell) and explains it in
   a small card next to it.

   - Shows once per person per computer (remembered in the browser under
     "wascal-tracker:tour-done:<user id>").
   - Skippable at any time (Skip, Esc, or clicking outside). Arrow keys move.
   - Can be replayed: profile menu → "Take the tour", or Settings.
   - Adapts to the person: leadership hear about Overview + New project;
     people not on a project don't get the "Post update" step.
   - Parts of the screen are marked with  data-tour="…"  (AppShell.tsx).
     A step whose part isn't on screen (e.g. on a phone) shows in the middle.

   Wording: src/i18n/en.json + fr.json → "tour". Styles: WelcomeTour.module.css
   ========================================================================== */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Compass, Confetti } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/ui';
import { cx } from '@/lib/cx';
import s from './WelcomeTour.module.css';

// ---------------------------------------------------------------------------
// Starting the tour from anywhere (profile menu, Settings)
// ---------------------------------------------------------------------------
interface TourApi {
  open: boolean;
  startTour: () => void;
}
const TourContext = createContext<TourApi>({ open: false, startTour: () => undefined });
export const useTour = () => useContext(TourContext);

const doneKey = (userId?: string) => `wascal-tracker:tour-done:${userId}`;
function readDone(userId?: string) {
  try {
    return localStorage.getItem(doneKey(userId)) === '1';
  } catch {
    return true; // storage blocked: don't nag on every page load
  }
}
function markDone(userId?: string) {
  try {
    localStorage.setItem(doneKey(userId), '1');
  } catch {
    /* ignore */
  }
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // first visit: open on its own, after the page had a moment to draw
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (readDone(user?.id)) return;
    const id = window.setTimeout(() => setOpen(true), 700);
    return () => window.clearTimeout(id);
  }, [user?.id]);

  const finish = useCallback(() => {
    markDone(user?.id);
    setOpen(false);
  }, [user?.id]);
  const api = useMemo(() => ({ open, startTour: () => setOpen(true) }), [open]);

  return (
    <TourContext.Provider value={api}>
      {children}
      {open && <Tour onFinish={finish} />}
    </TourContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// The steps
// ---------------------------------------------------------------------------
interface Step {
  /** which data-tour="…" to light up; none = a card in the middle */
  target?: string;
  /** translation key under "tour.steps" */
  key: string;
  /** only for some people */
  when?: boolean;
}

/** The first visible element marked data-tour="name" (sidebar on laptops, tab bar on phones). */
function findTarget(name?: string): HTMLElement | null {
  if (!name) return null;
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return all.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }) ?? null;
}

const PAD = 6; // space around the lit-up part
const GAP = 14; // space between it and the card
const CARD_W = 360;

function Tour({ onFinish }: { onFinish: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const leader = user?.role === 'executive' || user?.role === 'programme_head';

  // Decide the steps once, when the tour opens (what's on screen right now).
  const [steps] = useState<Step[]>(() =>
    (
      [
        { key: 'welcome' },
        { key: leader ? 'menuLead' : 'menu', target: 'menu' },
        { key: 'post', target: 'post-update', when: !!findTarget('post-update') },
        { key: 'bell', target: 'bell' },
        { key: leader ? 'doneLead' : 'done' },
      ] as Step[]
    ).filter((x) => x.when !== false),
  );
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;
  const next = () => (last ? onFinish() : setI((n) => n + 1));
  const back = () => setI((n) => Math.max(0, n - 1));

  // Where is the lit-up part? (re-measured on resize / scroll)
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = findTarget(step.target);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const measure = () => setRect(findTarget(step.target)?.getBoundingClientRect() ?? null);
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step.target]);

  // Keyboard: → / Enter next, ← back, Esc skip
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Put the card next to the lit-up part: right of it, else below, else above.
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(260);
  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [i, rect]);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD_W, vw - 32);
  let pos: { left: number; top: number } | null = null;
  if (rect) {
    const clampX = (x: number) => Math.max(16, Math.min(x, vw - w - 16));
    const clampY = (y: number) => Math.max(16, Math.min(y, vh - cardH - 16));
    if (rect.right + GAP + w <= vw - 16 && rect.width < vw / 2) {
      pos = { left: rect.right + PAD + GAP, top: clampY(rect.top + rect.height / 2 - cardH / 2) };
    } else if (rect.bottom + GAP + cardH <= vh - 16) {
      pos = { left: clampX(rect.left + rect.width / 2 - w / 2), top: rect.bottom + PAD + GAP };
    } else {
      pos = { left: clampX(rect.left + rect.width / 2 - w / 2), top: Math.max(16, rect.top - PAD - GAP - cardH) };
    }
  }

  const firstName = (user?.name ?? '').replace(/^(Dr|Prof|Mr|Mrs|Ms)\.?\s+/i, '').split(' ')[0];
  const centred = !pos;
  const vars = { name: firstName, role: t(`roles.${user?.role}`) };

  return createPortal(
    <div className={s.root} role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* the dim layer: a "hole" around the lit-up part, or plain dim when centred */}
      {rect ? (
        <div
          className={s.spot}
          style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      ) : (
        <div className={s.dim} />
      )}
      {/* clicks outside the card don't fall through to the app */}
      <div className={s.blocker} onClick={(e) => e.stopPropagation()} />

      <div
        ref={cardRef}
        key={i}
        className={cx(s.card, centred && s.cardCentred)}
        style={pos ? { left: pos.left, top: pos.top, width: w } : undefined}
      >
        {centred && (
          <span className={s.badge} aria-hidden>
            {last ? <Confetti size={30} weight="fill" /> : <Compass size={30} weight="fill" />}
          </span>
        )}
        <p className={s.eyebrow}>{t('tour.stepOf', { n: i + 1, total: steps.length })}</p>
        <h2 id="tour-title">{t(`tour.steps.${step.key}.title`, vars)}</h2>
        <p className={s.body}>{t(`tour.steps.${step.key}.body`, vars)}</p>
        {t(`tour.steps.${step.key}.tip`, { ...vars, defaultValue: '' }) && (
          <p className={s.tip}>{t(`tour.steps.${step.key}.tip`, vars)}</p>
        )}

        <div className={s.dots} aria-hidden>
          {steps.map((x, n) => (
            <span key={x.key} className={cx(s.dotStep, n === i && s.dotOn, n < i && s.dotDone)} />
          ))}
        </div>

        <div className={s.foot}>
          {!last && (
            <button className={s.skip} onClick={onFinish}>
              {i === 0 ? t('tour.notNow') : t('tour.skip')}
            </button>
          )}
          <span className={s.grow} />
          {i > 0 && (
            <Button icon={<ArrowLeft size={16} weight="bold" />} onClick={back} aria-label={t('tour.back')}>
              <span className={s.backLabel}>{t('tour.back')}</span>
            </Button>
          )}
          <Button variant="accent" onClick={next} autoFocus>
            {i === 0 ? t('tour.start') : last ? t('tour.finish') : t('tour.next')}
            {!last && <ArrowRight size={16} weight="bold" />}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

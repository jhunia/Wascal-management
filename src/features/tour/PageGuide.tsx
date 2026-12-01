/* ==========================================================================
   PAGE GUIDE: a short "How this page works" card under the title of the
   important pages (My work, Overview, Projects, a project's page, Reports).

   - Open the first time someone visits that page; "Got it" folds it into a
     small "How this page works" button, which opens it again any time.
     Remembered per person per computer ("wascal-tracker:guide:<page>:<user>").
   - The words live in the translation files under "guide.<page>":
       { "title": "...", "points": [ { "h": "heading", "p": "text" }, ... ] }
     Add, remove or reword points there; no code change needed.
   - The welcome tour (WelcomeTour.tsx) is the quick first look; these guides
     are the "how do I actually use this page" explanation.
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpenText, CaretDown, Question } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/ui';
import s from './PageGuide.module.css';

interface Point {
  h: string;
  p: string;
}

export function PageGuide({ page }: { page: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const key = `wascal-tracker:guide:${page}:${user?.id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'seen';
    } catch {
      return false;
    }
  });
  const toggle = (next: boolean) => {
    setOpen(next);
    try {
      localStorage.setItem(key, 'seen');
    } catch {
      /* ignore */
    }
  };

  const points = t(`guide.${page}.points`, { returnObjects: true }) as Point[] | string;
  if (!Array.isArray(points)) return null;

  if (!open) {
    return (
      <div className={s.closedRow}>
        <button className={s.reopen} onClick={() => toggle(true)} aria-expanded={false}>
          <Question size={16} weight="bold" />
          {t('guide.howThisWorks')}
        </button>
      </div>
    );
  }

  return (
    <section className={s.guide} aria-labelledby={`guide-${page}`}>
      <div className={s.head}>
        <span className={s.icon} aria-hidden>
          <BookOpenText size={22} weight="fill" />
        </span>
        <div className={s.headText}>
          <p className={s.eyebrow}>{t('guide.howThisWorks')}</p>
          <h2 id={`guide-${page}`}>{t(`guide.${page}.title`)}</h2>
        </div>
        <Button size="sm" icon={<CaretDown size={14} weight="bold" />} onClick={() => toggle(false)}>
          {t('guide.gotIt')}
        </Button>
      </div>
      <ol className={s.points}>
        {points.map((x, n) => (
          <li key={n}>
            <b>{x.h}</b>
            <span>{x.p}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

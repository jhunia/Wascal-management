/* ==========================================================================
   PAGE HELP: the (?) button in the top bar. It opens a short "How this page
   works" panel for the page you are on (My work, Overview, Projects, a
   project's page, Reports), plus a button to replay the welcome tour.

   - The guide is chosen from the address of the page (guideFor below).
   - A small blue dot on the (?) shows until you have opened the help for
     that page once. Remembered per person per computer
     ("wascal-tracker:guide:<page>:<user>").
   - The words live in the translation files under "guide.<page>":
       { "title": "...", "points": [ { "h": "heading", "p": "text" }, ... ] }
     Add, remove or reword points there; no code change needed.
   - The welcome tour (WelcomeTour.tsx) is the quick first look; these guides
     are the "how do I actually use this page" explanation.
   ========================================================================== */
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass, Question } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { canCreateProject } from '@/lib/permissions';
import { Button, Sheet } from '@/ui';
import { cx } from '@/lib/cx';
import type { Me } from '@/types/domain';
import s from './PageGuide.module.css';

interface Point {
  h: string;
  p: string;
}

/** Which guide (translation key under "guide.") belongs to this page, if any. */
export function guideFor(pathname: string, user: Me | null): string | null {
  if (pathname.startsWith('/my-work')) return 'myWork';
  if (pathname.startsWith('/portfolio')) return 'portfolio';
  if (pathname === '/projects' || pathname === '/projects/') return user && canCreateProject(user) ? 'projectsLead' : 'projects';
  if (pathname.startsWith('/projects/') && !pathname.startsWith('/projects/new')) return 'project';
  if (pathname.startsWith('/reports')) return 'reports';
  return null;
}

const seenKey = (page: string, userId?: string) => `wascal-tracker:guide:${page}:${userId}`;
function wasSeen(page: string, userId?: string) {
  try {
    return localStorage.getItem(seenKey(page, userId)) === 'seen';
  } catch {
    return true;
  }
}

/** The (?) button for the top bar. */
export function HelpButton({ className, onTour }: { className?: string; onTour: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const page = guideFor(pathname, user);
  const [open, setOpen] = useState(false);
  const [, rerender] = useState(0);
  const points = page ? (t(`guide.${page}.points`, { returnObjects: true }) as Point[] | string) : null;
  const hasGuide = Array.isArray(points);
  const unseen = hasGuide && page ? !wasSeen(page, user?.id) : false;

  const show = () => {
    setOpen(true);
    if (page) {
      try {
        localStorage.setItem(seenKey(page, user?.id), 'seen');
      } catch {
        /* ignore */
      }
      rerender((n) => n + 1);
    }
  };

  return (
    <>
      <button className={className} onClick={show} aria-label={t('guide.howThisWorks')} title={t('guide.howThisWorks')}>
        <Question size={20} />
        {unseen && <i className={s.newDot} aria-hidden />}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={hasGuide ? t(`guide.${page}.title`) : t('guide.howThisWorks')}
        footer={
          <Button
            icon={<Compass size={18} />}
            onClick={() => {
              setOpen(false);
              onTour();
            }}
          >
            {t('tour.replay')}
          </Button>
        }
      >
        {hasGuide ? (
          <ol className={s.points}>
            {(points as Point[]).map((x, n) => (
              <li key={n}>
                <b>{x.h}</b>
                <span>{x.p}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={cx(s.none)}>{t('guide.none')}</p>
        )}
      </Sheet>
    </>
  );
}

/* ==========================================================================
   APP SHELL: the frame around every signed-in screen.
     Sidebar (left, laptop):  WASCAL logo · menu · settings · YOU (name,
                              role, sign out) at the bottom
     Top bar (above page):    search · (?) help for this page · notifications
                              bell (turns red when a deadline is late) · "Post update"
     Deadline strip:          one line under the top bar when deadlines are late
                              or close, on every page except My work, which opens
                              with the Late list itself (features/deadlines/)
     Phone (≤ 960px):         slim top bar (logo, help, bell, you) + bottom tab
                              bar + a large "Post update" button above it
                              + "More" sheet for the rest of the menu
   The current screen renders where <Outlet/> is. Menu items: ./nav.ts
   ========================================================================== */
import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CaretUpDown, Compass, DotsThreeOutline, GearSix, MagnifyingGlass, NotePencil, SignOut } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { useAlerts, useProjects } from '@/api/hooks';
import { NAV } from './nav';
import { ComposerProvider, useComposer } from './Composer';
import { ItemPanelProvider } from './ItemPanel';
import { useDeadlinePressure } from '@/features/deadlines/pressure';
import { DailyDeadlineCheck, DeadlineBanner, useDeadlineSignals } from '@/features/deadlines/DeadlineAlarm';
import { TourProvider, useTour } from '@/features/tour/WelcomeTour';
import { HelpButton } from '@/features/tour/PageGuide';
import { Avatar, Button, Menu, Sheet } from '@/ui';
import { cx } from '@/lib/cx';
import s from './AppShell.module.css';

export function AppShell() {
  return (
    <ComposerProvider>
      <ItemPanelProvider>
        <TourProvider>
          <Frame />
        </TourProvider>
      </ItemPanelProvider>
    </ComposerProvider>
  );
}

function Frame() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const { openComposer } = useComposer();
  const { data: alerts } = useAlerts();
  const { data: projects } = useProjects();
  const navigate = useNavigate();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [q, setQ] = useState('');
  const tour = useTour();
  // "Post update" only for people on at least one live project
  const canPost = (projects ?? []).some((p) => p.can.postUpdate);
  const unread = alerts?.filter((a) => !a.read).length ?? 0;
  const visible = NAV.filter((n) => !n.show || (user && n.show(user)));
  const isOn = (to: string) => location.pathname === to || location.pathname.startsWith(`${to}/`);
  const pressure = useDeadlinePressure();
  useDeadlineSignals(pressure);
  const firstName = user!.name.replace(/^(Dr|Prof|Mr|Mrs|Ms)\.?\s+/i, '').split(' ')[0];

  const search = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/projects?q=${encodeURIComponent(q.trim())}`);
  };

  const meMenu = [
    { label: t('tour.replay'), icon: <Compass size={18} />, onSelect: tour.startTour },
    { label: t('nav.settings'), icon: <GearSix size={18} />, onSelect: () => navigate('/settings') },
    { label: t('auth.signOut'), icon: <SignOut size={18} />, onSelect: signOut },
  ];

  const bell = (
    <Link to="/alerts" data-tour="bell" className={cx(s.iconBtn, isOn('/alerts') && s.iconOn, pressure.level === 'critical' && s.bellAlarm)} aria-label={t('nav.alerts')} title={t('nav.alerts')}>
      <Bell size={20} weight={isOn('/alerts') ? 'fill' : 'regular'} />
      {unread > 0 && <em className={s.dot}>{unread > 9 ? '9+' : unread}</em>}
    </Link>
  );

  return (
    <div className={s.shell}>
      {/* ---------- Sidebar (laptop) ---------- */}
      <aside className={s.side}>
        <Link to="/my-work" className={s.brand} aria-label={t('shell.home')}>
          <img src="/wascal-logo.png" alt="WASCAL" width={132} height={80} />
          <span>{t('shell.appName')}</span>
        </Link>

        <nav className={s.menu} aria-label={t('nav.main')} data-tour="menu">
          {visible
            .filter((n) => n.section === 'main')
            .map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(s.link, isActive && s.linkOn)}>
                <n.icon size={20} weight={isOn(n.to) ? 'fill' : 'regular'} />
                <span>{t(n.label)}</span>
                {n.to === '/alerts' && unread > 0 && <em className={s.count}>{unread > 9 ? '9+' : unread}</em>}
                {n.to === '/my-work' && pressure.late.length > 0 && <em className={s.lateCount}>{t('nav.lateCount', { count: pressure.late.length })}</em>}
              </NavLink>
            ))}
        </nav>

        <nav className={cx(s.menu, s.menuFoot)} aria-label={t('nav.more')}>
          {visible
            .filter((n) => n.section === 'footer')
            .map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(s.link, s.linkSmall, isActive && s.linkOn)}>
                <n.icon size={18} weight={isOn(n.to) ? 'fill' : 'regular'} />
                <span>{t(n.label)}</span>
              </NavLink>
            ))}
        </nav>

        <Menu
          label={user!.name}
          trigger={
            <button className={s.me}>
              <Avatar person={user!} size={36} />
              <span className={s.meText}>
                <b>{user!.name}</b>
                <small>{t(`roles.${user!.role}`)}</small>
              </span>
              <CaretUpDown size={16} className={s.meCaret} />
            </button>
          }
          items={meMenu}
        />
      </aside>

      <div className={s.main}>
        {/* ---------- Top bar ---------- */}
        <header className={s.top}>
          <Link to="/my-work" className={s.phoneBrand} aria-label={t('shell.home')}>
            <img src="/wascal-logo.png" alt="WASCAL" width={84} height={51} />
          </Link>
          <form className={s.search} onSubmit={search} role="search">
            <MagnifyingGlass size={17} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('shell.search')} aria-label={t('shell.search')} />
          </form>
          <div className={s.topActions}>
            <HelpButton className={s.iconBtn} onTour={tour.startTour} />
            {bell}
            {canPost && (
              <Button
                variant="accent"
                data-tour="post-update"
                className={s.postBtn}
                icon={<NotePencil size={18} weight="bold" />}
                onClick={() => openComposer()}
                aria-label={t('updates.post')}
                title={t('updates.post')}
              >
                {/* phones: the label hides and it becomes a small pencil button next to the bell */}
                <span className={s.postLabel}>{t('updates.post')}</span>
              </Button>
            )}
            <span className={s.phoneMe}>
              <Menu
                label={user!.name}
                align="right"
                trigger={
                  <button className={s.iconBtn} aria-label={t('shell.you', { name: firstName })}>
                    <Avatar person={user!} size={30} />
                  </button>
                }
                items={meMenu}
              />
            </span>
          </div>
        </header>

        {/* ---------- Deadline strip (late / due soon), not on My work ---------- */}
        {!isOn('/my-work') && <DeadlineBanner pressure={pressure} />}
        {/* the daily deadline pop-up waits until the welcome tour is closed */}
        {!tour.open && <DailyDeadlineCheck pressure={pressure} />}

        {/* ---------- Page ---------- */}
        <main className={s.content} id="main">
          <Outlet />
        </main>
      </div>

      {/* ---------- Bottom tab bar (phone) ---------- */}
      <nav className={s.tabbar} aria-label={t('nav.main')} data-tour="menu">
        {visible
          .filter((n) => n.mobile)
          .map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(s.tab, isActive && s.tabOn)}>
              <n.icon size={22} weight={isOn(n.to) ? 'fill' : 'regular'} />
              <span>{t(n.label)}</span>
            </NavLink>
          ))}
        <button className={s.tab} onClick={() => setMoreOpen(true)}>
          <DotsThreeOutline size={22} />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('nav.more')}>
        <div className={s.moreList}>
          {visible
            .filter((n) => !n.mobile)
            .map((n) => (
              <NavLink key={n.to} to={n.to} className={s.moreLink} onClick={() => setMoreOpen(false)}>
                <n.icon size={22} />
                <span>{t(n.label)}</span>
                {n.to === '/alerts' && unread > 0 && <em className={s.count}>{unread}</em>}
              </NavLink>
            ))}
          <div className={s.moreMe}>
            <Avatar person={user!} size={40} />
            <div className={s.meText}>
              <b>{user!.name}</b>
              <small>{user!.email}</small>
            </div>
          </div>
          <Button block icon={<SignOut size={18} />} onClick={signOut}>
            {t('auth.signOut')}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

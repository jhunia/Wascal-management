/* ==========================================================================
   APP SHELL: the Microsoft 365-style frame around every signed-in screen.
     Suite bar (top, WASCAL deep blue):  app launcher ▦ · app name · search ·
                                         Post update · Activity bell · Settings · Me
     App rail (left, laptop):            icon + label for each area, like Teams
     Phone (≤ 960px):                    compact suite bar + bottom tab bar + "More"
   The current screen renders where <Outlet/> is. Menu items: ./nav.ts
   ========================================================================== */
import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, DotsNine, DotsThreeOutline, GearSix, MagnifyingGlass, NotePencil, SignOut } from '@phosphor-icons/react';
import { useAuth } from '@/auth/AuthContext';
import { useAlerts, useProjects } from '@/api/hooks';
import { NAV } from './nav';
import { ComposerProvider, useComposer } from './Composer';
import { ItemPanelProvider } from './ItemPanel';
import { Avatar, Button, Menu, Sheet } from '@/ui';
import { cx } from '@/lib/cx';
import s from './AppShell.module.css';

export function AppShell() {
  return (
    <ComposerProvider>
      <ItemPanelProvider>
        <Frame />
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
  // "Post update" only for people on at least one live project
  const canPost = (projects ?? []).some((p) => p.can.postUpdate);
  const unread = alerts?.filter((a) => !a.read).length ?? 0;
  const visible = NAV.filter((n) => !n.show || (user && n.show(user)));
  const isOn = (to: string) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  const search = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/projects?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className={s.shell}>
      {/* ---------- Suite bar ---------- */}
      <header className={s.suite}>
        <Menu
          label={t('shell.apps')}
          trigger={
            <button className={s.waffle} aria-label={t('shell.apps')}>
              <DotsNine size={22} weight="bold" />
            </button>
          }
          items={visible.map((n) => ({ label: t(n.label), icon: <n.icon size={18} />, onSelect: () => navigate(n.to) }))}
        />
        <Link to="/my-work" className={s.appName}>
          <b>WASCAL</b>
          <span>{t('shell.appName')}</span>
        </Link>

        <form className={s.search} onSubmit={search} role="search">
          <MagnifyingGlass size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('shell.search')} aria-label={t('shell.search')} />
        </form>

        <div className={s.suiteActions}>
          {canPost && (
            <button className={s.suiteBtn} onClick={() => openComposer()} title={t('updates.post')}>
              <NotePencil size={20} />
              <span className={s.suiteLabel}>{t('updates.post')}</span>
            </button>
          )}
          <Link to="/alerts" className={s.suiteIcon} aria-label={t('nav.alerts')} title={t('nav.alerts')}>
            <Bell size={20} weight={isOn('/alerts') ? 'fill' : 'regular'} />
            {unread > 0 && <em className={s.dot}>{unread > 9 ? '9+' : unread}</em>}
          </Link>
          <Link to="/settings" className={s.suiteIcon} aria-label={t('nav.settings')} title={t('nav.settings')}>
            <GearSix size={20} />
          </Link>
          <Menu
            label={user!.name}
            align="right"
            trigger={
              <button className={s.me} aria-label={user!.name}>
                <Avatar person={user!} size={30} />
              </button>
            }
            items={[
              { label: <span className={s.meItem}><b>{user!.name}</b><small>{t(`roles.${user!.role}`)} · {user!.email}</small></span>, onSelect: () => navigate('/settings') },
              { label: t('auth.signOut'), icon: <SignOut size={18} />, onSelect: signOut },
            ]}
          />
        </div>
      </header>

      <div className={s.body}>
        {/* ---------- App rail (laptop) ---------- */}
        <nav className={s.rail} aria-label={t('nav.main')}>
          {visible
            .filter((n) => n.section === 'main')
            .map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(s.railLink, isActive && s.active)}>
                <span className={s.railIcon}>
                  <n.icon size={22} weight={isOn(n.to) ? 'fill' : 'regular'} />
                  {n.to === '/alerts' && unread > 0 && <em className={s.badge}>{unread > 9 ? '9+' : unread}</em>}
                </span>
                <span className={s.railLabel}>{t(n.label)}</span>
              </NavLink>
            ))}
          <span className={s.railSpacer} />
          {visible
            .filter((n) => n.section === 'footer' && n.to !== '/settings')
            .map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cx(s.railLink, isActive && s.active)}>
                <span className={s.railIcon}>
                  <n.icon size={22} weight={isOn(n.to) ? 'fill' : 'regular'} />
                </span>
                <span className={s.railLabel}>{t(n.label)}</span>
              </NavLink>
            ))}
        </nav>

        {/* ---------- Page ---------- */}
        <main className={s.content} id="main">
          <Outlet />
        </main>
      </div>

      {/* ---------- Bottom tab bar (phone) ---------- */}
      <nav className={s.tabbar} aria-label={t('nav.main')}>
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
                {n.to === '/alerts' && unread > 0 && <em className={s.badgeInline}>{unread}</em>}
              </NavLink>
            ))}
          <div className={s.moreMe}>
            <Avatar person={user!} size={36} />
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

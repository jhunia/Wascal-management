/* ==========================================================================
   SIGN-IN SCREEN  (/sign-in)
   Development: type any @wascal.org address (the server checks it). The
   "Demo personas" list (from the server, dev only) lets you try the app as
   different roles. Remove that block when Microsoft sign-in is wired up.
   Hosted demo: the server may ask for a shared ACCESS CODE first (set as
   DEMO_ACCESS_CODE on the server). It's remembered on this computer.
   The left panel describes the app in general terms only: no project names
   or deadlines are shown before someone has signed in.
   ========================================================================== */
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BellRinging, DeviceMobile, Eye, EyeSlash, LockKey, MicrosoftOutlookLogo, SealCheck } from '@phosphor-icons/react';
import type { Person } from '@/types/domain';
import { useAuth, ALLOWED_DOMAIN } from '@/auth/AuthContext';
import { getAuthOptions, getDemoUsers } from '@/api/endpoints';
import { Avatar, Button, Field, TextInput } from '@/ui';
import { usePrefs } from '@/settings/PrefsContext';
import s from './SignInPage.module.css';

const CODE_KEY = 'wascal-tracker:access-code';

export function SignInPage() {
  const { t } = useTranslation();
  const { user, signIn } = useAuth();
  const { prefs, setPrefs } = usePrefs();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<Person[]>([]);
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState(() => {
    try {
      return localStorage.getItem(CODE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [codeError, setCodeError] = useState<string | null>(null);
  useEffect(() => {
    getDemoUsers().then(setDemo).catch(() => setDemo([]));
    getAuthOptions().then((o) => setNeedsCode(o.needsCode)).catch(() => setNeedsCode(false));
  }, []);
  const from = (location.state as { from?: string } | null)?.from ?? '/'; // '/' picks the right home page per role

  if (user) return <Navigate to={from} replace />;

  const go = async (address: string) => {
    setBusy(true);
    const res = await signIn(address, needsCode ? code : undefined);
    setBusy(false);
    if (!res.ok && res.reason === 'accessCode') setCodeError(t('auth.err.accessCode'));
    else if (!res.ok) setError(t(`auth.err.${res.reason}`, { defaultValue: t('errors.generic') }));
    else {
      try {
        if (needsCode) localStorage.setItem(CODE_KEY, code.trim());
      } catch {
        /* ignore */
      }
      navigate(from, { replace: true });
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(email);
  };

  return (
    <div className={s.page}>
      <section className={s.story}>
        {/* WASCAL observation station in the field (same photo as the website) */}
        <img className={s.photo} src="/images/station.jpg" alt="" />
        <div className={s.shade} />
        <div className={s.storyInner}>
          <div className={s.eyebrow}>WASCAL · Project Tracker</div>
          <h1 className={s.headline}>{t('auth.headline')}</h1>
          <p className={s.sub}>{t('auth.sub')}</p>

          {/* What the app does, in general terms (no real project data before sign-in) */}
          <ul className={s.features}>
            <li><BellRinging size={20} weight="duotone" /><span>{t('auth.f1')}</span></li>
            <li><SealCheck size={20} weight="duotone" /><span>{t('auth.f2')}</span></li>
            <li><LockKey size={20} weight="duotone" /><span>{t('auth.f3')}</span></li>
            <li><DeviceMobile size={20} weight="duotone" /><span>{t('auth.f4')}</span></li>
          </ul>
          <p className={s.countries}>Bénin · Burkina Faso · Cabo Verde · Côte d’Ivoire · The Gambia · Ghana · Guinea · Mali · Niger · Nigeria · Senegal · Sierra Leone · Togo</p>
        </div>
      </section>

      <section className={s.formSide}>
        <div className={s.langs}>
          {(['en', 'fr'] as const).map((l) => (
            <button key={l} className={prefs.language === l ? s.langOn : undefined} onClick={() => setPrefs({ language: l })}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>

        <form className={s.form} onSubmit={submit} noValidate>
          <img className={s.logo} src="/wascal-logo.png" alt="WASCAL: West African Science Service Centre on Climate Change and Adapted Land Use" width={420} height={255} />
          <h2 className={s.formTitle}>{t('auth.title')}</h2>
          <p className="muted">{t('auth.hint', { domain: ALLOWED_DOMAIN })}</p>

          {needsCode && (
            <Field label={t('auth.code')} hint={t('auth.codeHint')} error={codeError}>
              <SecretInput
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setCodeError(null);
                }}
              />
            </Field>
          )}

          <Field label={t('auth.email')} error={error}>
            <TextInput
              type="email"
              autoComplete="email"
              placeholder={`firstname.lastname${ALLOWED_DOMAIN}`}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              autoFocus
            />
          </Field>

          <Button type="submit" variant="primary" block disabled={busy} icon={<MicrosoftOutlookLogo size={18} weight="fill" />}>
            {busy ? t('common.loading') : t('auth.continue')}
          </Button>
          <p className={s.fine}>{t('auth.fine')}</p>
        </form>

        {demo.length > 0 && (
        <div className={s.demo}>
          <div className="eyebrow">{t('auth.demo')}</div>
          <ul>
            {demo.map((p) => {
              return (
                <li key={p.id}>
                  <button disabled={busy} onClick={() => go(p.email)}>
                    <Avatar person={p} size={30} />
                    <span className={s.who}>
                      <b>{p.name}</b>
                      {/* staff only sign in when they lead a project, so say that */}
                      <small>{p.role === 'staff' ? t('auth.projectLead') : t(`roles.${p.role}`)} · {p.unit}</small>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        )}
      </section>
    </div>
  );
}

/** The access code box, with an eye button to show what was typed (so a typo can be spotted and fixed). */
function SecretInput({ id, value, onChange }: { id?: string; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className={s.secret}>
      <TextInput
        id={id}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className={s.eye}
        onClick={() => setShown((x) => !x)}
        aria-label={shown ? t('auth.hideCode') : t('auth.showCode')}
        aria-pressed={shown}
        title={shown ? t('auth.hideCode') : t('auth.showCode')}
      >
        {shown ? <EyeSlash size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

/* ==========================================================================
   ADMIN  (/admin)
   - Users & roles : admins change someone's organisation role (admin,
                     executive, programme head, finance, secretary, staff) or
                     deactivate them. For a SECRETARY, also who they work for.
                     "Can sign in" shows who uses the tracker: top administration,
                     secretaries and project leads; other staff are names only
   - Programme heads: who oversees which programme (gives them full view +
                     management of that programme's projects)
   - Alert rules   : what reminders and escalations exist
   Admins edit; executives can look. Admins run the SYSTEM: they don't get
   access to project content just by being admin (server/src/access.ts).
   ========================================================================== */
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlass } from '@phosphor-icons/react';
import type { Role } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup, usePeople } from '@/api/hooks';
import { Avatar, Card, ChipPicker, Notice, PageHeader, Select, SkeletonRows, TextInput } from '@/ui';
import l from '@/features/shared/layout.module.css';
import s from './AdminPage.module.css';

const ROLES: Role[] = ['admin', 'executive', 'programme_head', 'finance', 'assistant', 'staff'];
/** A secretary can work for these roles. */
const LEADER_ROLES: Role[] = ['executive', 'programme_head', 'finance'];
const RULES = [
  { when: 'D-30 · D-14 · D-7', what: 'report_due' },
  { when: 'D-7 · D-1', what: 'due_soon' },
  { when: '+0d', what: 'overdue' },
  { when: '+3d', what: 'escalate_head' },
  { when: '+7d', what: 'escalate_exec' },
  { when: '30d', what: 'stale' },
  { when: 'Mon 08:00', what: 'digest' },
];

export function AdminPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: everyone, isLoading } = usePeople();
  const { programmes, people } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [q, setQ] = useState('');
  const canEdit = user!.can.manageUsers;
  const list = (everyone ?? []).filter((p) => !q || `${p.name} ${p.email} ${p.unit}`.toLowerCase().includes(q.toLowerCase()));
  const heads = people.filter((p) => p.role === 'programme_head');
  const leaders = people.filter((p) => LEADER_ROLES.includes(p.role));
  const short = (name: string) => name.replace(/^(Dr\.?|Prof\.?)\s+/, '');

  return (
    <>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.title')} lede={canEdit ? t('admin.lede') : t('admin.ledeView')} />
      {error && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <div className={l.split}>
        <Card title={t('admin.users')} meta={String(list.length)} flush>
          <div className={s.search}>
            <label className={l.search}>
              <MagnifyingGlass size={16} />
              <span className="visually-hidden">{t('common.search')}</span>
              <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.searchPh')} type="search" />
            </label>
          </div>
          {isLoading ? (
            <SkeletonRows rows={6} />
          ) : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>{t('admin.col.person')}</th>
                    <th>{t('admin.col.role')}</th>
                    <th>{t('admin.col.access')}</th>
                    {canEdit && <th>{t('admin.col.active')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <Fragment key={p.id}>
                    <tr className={p.active === false ? s.inactive : undefined}>
                      <td>
                        <div className={s.person}>
                          <Avatar person={p} size={30} />
                          <span>
                            <b>{p.name}</b>
                            <small className="mono">{p.email}</small>
                            {p.unit && <small>{p.unit}</small>}
                          </span>
                        </div>
                      </td>
                      <td>
                        {canEdit && p.id !== user!.id ? (
                          <Select aria-label={t('admin.col.role')} value={p.role} disabled={busy} onChange={(e) => go(() => life.updateUser(p.id, { role: e.target.value }))} className={s.roleSelect}>
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{t(`roles.${r}`)}</option>
                            ))}
                          </Select>
                        ) : (
                          <span className={s[`role_${p.role as Role}`]}>{t(`roles.${p.role}`)}</span>
                        )}
                      </td>
                      <td>
                        {p.canSignIn ? <span className={s.signsIn}>{t('admin.signsIn')}</span> : <span className="muted">{t('admin.nameOnly')}</span>}
                      </td>
                      {canEdit && (
                        <td>
                          {p.id !== user!.id && (
                            <input
                              type="checkbox"
                              aria-label={t('admin.col.active')}
                              checked={p.active !== false}
                              disabled={busy}
                              onChange={(e) => go(() => life.updateUser(p.id, { active: e.target.checked }))}
                            />
                          )}
                        </td>
                      )}
                    </tr>
                    {/* a secretary: who they work for, on its own line */}
                    {p.role === 'assistant' && (
                      <tr className={s.assistsRow}>
                        <td colSpan={canEdit ? 4 : 3}>
                          <div className={s.assists}>
                            <small className="muted">{t('admin.worksFor', { name: p.name.split(' ')[0] })}</small>
                            {canEdit ? (
                              <ChipPicker
                                label={t('admin.worksFor', { name: p.name })}
                                value={p.assists ?? []}
                                onChange={(ids) => go(() => life.setAssists(p.id, ids))}
                                options={leaders.map((h) => ({ value: h.id, label: short(h.name) }))}
                              />
                            ) : (
                              <small>{(p.assists ?? []).map((id) => people.find((x) => x.id === id)?.name).join(', ') || '—'}</small>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className={l.stack}>
          <Card title={t('admin.heads')}>
            <p className={s.hint}>{t('admin.headsHint')}</p>
            <div className={s.heads}>
              {programmes.map((pg) => (
                <div key={pg.id}>
                  <b>{pg.short}</b>
                  {canEdit ? (
                    heads.length ? (
                      <ChipPicker
                        label={pg.name}
                        value={pg.headIds}
                        onChange={(ids) => go(() => life.setProgrammeHeads(pg.id, ids))}
                        options={heads.map((h) => ({ value: h.id, label: h.name.replace(/^(Dr\.?|Prof\.?)\s+/, '') }))}
                      />
                    ) : (
                      <p className="muted">{t('admin.noHeads')}</p>
                    )
                  ) : (
                    <p className="muted">{pg.headIds.map((id) => people.find((p) => p.id === id)?.name).join(', ') || '—'}</p>
                  )}
                </div>
              ))}
            </div>
          </Card>
          <Card title={t('admin.rules')}>
            <ul className={s.rules}>
              {RULES.map((r) => (
                <li key={r.what}>
                  <span className="mono">{r.when}</span>
                  <span>{t(`admin.rule.${r.what}`)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={t('admin.sso')}>
            <p className={s.sso}>{t('admin.ssoText')}</p>
          </Card>
        </div>
      </div>
    </>
  );
}

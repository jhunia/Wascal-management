/* PROJECT → TEAM: WASCAL staff on the project, partner institutions, countries.
   Roles on a project: Lead · Deputy (can manage too, e.g. when the lead is away) · Member.
   Managers can add people, make someone deputy, take people off (with
   reassignment) and change the lead. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, DotsThree, UserMinus, UserPlus, UserSwitch } from '@phosphor-icons/react';
import type { Project } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { countries } from '@/lib/countries';
import { usePrefs } from '@/settings/PrefsContext';
import { Avatar, Button, Card, Menu, Tag } from '@/ui';
import { AddMemberSheet, ChangeLeadSheet, RemoveMemberSheet } from '../sheets/TeamSheets';
import l from '@/features/shared/layout.module.css';
import s from './tabs.module.css';

export function TeamTab({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const { prefs } = usePrefs();
  const manage = p.can.manage;
  const life = useLifecycle();
  const { go } = useBusy();
  void user;
  const [sheet, setSheet] = useState<null | { kind: 'add' } | { kind: 'lead' } | { kind: 'remove'; id: string }>(null);
  // lead first, then deputies, then members
  const members = [p.leadId, ...p.deputyIds.filter((x) => x !== p.leadId), ...p.teamIds.filter((x) => x !== p.leadId && !p.deputyIds.includes(x))];

  return (
    <div className={l.split}>
      <Card
        title={t('project.team')}
        meta={String(members.length)}
        actions={
          manage && (
            <Button size="sm" icon={<UserPlus size={16} />} onClick={() => setSheet({ kind: 'add' })}>
              {t('team.add')}
            </Button>
          )
        }
        flush
      >
        <ul className={s.team}>
          {members.map((id) => {
            const m = person(id);
            if (!m) return null;
            const owned = p.deliverables.filter((d) => d.ownerId === id && d.status !== 'cancelled').length + p.reports.filter((r) => r.ownerId === id).length;
            const isLead = id === p.leadId;
            const isDeputy = p.deputyIds.includes(id);
            return (
              <li key={id}>
                <Avatar person={m} size={36} />
                <div className={s.rMain}>
                  <b>
                    {m.name} {isLead && <span className={s.leadTag}>{t('projectRole.lead')}</span>}
                    {isDeputy && <span className={s.deputyTag}>{t('projectRole.deputy')}</span>}
                  </b>
                  <small>{m.title}</small>
                </div>
                <span className="muted">{t('project.owns', { count: owned })}</span>
                <a href={`mailto:${m.email}`} className={s.mail}>
                  {m.email}
                </a>
                {manage && (
                  <Menu
                    label={t('team.actions', { name: m.name })}
                    trigger={<Button size="sm" variant="ghost" icon={<DotsThree size={20} weight="bold" />} aria-label={t('team.actions', { name: m.name })} />}
                    align="right"
                    items={[
                      { label: t('team.makeLead'), icon: <Crown size={18} />, onSelect: () => setSheet({ kind: 'lead' }), hidden: isLead },
                      {
                        label: isDeputy ? t('team.makeMember') : t('team.makeDeputy'),
                        icon: <UserSwitch size={18} />,
                        hidden: isLead,
                        onSelect: () => go(() => life.setMemberRole(p.id, id, isDeputy ? 'member' : 'deputy')),
                      },
                      { label: t('team.remove'), icon: <UserMinus size={18} />, danger: true, hidden: isLead, onSelect: () => setSheet({ kind: 'remove', id }) },
                    ]}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <div className={l.stack}>
        <Card title={t('project.partners')}>
          {p.partners.length ? (
            <ul className={s.partners}>
              {p.partners.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">—</p>
          )}
        </Card>
        <Card title={t('project.countries')}>
          <div className={s.countryList}>
            {p.countries.map((c) => (
              <span key={c}>
                <Tag>{c}</Tag> {countries[c][prefs.language]}
              </span>
            ))}
          </div>
        </Card>
      </div>

      {sheet?.kind === 'add' && <AddMemberSheet project={p} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'lead' && <ChangeLeadSheet project={p} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'remove' && <RemoveMemberSheet project={p} personId={sheet.id} onClose={() => setSheet(null)} />}
    </div>
  );
}

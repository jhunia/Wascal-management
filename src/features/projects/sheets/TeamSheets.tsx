/* ==========================================================================
   TEAM SHEETS
   - AddMemberSheet    : add a WASCAL staff member to the project
   - RemoveMemberSheet : take someone off. Shows what they own and asks who
                         takes it over, so nothing is left without an owner.
                         Their past updates stay (history stays true).
   - ChangeLeadSheet   : hand the project to a new lead (the old lead stays
                         on the team; remove them afterwards if needed).
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Person, Project } from '@/types/domain';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { Avatar, Button, Field, Notice, Select, Sheet, TextInput } from '@/ui';
import { cx } from '@/lib/cx';
import s from './sheets.module.css';

export function AddMemberSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const { people } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string>('');
  const candidates = people
    .filter((x) => !p.teamIds.includes(x.id) && x.id !== p.leadId)
    .filter((x) => !q || `${x.name} ${x.title} ${x.unit}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('team.addTitle', { code: p.code })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || !pick} onClick={() => go(() => life.addMember(p.id, pick), onClose)}>
            {t('team.add')}
          </Button>
        </>
      }
    >
      <Field label={t('common.search')}>
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.searchPh')} autoFocus />
      </Field>
      <div className={s.radioList} role="radiogroup">
        {candidates.map((x) => (
          <PersonChoice key={x.id} person={x} checked={pick === x.id} onPick={() => setPick(x.id)} />
        ))}
        {!candidates.length && <p className="muted">{t('team.noOne')}</p>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

export function RemoveMemberSheet({ project: p, personId, onClose }: { project: Project; personId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { person, people } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const leaving = person(personId);
  const [to, setTo] = useState(p.leadId === personId ? '' : p.leadId);

  const owned = [
    ...p.deliverables.filter((d) => d.ownerId === personId && d.status !== 'done' && d.status !== 'cancelled').map((d) => `${d.code} ${d.title}`),
    ...p.reports.filter((r) => r.ownerId === personId && r.status !== 'done' && r.status !== 'submitted' && r.status !== 'cancelled').map((r) => r.title),
    ...p.workPackages.filter((w) => w.leadId === personId).map((w) => `${w.code} ${w.title} (${t('team.wpLead')})`),
  ];
  const others = people.filter((x) => x.id !== personId && (p.teamIds.includes(x.id) || x.id === p.leadId));
  const isLead = p.leadId === personId;

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('team.removeTitle', { name: leaving?.name })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={busy || isLead || !to} onClick={() => go(() => life.removeMember(p.id, personId, to), onClose)}>
            {t('team.remove')}
          </Button>
        </>
      }
    >
      {isLead ? (
        <Notice tone="warn" title={t('errors.cannotRemoveLead')}>{t('team.changeLeadFirst')}</Notice>
      ) : (
        <>
          {owned.length ? (
            <Notice tone="warn" title={t('team.owns', { name: leaving?.name, count: owned.length })}>
              <ul className={s.list}>
                {owned.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </Notice>
          ) : (
            <Notice tone="info">{t('team.ownsNothing', { name: leaving?.name })}</Notice>
          )}
          <Field label={t('team.reassignTo')} hint={t('team.reassignHint')}>
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              {others.map((x) => (
                <option key={x.id} value={x.id}>{x.name}{x.id === p.leadId ? ` (${t('project.lead')})` : ''}</option>
              ))}
            </Select>
          </Field>
          <p className={s.note}>{t('team.historyKept')}</p>
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

export function ChangeLeadSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const { people, person } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [pick, setPick] = useState('');
  // team members first, then everyone else
  const sorted = [...people.filter((x) => x.id !== p.leadId)].sort((a, b) => Number(p.teamIds.includes(b.id)) - Number(p.teamIds.includes(a.id)));

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('team.leadTitle', { code: p.code })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || !pick} onClick={() => go(() => life.setLead(p.id, pick), onClose)}>
            {t('team.makeLead')}
          </Button>
        </>
      }
    >
      <p className={s.note}>{t('team.leadNow', { name: person(p.leadId)?.name })}</p>
      <div className={s.radioList} role="radiogroup">
        {sorted.map((x) => (
          <PersonChoice key={x.id} person={x} checked={pick === x.id} onPick={() => setPick(x.id)} onTeam={p.teamIds.includes(x.id)} />
        ))}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

function PersonChoice({ person, checked, onPick, onTeam }: { person: Person; checked: boolean; onPick: () => void; onTeam?: boolean }) {
  const { t } = useTranslation();
  return (
    <label className={cx(s.radio, checked && s.radioOn)}>
      <input type="radio" name="person" checked={checked} onChange={onPick} />
      <b className={s.person}>
        <Avatar person={person} size={24} /> {person.name}
      </b>
      <span>
        {person.title} · {person.unit}
        {onTeam ? ` · ${t('team.onTeam')}` : ''}
      </span>
    </label>
  );
}

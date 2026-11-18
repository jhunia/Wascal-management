/* ==========================================================================
   PROJECT REQUESTS  (/requests)
   Anyone (IT, comms, researchers…) can REQUEST a project: what it is, why,
   suggested programme / lead / countries / start. They can't set funders,
   budget or plan.
   Executives and programme heads REVIEW requests:
     Approve → opens the New project wizard pre-filled; creating the project
               marks the request approved and links it
     Decline → with a note the requester can read
   ========================================================================== */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle, Lightbulb, Plus, X } from '@phosphor-icons/react';
import type { CountryCode, ProjectRequest } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useBusy, useLifecycle, useLookup, useRequests } from '@/api/hooks';
import { countries } from '@/lib/countries';
import { usePrefs } from '@/settings/PrefsContext';
import { formatDate } from '@/lib/dates';
import { Avatar, Button, Card, ChipPicker, EmptyState, Field, Notice, PageHeader, Segmented, Select, Sheet, SkeletonRows, TextArea, TextInput } from '@/ui';
import { cx } from '@/lib/cx';
import s from './RequestsPage.module.css';

type View = 'pending' | 'decided';

export function RequestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, isLoading } = useRequests();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>('pending');
  const [declining, setDeclining] = useState<ProjectRequest | null>(null);
  const reviewer = user!.can.reviewRequests;
  const formOpen = params.get('new') === '1';

  const all = data ?? [];
  const list = all.filter((r) => (view === 'pending' ? r.status === 'pending' : r.status !== 'pending'));

  return (
    <>
      <PageHeader
        eyebrow={t('nav.requests')}
        title={t('requests.title')}
        lede={reviewer ? t('requests.ledeReviewer') : t('requests.lede')}
        actions={
          <Button variant="accent" icon={<Plus size={18} weight="bold" />} onClick={() => setParams({ new: '1' })}>
            {t('requests.new')}
          </Button>
        }
      />

      <div className={s.bar}>
        <Segmented<View>
          label={t('requests.view')}
          value={view}
          onChange={setView}
          options={[
            { value: 'pending', label: t('requests.pending'), count: all.filter((r) => r.status === 'pending').length },
            { value: 'decided', label: t('requests.decided'), count: all.filter((r) => r.status !== 'pending').length },
          ]}
        />
      </div>

      {isLoading ? (
        <Card flush>
          <SkeletonRows rows={4} />
        </Card>
      ) : !list.length ? (
        <Card>
          <EmptyState icon={<Lightbulb size={40} />} title={view === 'pending' ? t('requests.nonePending') : t('requests.noneDecided')}>
            {!reviewer && t('requests.noneHint')}
          </EmptyState>
        </Card>
      ) : (
        <div className={s.list}>
          {list.map((r) => (
            <RequestCard key={r.id} request={r} reviewer={reviewer} onDecline={() => setDeclining(r)} />
          ))}
        </div>
      )}

      {formOpen && <NewRequestSheet onClose={() => setParams({})} />}
      {declining && <DeclineSheet request={declining} onClose={() => setDeclining(null)} />}
    </>
  );
}

function RequestCard({ request: r, reviewer, onDecline }: { request: ProjectRequest; reviewer: boolean; onDecline: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person, programme } = useLookup();
  const { prefs } = usePrefs();
  const navigate = useNavigate();
  const life = useLifecycle();
  const { busy, go } = useBusy();
  const mine = r.requestedBy === user!.id;

  return (
    <Card>
      <div className={s.head}>
        <div>
          <span className={cx(s.status, s[r.status])}>{t(`requests.status.${r.status}`)}</span>
          <h3 className={s.title}>{r.title}</h3>
          <p className={s.by}>
            <Avatar person={person(r.requestedBy)} size={20} /> {person(r.requestedBy)?.name} · {formatDate(r.createdAt.slice(0, 10))}
          </p>
        </div>
        <div className={s.actions}>
          {r.status === 'pending' && reviewer && (
            <>
              <Button variant="accent" icon={<CheckCircle size={18} weight="fill" />} onClick={() => navigate(`/projects/new?request=${r.id}`)}>
                {t('requests.approve')}
              </Button>
              <Button icon={<X size={16} />} onClick={onDecline}>
                {t('requests.decline')}
              </Button>
            </>
          )}
          {r.status === 'pending' && mine && !reviewer && (
            <Button variant="ghost" disabled={busy} onClick={() => confirm(t('requests.withdrawConfirm')) && go(() => life.withdrawRequest(r.id))}>
              {t('requests.withdraw')}
            </Button>
          )}
          {r.projectId && <Link to={`/projects/${r.projectId}`}>{t('requests.openProject')}</Link>}
        </div>
      </div>
      <p className={s.desc}>{r.description}</p>
      {r.reason && (
        <p className={s.reason}>
          <b>{t('requests.reason')}:</b> {r.reason}
        </p>
      )}
      <dl className={s.facts}>
        {r.programmeId && (
          <>
            <dt>{t('project.programme')}</dt>
            <dd>{programme(r.programmeId)?.short}</dd>
          </>
        )}
        {r.proposedLeadId && (
          <>
            <dt>{t('requests.proposedLead')}</dt>
            <dd>{person(r.proposedLeadId)?.name}</dd>
          </>
        )}
        {r.countries.length > 0 && (
          <>
            <dt>{t('project.countries')}</dt>
            <dd>{r.countries.map((c) => countries[c as CountryCode]?.[prefs.language] ?? c).join(', ')}</dd>
          </>
        )}
        {r.expectedStart && (
          <>
            <dt>{t('requests.expectedStart')}</dt>
            <dd>{formatDate(r.expectedStart)}</dd>
          </>
        )}
      </dl>
      {r.status !== 'pending' && (
        <Notice tone={r.status === 'approved' ? 'ok' : 'warn'} title={t(`requests.decidedBy`, { name: person(r.decidedBy ?? '')?.name, date: r.decidedAt ? formatDate(r.decidedAt.slice(0, 10)) : '' })}>
          {r.decisionNote}
        </Notice>
      )}
    </Card>
  );
}

function NewRequestSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { programmes, people } = useLookup();
  const { prefs } = usePrefs();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [ctry, setCtry] = useState<CountryCode[]>([]);
  const [start, setStart] = useState('');
  const valid = title.trim().length >= 3 && description.trim().length >= 10;

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('requests.new')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={busy || !valid}
            onClick={() => go(() => life.createRequest({ title, description, reason, programmeId: programmeId || undefined, proposedLeadId: leadId || undefined, countries: ctry, expectedStart: start || undefined }), onClose)}
          >
            {t('requests.send')}
          </Button>
        </>
      }
    >
      <Notice tone="info">{t('requests.formNote')}</Notice>
      <div style={{ height: 16 }} />
      <Field label={t('requests.whatTitle')}>
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </Field>
      <Field label={t('requests.whatDesc')} hint={t('requests.whatDescHint')}>
        <TextArea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label={t('requests.why')} hint={t('common.optional')}>
        <TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Field label={t('project.programme')} hint={t('common.optional')}>
        <Select value={programmeId} onChange={(e) => setProgrammeId(e.target.value)}>
          <option value="">{t('requests.notSure')}</option>
          {programmes.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('requests.proposedLead')} hint={t('common.optional')}>
        <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
          <option value="">{t('requests.notSure')}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('project.countries')} hint={t('common.optional')}>
        <ChipPicker label={t('project.countries')} value={ctry} onChange={setCtry} options={(Object.keys(countries) as CountryCode[]).map((c) => ({ value: c, label: countries[c][prefs.language] }))} />
      </Field>
      <Field label={t('requests.expectedStart')} hint={t('common.optional')}>
        <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

function DeclineSheet({ request, onClose }: { request: ProjectRequest; onClose: () => void }) {
  const { t } = useTranslation();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [note, setNote] = useState('');
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('requests.declineTitle', { title: request.title })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={busy || note.trim().length < 3} onClick={() => go(() => life.declineRequest(request.id, note), onClose)}>
            {t('requests.decline')}
          </Button>
        </>
      }
    >
      <Field label={t('requests.declineWhy')} hint={t('requests.declineHint')}>
        <TextArea rows={4} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

/* ==========================================================================
   ITEM SHEET: everything about one deliverable / milestone / funder report.
     • Status flow  : Start → Mark done (no sign-off step: whoever is responsible closes it)
                      Funder reports: … → Mark as submitted to funder
                      Mark blocked / unblock · Cancel item / restore
     • Due date     : "Change due date" keeps the original date + reason + who approved
     • Evidence     : links to the delivered file (SharePoint / OneDrive / web)
     • Edit details : title, type, work package, owner, milestone flag
     • Delete       : only for mistakes; cancelling keeps it in history
     • History      : every change to this item
   • Project link : "Part of PV2H · … — Open project" takes you to the whole project
   Also used to ADD a new item (target has `itemType` instead of `itemId`).
   Who sees which buttons: src/lib/permissions.ts (answers from the server).
   There are no approval chains (see server/src/access.ts): the owner or a
   project manager marks work done. Funder reports: the owner marks them
   "submitted", a manager marks them done once the funder accepts.
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowCounterClockwise,
  ArrowRight,
  FolderOpen,
  CalendarPlus,
  CheckCircle,
  LinkSimple,
  NotePencil,
  PencilSimple,
  Play,
  Prohibit,
  SealCheck,
  Trash,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import type { Deliverable, DeliverableType, ItemStatus, Project, ReportObligation } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { useActivity, useBusy, useLifecycle, useLookup, useProject } from '@/api/hooks';
import { canWorkOnItem } from '@/lib/permissions';
import { formatDate, formatShort, relativeDue, toISO, today } from '@/lib/dates';
import { originalDue } from '@/lib/health';
import { useComposer } from '@/layout/Composer';
import type { ItemTarget } from '@/layout/ItemPanel';
import { Avatar, Button, DueChip, Field, Notice, ProgressBar, Select, Sheet, SkeletonRows, StatusPill, Tag, TextArea, TextInput } from '@/ui';
import { HistoryList } from './HistoryList';
import s from './sheets.module.css';

const TYPES: DeliverableType[] = ['report', 'dataset', 'model', 'policy_brief', 'publication', 'workshop', 'training', 'software', 'other'];
const REPORT_KINDS: ReportObligation['kind'][] = ['technical', 'financial', 'final'];

type Mode = 'view' | 'edit' | 'extend' | 'ask' | 'decline' | 'reopen' | 'delete';

export function ItemSheet({ target, onClose }: { target: ItemTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: project, isLoading } = useProject(target.projectId);

  if (isLoading || !project) {
    return (
      <Sheet open onClose={onClose} title={t('common.loading')}>
        <SkeletonRows rows={6} />
      </Sheet>
    );
  }
  if ('itemType' in target) {
    return <ItemForm project={project} itemType={target.itemType} defaultWp={target.workPackageId} onClose={onClose} />;
  }
  const d = project.deliverables.find((x) => x.id === target.itemId);
  const r = project.reports.find((x) => x.id === target.itemId);
  if (!d && !r) {
    return (
      <Sheet open onClose={onClose} title={t('errors.itemNotFound')}>
        <p className="muted">{t('errors.itemNotFound')}</p>
      </Sheet>
    );
  }
  return <ItemView project={project} deliverable={d} report={r} onClose={onClose} />;
}

// ---------------------------------------------------------------------------
// View + actions on an existing item
// ---------------------------------------------------------------------------
function ItemView({ project: p, deliverable: d, report: r, onClose }: { project: Project; deliverable?: Deliverable; report?: ReportObligation; onClose: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { person } = useLookup();
  const life = useLifecycle();
  const { openComposer } = useComposer();
  const { busy, error, go } = useBusy();
  const { data: history } = useActivity(p.id);
  const [mode, setMode] = useState<Mode>('view');

  const item = (d ?? r)!;
  const isReport = !d;
  const code = d ? d.code : t(`reportKind.${r!.kind}`);
  const title = item.title;
  const manage = p.can.manage;
  const update = p.can.update; // monthly updating (managers + secretaries of the directors)
  const work = canWorkOnItem(user!, p, item.ownerId);
  const open = item.status === 'not_started' || item.status === 'in_progress' || item.status === 'blocked';
  const wp = d ? p.workPackages.find((w) => w.id === d.workPackageId) : undefined;

  // inputs for the inline forms
  const [newDue, setNewDue] = useState(item.due);
  const [reason, setReason] = useState('');
  const [funderRef, setFunderRef] = useState('');
  const [evLabel, setEvLabel] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [declineNote, setDeclineNote] = useState('');
  const ask = item.dueRequest; // open request to move the due date, if any
  const canAsk = open && work && !manage && item.ownerId === user!.id && !ask;
  // Reopen (marked done by mistake): deliverables / submitted reports → owner or manager;
  // reports the funder accepted → manager only. Same rule as the server.
  const canReopen = (item.status === 'done' || item.status === 'submitted') && (isReport && item.status === 'done' ? update : work);
  const [reopenWhy, setReopenWhy] = useState('');

  const status = (st: ItemStatus, n?: string) => go(() => life.setItemStatus(p.id, item.id, st, n));

  if (mode === 'edit') return <ItemForm project={p} existing={{ deliverable: d, report: r }} onClose={() => setMode('view')} />;

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <span className={s.sheetTitle}>
          <span className={s.code}>{code}</span> {title}
        </span>
      }
    >
      {/* ---- summary ---- */}
      <div className={s.summary}>
        <StatusPill status={item.status} />
        <DueChip due={item.due} done={!open} />
        {d?.isMilestone && <Tag>◆ {t('kind.milestone')}</Tag>}
      </div>

      {/* ---- which project, with a way to open the whole project ---- */}
      <Link to={`/projects/${p.id}`} className={s.projectLink} onClick={onClose}>
        <FolderOpen size={20} className={s.projectIcon} />
        <span className={s.projectName}>
          <small>{t('item.partOf')}</small>
          <b>
            {p.code} · {p.title}
          </b>
        </span>
        <span className={s.projectGo}>
          {t('item.openProject')} <ArrowRight size={14} weight="bold" />
        </span>
      </Link>

      <dl className={s.facts}>
        <dt>{t('item.owner')}</dt>
        <dd className={s.person}>
          <Avatar person={person(item.ownerId)} size={22} /> {person(item.ownerId)?.name}
        </dd>
        <dt>{t('item.due')}</dt>
        <dd>
          {formatDate(item.due)} <span className="muted">· {relativeDue(item.due)}</span>
          {item.extensions?.length ? (
            <div className={s.orig}>{t('item.originallyDue', { date: formatDate(originalDue(item)), n: item.extensions.length })}</div>
          ) : null}
        </dd>
        {wp && (
          <>
            <dt>{t('item.workPackage')}</dt>
            <dd>{wp.code} · {wp.title}</dd>
          </>
        )}
        {d && (
          <>
            <dt>{t('item.type')}</dt>
            <dd>{t(`dtype.${d.type}`)}</dd>
            <dt>{t('project.progress')}</dt>
            <dd><ProgressBar value={d.progress} /></dd>
          </>
        )}
        {r?.submittedOn && (
          <>
            <dt>{t('item.submittedOn')}</dt>
            <dd>{formatDate(r.submittedOn)}</dd>
          </>
        )}
      </dl>

      {/* ---- status messages ---- */}
      {item.status === 'blocked' && <Notice tone="danger" title={t('item.blockedTitle')}>{t('item.blockedHint')}</Notice>}
      {item.status === 'cancelled' && <Notice tone="warn" title={t('item.cancelledTitle')}>{t('item.cancelledHint')}</Notice>}
      {!work && <Notice tone="info">{t('item.readOnly')}</Notice>}

      {/* ---- open request to move the due date ---- */}
      {ask && mode !== 'decline' && (
        <Notice tone="warn" title={t('dueRequest.title', { date: formatDate(ask.to) })}>
          {t('dueRequest.body', { name: person(ask.byId)?.name ?? '', date: formatShort(ask.at.slice(0, 10)), reason: ask.reason })}{' '}
          {!manage && t('dueRequest.waiting')}
          {manage && (
            <span className={s.reqActions}>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => go(() => life.answerDueRequest(p.id, ask.id, true))}>
                {t('dueRequest.approve')}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode('decline')}>
                {t('dueRequest.decline')}
              </Button>
            </span>
          )}
        </Notice>
      )}
      {ask && mode === 'decline' && (
        <div className={s.inline}>
          <Field label={t('dueRequest.declineWhy')} hint={t('dueRequest.declineHint')}>
            <TextArea rows={2} value={declineNote} onChange={(e) => setDeclineNote(e.target.value)} />
          </Field>
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setMode('view')}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={busy} onClick={() => go(() => life.answerDueRequest(p.id, ask.id, false, declineNote.trim()), () => setMode('view'))}>
              {t('dueRequest.decline')}
            </Button>
          </div>
        </div>
      )}

      {/* ---- main actions ---- */}
      {mode === 'view' && (work || manage) && (
        <div className={s.actions}>
          {item.status === 'not_started' && work && (
            <Button variant="primary" icon={<Play size={16} weight="fill" />} disabled={busy} onClick={() => status('in_progress')}>
              {t('item.start')}
            </Button>
          )}
          {(item.status === 'in_progress' || item.status === 'not_started') && work && !isReport && (
            <Button variant="accent" icon={<CheckCircle size={18} weight="fill" />} disabled={busy} onClick={() => status('done')}>
              {t('item.markDone')}
            </Button>
          )}
          {open && item.status !== 'blocked' && work && isReport && (
            <Button variant="accent" icon={<CheckCircle size={18} weight="fill" />} disabled={busy} onClick={() => status('submitted')}>
              {t('item.markSubmitted')}
            </Button>
          )}
          {item.status === 'submitted' && update && (
            <Button icon={<SealCheck size={18} />} disabled={busy} onClick={() => status('done')}>
              {t('item.acceptedByFunder')}
            </Button>
          )}
          {item.status === 'blocked' && work && (
            <Button icon={<Play size={16} />} disabled={busy} onClick={() => status('in_progress')}>
              {t('item.unblock')}
            </Button>
          )}
          {(item.status === 'not_started' || item.status === 'in_progress') && work && (
            <Button variant="ghost" icon={<WarningOctagon size={16} />} disabled={busy} onClick={() => status('blocked')}>
              {t('item.block')}
            </Button>
          )}
          {canAsk && (
            <Button variant="ghost" icon={<CalendarPlus size={16} />} onClick={() => setMode('ask')}>
              {t('dueRequest.ask')}
            </Button>
          )}
          {open && work && d && (
            <Button
              variant="ghost"
              icon={<NotePencil size={16} />}
              onClick={() => {
                onClose();
                openComposer({ projectId: p.id, deliverableId: d.id });
              }}
            >
              {t('updates.post')}
            </Button>
          )}
        </div>
      )}

      {/* ---- change due date ---- */}
      {mode === 'extend' && (
        <div className={s.inline}>
          <div className={s.grid2}>
            <Field label={t('item.currentDue')}>
              <TextInput value={formatDate(item.due)} disabled />
            </Field>
            <Field label={t('item.newDue')}>
              <TextInput type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            </Field>
          </div>
          <Field label={t('item.extendWhy')} hint={t('item.extendHint')}>
            <TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('item.extendPh')} />
          </Field>
          {isReport && (
            <Field label={t('item.funderRef')} hint={t('item.funderRefHint')}>
              <TextInput value={funderRef} onChange={(e) => setFunderRef(e.target.value)} placeholder={t('item.funderRefPh')} />
            </Field>
          )}
          {newDue > p.end && <Notice tone="warn">{t('item.afterEnd')}</Notice>}
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setMode('view')}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={busy || newDue === item.due || reason.trim().length < 3} onClick={() => go(() => life.extendDeadline(p.id, item.id, newDue, reason, funderRef), () => setMode('view'))}>
              {t('item.saveDue')}
            </Button>
          </div>
        </div>
      )}

      {/* ---- reopen a finished item ---- */}
      {mode === 'view' && canReopen && (
        <div className={s.actions}>
          <Button variant="ghost" icon={<ArrowCounterClockwise size={16} />} onClick={() => setMode('reopen')}>
            {isReport && item.status === 'submitted' ? t('reopen.undoSubmitted') : t('reopen.button')}
          </Button>
        </div>
      )}
      {mode === 'reopen' && (
        <div className={s.inline}>
          <p className={s.note}>{t('reopen.explain')}</p>
          <Field label={t('reopen.why')}>
            <TextInput value={reopenWhy} maxLength={300} onChange={(e) => setReopenWhy(e.target.value)} placeholder={t('reopen.whyPh')} />
          </Field>
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setMode('view')}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={busy} onClick={() => go(() => life.setItemStatus(p.id, item.id, 'in_progress', reopenWhy.trim()), () => setMode('view'))}>
              {t('reopen.confirmButton')}
            </Button>
          </div>
        </div>
      )}

      {/* ---- ask to move the due date (owners who aren't managers) ---- */}
      {mode === 'ask' && (
        <div className={s.inline}>
          <div className={s.grid2}>
            <Field label={t('item.currentDue')}>
              <TextInput value={formatDate(item.due)} disabled />
            </Field>
            <Field label={t('item.newDue')}>
              <TextInput type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            </Field>
          </div>
          <Field label={t('item.extendWhy')}>
            <TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('dueRequest.reasonPh')} />
          </Field>
          <Notice tone="info">{isReport ? t('dueRequest.hintReport') : t('dueRequest.hint')}</Notice>
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setMode('view')}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={busy || newDue === item.due || reason.trim().length < 3} onClick={() => go(() => life.requestDue(p.id, item.id, newDue, reason.trim()), () => setMode('view'))}>
              {t('dueRequest.send')}
            </Button>
          </div>
        </div>
      )}

      {/* ---- delete ---- */}
      {mode === 'delete' && (
        <div className={s.inline}>
          <Notice tone="danger" title={t('item.deleteTitle')}>{t('item.deleteHint')}</Notice>
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setMode('view')}>{t('common.cancel')}</Button>
            {item.status !== 'cancelled' && (
              <Button disabled={busy} onClick={() => go(() => life.setItemStatus(p.id, item.id, 'cancelled'), () => setMode('view'))}>
                {t('item.cancelInstead')}
              </Button>
            )}
            <Button variant="danger" disabled={busy} onClick={() => go(() => life.deleteItem(p.id, item.id), onClose)}>
              {t('item.deleteForever')}
            </Button>
          </div>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}

      {/* ---- extension history ---- */}
      {item.extensions?.length ? (
        <section className={s.section}>
          <h3 className={s.h3}>{t('item.extensions')}</h3>
          <ul className={s.list}>
            {item.extensions.map((x, i) => (
              <li key={i}>
                <b>{formatDate(x.from)} → {formatDate(x.to)}</b>
                <span>{x.reason}</span>
                <small className="muted">
                  {t('item.approvedBy', { name: person(x.approvedBy)?.name, date: formatDate(x.date) })}
                  {x.funderRef ? ` · ${t('item.funderRef')}: ${x.funderRef}` : ''}
                </small>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ---- evidence ---- */}
      <section className={s.section}>
        <h3 className={s.h3}>{t('item.evidence')}</h3>
        {item.evidence?.length ? (
          <ul className={s.list}>
            {item.evidence.map((e) => (
              <li key={e.id} className={s.evRow}>
                <LinkSimple size={16} />
                <a href={e.url} target="_blank" rel="noreferrer noopener">{e.label}</a>
                <small className="muted">{person(e.addedBy)?.name} · {formatDate(e.date)}</small>
                {(e.addedBy === user!.id || update) && (
                  <button className={s.x} aria-label={t('common.remove')} onClick={() => go(() => life.removeEvidence(p.id, item.id, e.id))}>
                    <X size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{t('item.noEvidence')}</p>
        )}
        {work && (
          <div className={s.evForm}>
            <TextInput placeholder={t('item.evLabel')} value={evLabel} onChange={(e) => setEvLabel(e.target.value)} aria-label={t('item.evLabel')} />
            <TextInput placeholder="https://wascal.sharepoint.com/…" value={evUrl} onChange={(e) => setEvUrl(e.target.value)} aria-label={t('item.evUrl')} />
            <Button
              size="sm"
              disabled={busy || !evUrl.trim()}
              onClick={() =>
                go(() => life.addEvidence(p.id, item.id, { label: evLabel, url: evUrl }), () => {
                  setEvLabel('');
                  setEvUrl('');
                })
              }
            >
              {t('item.addEvidence')}
            </Button>
          </div>
        )}
      </section>

      {/* ---- manager tools ---- */}
      {manage && mode === 'view' && (
        <section className={s.section}>
          <h3 className={s.h3}>{t('item.manage')}</h3>
          <div className={s.actions}>
            <Button size="sm" icon={<CalendarPlus size={16} />} onClick={() => setMode('extend')}>{t('item.changeDue')}</Button>
            <Button size="sm" icon={<PencilSimple size={16} />} onClick={() => setMode('edit')}>{t('item.editDetails')}</Button>
            {item.status === 'cancelled' ? (
              <Button size="sm" icon={<ArrowCounterClockwise size={16} />} disabled={busy} onClick={() => status('not_started')}>{t('item.restore')}</Button>
            ) : (
              <Button size="sm" variant="ghost" icon={<Prohibit size={16} />} disabled={busy} onClick={() => status('cancelled')}>{t('item.cancelItem')}</Button>
            )}
            {p.can.deleteItems && (
              <Button size="sm" variant="ghost" icon={<Trash size={16} />} onClick={() => setMode('delete')}>{t('common.delete')}</Button>
            )}
          </div>
        </section>
      )}

      {/* ---- history ---- */}
      <section className={s.section}>
        <h3 className={s.h3}>{t('item.history')}</h3>
        <HistoryList entries={(history ?? []).filter((h) => h.itemId === item.id)} compact />
      </section>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Add / edit form
// ---------------------------------------------------------------------------
function ItemForm({
  project: p,
  itemType,
  defaultWp,
  existing,
  onClose,
}: {
  project: Project;
  itemType?: 'deliverable' | 'report';
  defaultWp?: string;
  existing?: { deliverable?: Deliverable; report?: ReportObligation };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { people } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const ed = existing?.deliverable;
  const er = existing?.report;
  const type: 'deliverable' | 'report' = itemType ?? (er ? 'report' : 'deliverable');
  const isNew = !existing;

  const nextCode = `D${p.deliverables.length + 1}`;
  const [code, setCode] = useState(ed?.code ?? nextCode);
  const [title, setTitle] = useState(ed?.title ?? er?.title ?? '');
  const [dtype, setDtype] = useState<DeliverableType>(ed?.type ?? 'report');
  const [wpId, setWpId] = useState(ed?.workPackageId ?? defaultWp ?? p.workPackages[0]?.id ?? '');
  const [ownerId, setOwnerId] = useState(ed?.ownerId ?? er?.ownerId ?? p.leadId);
  const [due, setDue] = useState(ed?.due ?? er?.due ?? toISO(today()));
  const [milestone, setMilestone] = useState(ed?.isMilestone ?? false);
  const [kind, setKind] = useState<ReportObligation['kind']>(er?.kind ?? 'technical');

  const team = people.filter((x) => p.teamIds.includes(x.id) || x.id === p.leadId || (type === 'report' && x.role === 'finance'));
  const valid = title.trim().length > 1 && (type === 'report' || (code.trim() && wpId));

  const save = () =>
    go(
      () =>
        life.saveItem(
          p.id,
          type === 'deliverable'
            ? { itemType: 'deliverable', code: code.trim(), title: title.trim(), type: dtype, workPackageId: wpId, ownerId, due, isMilestone: milestone }
            : { itemType: 'report', title: title.trim(), kind, ownerId, due },
          ed?.id ?? er?.id,
        ),
      onClose,
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? t(type === 'report' ? 'item.newReport' : 'item.newDeliverable') : t('item.editDetails')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || !valid} onClick={save}>
            {busy ? t('common.saving') : isNew ? t('common.add') : t('common.save')}
          </Button>
        </>
      }
    >
      {type === 'deliverable' ? (
        <>
          {!p.workPackages.length && <Notice tone="warn">{t('item.needWp')}</Notice>}
          <div className={s.grid2}>
            <Field label={t('newProject.code')}>
              <TextInput value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
            <Field label={t('item.workPackage')}>
              <Select value={wpId} onChange={(e) => setWpId(e.target.value)}>
                {p.workPackages.map((w) => (
                  <option key={w.id} value={w.id}>{w.code} · {w.title}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={t('newProject.titleField')}>
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </Field>
          <div className={s.grid2}>
            <Field label={t('item.type')}>
              <Select value={dtype} onChange={(e) => setDtype(e.target.value as DeliverableType)}>
                {TYPES.map((x) => (
                  <option key={x} value={x}>{t(`dtype.${x}`)}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('item.owner')}>
              <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                {team.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <label className={s.checkRow}>
            <input type="checkbox" checked={milestone} onChange={(e) => setMilestone(e.target.checked)} />
            <span>{t('item.isMilestone')}</span>
          </label>
        </>
      ) : (
        <>
          <Field label={t('newProject.titleField')}>
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder={t('item.reportPh')} />
          </Field>
          <div className={s.grid2}>
            <Field label={t('item.type')}>
              <Select value={kind} onChange={(e) => setKind(e.target.value as ReportObligation['kind'])}>
                {REPORT_KINDS.map((k) => (
                  <option key={k} value={k}>{t(`reportKind.${k}`)}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('item.owner')}>
              <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                {team.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </Select>
            </Field>
          </div>
        </>
      )}
      {isNew ? (
        <Field label={t('item.due')}>
          <TextInput type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      ) : (
        <p className={s.note}>{t('item.dueEditNote')}</p>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

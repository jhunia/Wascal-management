/* ==========================================================================
   WORK PACKAGE SHEET: add, edit or delete a work package.
   Deleting asks what happens to its deliverables: move them to another
   work package, or mark them cancelled (kept in history).
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project, WorkPackage } from '@/types/domain';
import { useBusy, useLifecycle, useLookup } from '@/api/hooks';
import { Button, Field, Notice, Select, Sheet, TextInput } from '@/ui';
import s from './sheets.module.css';

export function WorkPackageSheet({ project: p, wp, onClose }: { project: Project; wp?: WorkPackage; onClose: () => void }) {
  const { t } = useTranslation();
  const { people } = useLookup();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [code, setCode] = useState(wp?.code ?? `WP${p.workPackages.length + 1}`);
  const [title, setTitle] = useState(wp?.title ?? '');
  const [leadId, setLeadId] = useState(wp?.leadId ?? p.leadId);
  const [start, setStart] = useState(wp?.start ?? p.start);
  const [end, setEnd] = useState(wp?.end ?? p.end);
  const [deleting, setDeleting] = useState(false);
  const others = p.workPackages.filter((w) => w.id !== wp?.id);
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? '');
  const items = wp ? p.deliverables.filter((d) => d.workPackageId === wp.id && d.status !== 'cancelled') : [];
  const team = people.filter((x) => p.teamIds.includes(x.id) || x.id === p.leadId);
  const valid = code.trim() && title.trim() && end > start;

  return (
    <Sheet
      open
      onClose={onClose}
      title={wp ? t('wp.editTitle', { code: wp.code }) : t('wp.newTitle')}
      footer={
        deleting ? undefined : (
          <>
            <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={busy || !valid} onClick={() => go(() => life.saveWorkPackage(p.id, { id: wp?.id, code: code.trim(), title: title.trim(), leadId, start, end }), onClose)}>
              {busy ? t('common.saving') : wp ? t('common.save') : t('common.add')}
            </Button>
          </>
        )
      }
    >
      {!deleting ? (
        <>
          <div className={s.grid2}>
            <Field label={t('newProject.code')}>
              <TextInput value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
            <Field label={t('project.lead')}>
              <Select value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                {team.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={t('newProject.titleField')}>
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </Field>
          <div className={s.grid2}>
            <Field label={t('newProject.start')}>
              <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('newProject.end')} error={end <= start ? t('errors.endBeforeStart') : undefined}>
              <TextInput type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          {wp && (
            <div className={s.section}>
              <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>{t('wp.delete')}</Button>
            </div>
          )}
        </>
      ) : (
        <div className={s.inline}>
          <Notice tone="danger" title={t('wp.deleteTitle', { code: wp!.code })}>
            {items.length ? t('wp.hasItems', { count: items.length }) : t('wp.noItems')}
          </Notice>
          {items.length > 0 && (
            <Field label={t('wp.whatItems')}>
              <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                {others.map((w) => (
                  <option key={w.id} value={w.id}>{t('wp.moveTo', { code: w.code, title: w.title })}</option>
                ))}
                <option value="">{t('wp.cancelItems')}</option>
              </Select>
            </Field>
          )}
          <div className={s.row}>
            <Button variant="ghost" onClick={() => setDeleting(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" disabled={busy} onClick={() => go(() => life.deleteWorkPackage(p.id, wp!.id, moveTo), onClose)}>
              {t('wp.delete')}
            </Button>
          </div>
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

/* ==========================================================================
   IMPORT PAST PROJECTS from a spreadsheet (CSV).
     1. Download the template (columns in csv.ts → TEMPLATE_COLUMNS)
     2. Fill it in Excel, "Save as → CSV UTF-8"
     3. Choose the file: the server checks every row (nothing saved yet) and
        we show a preview with problems per row
     4. "Import N projects": saves all of them, only if no row has an error
   Checks happen on the server (server/src/routes/archive.ts → check()).
   ========================================================================== */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle, DownloadSimple, WarningCircle } from '@phosphor-icons/react';
import { useBusy, useLifecycle } from '@/api/hooks';
import type { ImportResult } from '@/api/endpoints';
import { Button, Notice, Sheet } from '@/ui';
import { download, parseCsv, TEMPLATE_COLUMNS, TEMPLATE_EXAMPLE, toCsv } from './csv';
import s from '@/features/projects/sheets/sheets.module.css';
import x from './ImportSheet.module.css';

export function ImportSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const life = useLifecycle();
  const { busy, error, go } = useBusy();
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [file, setFile] = useState('');
  const [check, setCheck] = useState<ImportResult | null>(null);
  const [done, setDone] = useState(0);

  const pick = async (f?: File) => {
    if (!f) return;
    const parsed = parseCsv(await f.text());
    setFile(f.name);
    setRows(parsed);
    setCheck(null);
    if (parsed.length) go(async () => setCheck(await life.importPastProjects(parsed, false)));
  };

  // "codeTaken" → translated; "countryUnknown:XX" → translated with the detail
  const say = (code: string) => {
    const [k, detail] = code.split(':');
    return t(`past.problem.${k}`, { detail, defaultValue: code });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('past.importTitle')}
      footer={
        done ? (
          <Button variant="primary" onClick={onClose}>{t('common.close')}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              disabled={busy || !check || check.errors > 0}
              onClick={() => go(async () => setDone((await life.importPastProjects(rows, true)).imported))}
            >
              {t('past.importN', { count: rows.length })}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <Notice tone="ok" title={t('past.importedTitle', { count: done })}>{t('past.importedBody')}</Notice>
      ) : (
        <>
          <ol className={x.steps}>
            <li>
              {t('past.step1')}{' '}
              <Button size="sm" icon={<DownloadSimple size={14} />} onClick={() => download('past-projects-template.csv', toCsv([TEMPLATE_EXAMPLE], [...TEMPLATE_COLUMNS]))}>
                {t('past.template')}
              </Button>
            </li>
            <li>{t('past.step2')}</li>
            <li>
              {t('past.step3')}
              <input className={x.file} type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0])} />
            </li>
          </ol>
          <details className={x.help}>
            <summary>{t('past.columnsHelp')}</summary>
            <p>{t('past.columnsText')}</p>
          </details>

          {file && !rows.length && <Notice tone="warn">{t('past.emptyFile')}</Notice>}
          {check && (
            <>
              {check.errors ? (
                <Notice tone="danger">{t('past.hasErrors', { count: check.errors })}</Notice>
              ) : (
                <Notice tone="ok">{t('past.allGood', { count: check.rows.length })}</Notice>
              )}
              <ul className={x.preview}>
                {check.rows.map((r) => (
                  <li key={r.n} data-bad={r.errors.length > 0 || undefined}>
                    <span className={x.n}>{r.n}</span>
                    {r.errors.length ? <WarningCircle size={16} className={x.bad} /> : <CheckCircle size={16} className={x.ok} />}
                    <span>
                      <b>{r.title || t('past.noTitle')}</b>
                      {[...r.errors, ...r.warnings].map((c) => (
                        <small key={c} className={c.startsWith('newFunder') ? x.warn : x.err}>{say(c)}</small>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {busy && <p className={s.note}>{t('past.checking')}</p>}
      {error && <Notice tone="danger">{error}</Notice>}
    </Sheet>
  );
}

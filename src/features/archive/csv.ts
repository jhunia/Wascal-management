/* ==========================================================================
   CSV helpers for the Past projects page (no library needed).
     parseCsv(text)   → rows of { column: value }. Works with Excel's
                        "CSV UTF-8" in English (commas) and French (semicolons).
     toCsv(rows)      → text with a BOM so Excel opens accents correctly.
     download(name, text)
   The template's columns are TEMPLATE_COLUMNS: the server reads the same
   names (server/src/routes/archive.ts → check()).
   ========================================================================== */
export const TEMPLATE_COLUMNS = [
  'code', 'title', 'summary', 'programme', 'funders', 'start', 'end', 'budgetEUR',
  'countries', 'partners', 'leadName', 'results', 'finalReportUrl', 'confidential',
  'role', 'wascalShareEUR', 'grantNumber', 'kind',
] as const;

export const TEMPLATE_EXAMPLE: Record<(typeof TEMPLATE_COLUMNS)[number], string> = {
  code: 'CR-2015',
  title: 'Example: Core research on land use and rainfall',
  summary: 'One or two sentences on what the project did.',
  programme: 'Land Use',
  funders: 'BMFTR; GIZ',
  start: '2015',
  end: '2018-06-30',
  budgetEUR: '1250000',
  countries: 'BF; GH',
  partners: 'University of Bonn; KNUST',
  leadName: 'Dr. Jane Example',
  results: 'Main results, in a sentence or two.',
  finalReportUrl: 'https://wascal.sharepoint.com/sites/archive/report.pdf',
  confidential: 'no',
  role: 'partner',
  wascalShareEUR: '400000',
  grantNumber: 'BMBF 01LG1501C',
  kind: 'research',
};

export function parseCsv(text: string): Record<string, string>[] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  // match headers to template names, ignoring case and spaces
  const names = head.map((h) => {
    const k = h.trim().toLowerCase().replace(/[\s_]/g, '');
    return TEMPLATE_COLUMNS.find((c) => c.toLowerCase() === k) ?? h.trim();
  });
  return body.map((r) => Object.fromEntries(names.map((n, i) => [n, (r[i] ?? '').trim()])));
}

const cell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  return '﻿' + [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n');
}

export function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ==========================================================================
   DATABASE ACCESS: one SQLite database (built into Node, no install), plus
   four small helpers used everywhere:
       all<T>(sql, ...params)   → rows
       one<T>(sql, ...params)   → first row or undefined
       run(sql, ...params)      → insert / update / delete
       tx(() => { … })          → several changes that succeed or fail together
   Always pass values as parameters (?) — never paste them into the SQL text.
   The tables are described in server/db/schema.sql (created on start-up).
   To move to PostgreSQL later, replace this file with a `pg` pool exposing
   the same four helpers (SQL text needs ? → $1 placeholders).
   ========================================================================== */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Where things are. The desktop app passes full paths (DATABASE_PATH, SCHEMA_PATH);
// in development they're found next to this file (server/db/).
const here = () => dirname(fileURLToPath(import.meta.url));
const file = process.env.DATABASE_PATH ?? resolve(here(), '..', 'db', process.env.DATABASE_FILE ?? 'dev.db');
const schema = process.env.SCHEMA_PATH ?? resolve(here(), '..', 'db', 'schema.sql');

export const db = new DatabaseSync(file);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
db.exec(readFileSync(schema, 'utf8'));

type Param = string | number | bigint | null | Uint8Array;
/** undefined → NULL, true/false → 1/0 (SQLite has no booleans). */
const clean = (params: unknown[]): Param[] =>
  params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : (v as Param)));

export const all = <T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] =>
  db.prepare(sql).all(...clean(params)) as T[];
export const one = <T = Record<string, unknown>>(sql: string, ...params: unknown[]): T | undefined =>
  db.prepare(sql).get(...clean(params)) as T | undefined;
export const run = (sql: string, ...params: unknown[]) => db.prepare(sql).run(...clean(params));

export function tx<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** "?, ?, ?" for an IN (…) list. */
export const marks = (n: number) => Array.from({ length: n }, () => '?').join(', ') || 'NULL';

/** Short unique id for new records, e.g. newId('dl') → "dl-m3k9x2ab". */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** JSON text column → array (countries, partners). */
export const list = <T = string>(json: string | null | undefined): T[] => {
  try {
    return json ? (JSON.parse(json) as T[]) : [];
  } catch {
    return [];
  }
};

// ---- row types (what SELECT * returns) ------------------------------------
export interface UserRow { id: string; email: string; name: string; title: string; unit: string; role: string; country: string; active: number }
export interface ProjectRow {
  id: string; code: string; title: string; summary: string; programmeId: string; status: string; statusReason: string | null;
  statusChangedOn: string | null; confidential: number; startDate: string; endDate: string; budgetEUR: number; spentEUR: number;
  countries: string; partners: string;
}
export interface ItemRow {
  id: string; projectId: string; itemType: string; code: string; title: string; type: string; workPackageId: string | null; ownerId: string;
  due: string; status: string; progress: number; isMilestone: number; completedOn: string | null; submittedOn: string | null;
}

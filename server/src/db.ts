/* ==========================================================================
   DATABASE ACCESS: one SQLite database, in one of two places:

     • LOCAL  (npm run dev, the desktop app): a file on this computer, using
       the SQLite built into Node. Nothing to install.
     • CLOUD  (the hosted app on Vercel): a Turso database, which is SQLite in
       the cloud. Used when TURSO_DATABASE_URL is set (plus TURSO_AUTH_TOKEN).
       Same tables, same SQL: nothing else in the server knows the difference.

   Helpers used everywhere (always `await` them):
       await all<T>(sql, ...params)    → rows
       await one<T>(sql, ...params)    → first row or undefined
       await run(sql, ...params)       → insert / update / delete
       await tx(async () => { … })     → several changes that succeed or fail together
       await batch([[sql, ...params]]) → many writes in one go (loading demo data)
   Always pass values as parameters (?) — never paste them into the SQL text.
   The tables are described in server/db/schema.sql (set up on first use).
   ========================================================================== */
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Client, InStatement, Transaction } from '@libsql/client';

type Param = string | number | bigint | null | Uint8Array;
type Row = Record<string, unknown>;
/** undefined → NULL, true/false → 1/0 (SQLite has no booleans). */
const clean = (params: unknown[]): Param[] =>
  params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : (v as Param)));

/** The hosted build (scripts/build-vercel.mjs) puts schema.sql's text here. */
declare const __SCHEMA_SQL__: string | undefined;
/** The tables, from server/db/schema.sql. */
function schemaText(): string {
  if (process.env.SCHEMA_PATH) return readFileSync(process.env.SCHEMA_PATH, 'utf8');
  if (typeof __SCHEMA_SQL__ === 'string') return __SCHEMA_SQL__;
  return readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'db', 'schema.sql'), 'utf8');
}

// ---------------------------------------------------------------------------
// The two "drivers": both do the same four things.
// ---------------------------------------------------------------------------
interface Driver {
  query(sql: string, params: Param[]): Promise<Row[]>;
  exec(sql: string, params: Param[]): Promise<void>;
  tx<T>(fn: () => Promise<T>): Promise<T>;
  batch(stmts: [string, Param[]][]): Promise<void>;
}

/** LOCAL: Node's built-in SQLite, one file. */
async function localDriver(): Promise<Driver> {
  const { DatabaseSync } = await import('node:sqlite');
  const file = process.env.DATABASE_PATH ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', 'db', process.env.DATABASE_FILE ?? 'dev.db');
  const db: DatabaseSync = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  db.exec(schemaText());
  // One transaction at a time (they share the single connection).
  let queue: Promise<unknown> = Promise.resolve();
  const inTx = new AsyncLocalStorage<boolean>();
  const atomically = (work: () => void) => {
    db.exec('BEGIN');
    try {
      work();
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
  return {
    query: async (sql, p) => db.prepare(sql).all(...p) as Row[],
    exec: async (sql, p) => void db.prepare(sql).run(...p),
    tx<T>(fn: () => Promise<T>) {
      if (inTx.getStore()) return fn(); // already inside one
      const go = async () => {
        db.exec('BEGIN');
        try {
          const r = await inTx.run(true, fn);
          db.exec('COMMIT');
          return r;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      };
      const result = queue.then(go, go);
      queue = result.catch(() => undefined);
      return result;
    },
    batch: async (stmts) => atomically(() => stmts.forEach(([sql, p]) => db.prepare(sql).run(...p))),
  };
}

/** CLOUD: Turso over HTTPS (works in serverless functions like Vercel's). */
async function cloudDriver(url: string): Promise<Driver> {
  // "file:…" = a local Turso-style file, only for testing this code path on a laptop.
  // (The name is in a variable so the hosted build doesn't pack the laptop-only version.)
  const laptopClient = '@libsql/client';
  const { createClient }: typeof import('@libsql/client') = url.startsWith('file:') ? await import(laptopClient) : await import('@libsql/client/web');
  const client: Client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  // Set up the tables (all "IF NOT EXISTS": safe to repeat on every start).
  await client.executeMultiple(schemaText());
  // Inside tx(), statements go to that transaction instead of the client.
  const current = new AsyncLocalStorage<Transaction>();
  const target = () => current.getStore() ?? client;
  const toRows = (r: { columns: string[]; rows: ArrayLike<unknown>[] }): Row[] =>
    r.rows.map((row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]])));
  return {
    query: async (sql, p) => toRows(await target().execute({ sql, args: p })),
    exec: async (sql, p) => void (await target().execute({ sql, args: p })),
    async tx<T>(fn: () => Promise<T>) {
      if (current.getStore()) return fn();
      const t = await client.transaction('write');
      try {
        const r = await current.run(t, fn);
        await t.commit();
        return r;
      } catch (e) {
        await t.rollback().catch(() => undefined);
        throw e;
      } finally {
        t.close();
      }
    },
    async batch(stmts) {
      await client.batch(stmts.map(([sql, args]): InStatement => ({ sql, args })), 'write');
    },
  };
}

/**
 * COLUMNS ADDED AFTER A TABLE ALREADY EXISTED. schema.sql only creates
 * missing tables, so a column added later to an existing table is added here
 * (on every start; skipped when it is already there). Keep schema.sql in step.
 */
const ADDED_COLUMNS: [table: string, column: string, definition: string][] = [
  ['past_projects', 'role', "TEXT NOT NULL DEFAULT ''"],
  ['past_projects', 'wascalShareEUR', 'INTEGER NOT NULL DEFAULT 0'],
  ['past_projects', 'grantNumber', "TEXT NOT NULL DEFAULT ''"],
  ['past_projects', 'kind', "TEXT NOT NULL DEFAULT ''"],
  ['activity', 'onBehalfOf', 'TEXT'],
];
async function upgrade(d: Driver): Promise<Driver> {
  for (const [table, column, definition] of ADDED_COLUMNS) {
    const cols = await d.query(`PRAGMA table_info(${table})`, []);
    if (!cols.some((c) => c.name === column)) await d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`, []);
  }
  return d;
}

let driver: Promise<Driver> | undefined;
/** Opens the database the first time it's needed. */
function ready(): Promise<Driver> {
  driver ??= (process.env.TURSO_DATABASE_URL ? cloudDriver(process.env.TURSO_DATABASE_URL) : localDriver()).then(upgrade).catch((e) => {
    driver = undefined; // try again on the next request
    throw e;
  });
  return driver;
}

// ---------------------------------------------------------------------------
// The helpers
// ---------------------------------------------------------------------------
export async function all<T = Row>(sql: string, ...params: unknown[]): Promise<T[]> {
  return (await (await ready()).query(sql, clean(params))) as T[];
}
export async function one<T = Row>(sql: string, ...params: unknown[]): Promise<T | undefined> {
  return (await all<T>(sql, ...params))[0];
}
export async function run(sql: string, ...params: unknown[]): Promise<void> {
  await (await ready()).exec(sql, clean(params));
}
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  return (await ready()).tx(fn);
}
/** Many writes at once, all-or-nothing (one trip to the cloud). Each entry: [sql, ...params]. */
export async function batch(stmts: [string, ...unknown[]][]): Promise<void> {
  await (await ready()).batch(stmts.map(([sql, ...p]) => [sql, clean(p)]));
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

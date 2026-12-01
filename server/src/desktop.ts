/* ==========================================================================
   DESKTOP APP ENTRY POINT  →  "WASCAL Tracker.exe"
   Built by `npm run build:desktop` (scripts/build-desktop.mjs). What it does
   when someone double-clicks the .exe:

     1. Keeps its data in  %LOCALAPPDATA%\WASCAL-Tracker\
          tracker.db    the database (demo data is loaded on the first run)
          secret.txt    the key that signs sign-in tokens (made on first run)
          window\       the app window's own browser profile
     2. Starts the server (API + the built pages) on http://127.0.0.1:5199
        (or any free port if 5199 is busy)
     3. Opens the app in its OWN window using Microsoft Edge's "app mode"
        (no address bar, no tabs: it looks like a normal program).
        Edge comes with every Windows 10/11 PC. If it's missing, the
        default browser opens instead.
     4. Closing the app window stops the server. Opening the .exe again
        while it's running just opens another window.

   The files next to the .exe:  resources\app\ (built pages), resources\schema.sql
   ========================================================================== */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const PREFERRED_PORT = 5199;
const resources = process.env.WASCAL_RESOURCES ?? join(dirname(process.execPath), 'resources');
const dataDir = join(process.env.LOCALAPPDATA ?? homedir(), 'WASCAL-Tracker');

function say(line = '') {
  console.log(line);
}

// Keep the black window readable: hide Node's "SQLite is experimental" notice.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  const type = typeof rest[0] === 'string' ? rest[0] : (rest[0] as { type?: string } | undefined)?.type;
  if (type === 'ExperimentalWarning' || (warning instanceof Error && warning.name === 'ExperimentalWarning')) return;
  return (emitWarning as (...a: unknown[]) => void)(warning, ...rest);
}) as typeof process.emitWarning;

/** Is our app already answering on this port? */
async function alreadyRunning(port: number): Promise<boolean> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(800) });
    return r.ok && ((await r.json()) as { ok?: boolean }).ok === true;
  } catch {
    return false;
  }
}

/** Opens the app in its own Edge window; calls onClose when that window is closed. */
function openWindow(url: string, onClose?: () => void) {
  const candidates = [
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  const edge = candidates.find((p) => existsSync(p));
  if (edge) {
    const child = spawn(
      edge,
      [`--app=${url}`, `--user-data-dir=${join(dataDir, 'window')}`, '--no-first-run', '--no-default-browser-check', '--window-size=1366,860'],
      { stdio: 'ignore' },
    );
    child.on('exit', () => onClose?.());
    return;
  }
  // No Edge: use the default browser (the server then keeps running until this window is closed)
  spawn('cmd', ['/c', 'start', '""', url], { stdio: 'ignore', windowsHide: true });
}

async function main() {
  say('  WASCAL Project Tracker');
  say('  ======================');

  // Already open? Just show another window.
  if (await alreadyRunning(PREFERRED_PORT)) {
    say('  Already running: opening a new window.');
    openWindow(`http://127.0.0.1:${PREFERRED_PORT}/`);
    setTimeout(() => process.exit(0), 1500);
    return;
  }

  mkdirSync(dataDir, { recursive: true });
  const secretFile = join(dataDir, 'secret.txt');
  if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'));

  // Settings for the server, BEFORE its modules load (they read these on start)
  process.env.DATABASE_PATH = join(dataDir, 'tracker.db');
  process.env.SCHEMA_PATH = join(resources, 'schema.sql');
  process.env.JWT_SECRET = readFileSync(secretFile, 'utf8').trim();
  process.env.LOG_LEVEL ??= 'error';
  // This is a demo build: sign-in with the demo people stays on (no Microsoft sign-in yet).
  process.env.NODE_ENV = 'development';

  const { one } = await import('./db');
  const { seed } = await import('../db/seed');
  const { buildApp } = await import('./app');

  const users = one<{ n: number }>('SELECT COUNT(*) AS n FROM users');
  if (!users?.n) {
    say('  First run: loading the demo data...');
    seed();
  }

  const app = await buildApp({ staticDir: join(resources, 'app') });
  let port = PREFERRED_PORT;
  try {
    await app.listen({ port, host: '127.0.0.1' });
  } catch {
    await app.listen({ port: 0, host: '127.0.0.1' }); // 5199 busy: take any free port
    const addr = app.server.address();
    port = typeof addr === 'object' && addr ? addr.port : port;
  }
  const url = `http://127.0.0.1:${port}/`;

  say(`  Running at ${url}`);
  say(`  Data folder: ${dataDir}`);
  say('');
  say('  Keep this window open while you use the app.');
  say('  Closing the app window stops it.');

  // WASCAL_NO_WINDOW=1: start the server only (used to test the build automatically)
  if (process.env.WASCAL_NO_WINDOW) return;
  openWindow(url, async () => {
    await app.close();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error('\n  The app could not start:\n ', err?.message ?? err);
  console.error('\n  Press Ctrl+C to close this window.');
  setInterval(() => {}, 1 << 30); // keep the window open so the message can be read
});

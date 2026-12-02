/* ==========================================================================
   DESKTOP APP ENTRY POINT  →  "WASCAL Tracker.exe"
   Built by `npm run build:desktop` (scripts/build-desktop.mjs). What it does
   when someone double-clicks the .exe:

     1. Keeps its data in  %LOCALAPPDATA%\WASCAL-Tracker\
          tracker.db           the database (demo data is loaded on the first run)
          secret.txt           the key that signs sign-in tokens (made on first run)
          WASCAL-Tracker.log   what the engine did (read this if something goes wrong)
          window\              the app window's own browser profile
     2. Starts the "engine" (the server: API + the built pages) on
        http://127.0.0.1:5199, or any free port if 5199 is busy.
        It runs SILENTLY: there is no black console window to close by mistake
        (the build marks the .exe as a windowed program).
     3. Opens the app in its OWN window using Microsoft Edge's "app mode"
        (no address bar, no tabs: it looks like a normal program).
        Edge comes with every Windows 10/11 PC; otherwise the default browser opens.
     4. Stays alive while the window is open: the page says "I'm here" every
        30 seconds (src/lib/desktop.ts). After the window is closed and nothing
        has been heard for 3 minutes, the engine stops by itself.
        Opening the .exe again while it's running just opens another window.

   The files next to the .exe:  resources\app\ (built pages), resources\schema.sql
   ========================================================================== */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const PREFERRED_PORT = 5199;
/** Stop this long after the window closed AND the page stopped checking in. */
const IDLE_STOP_MS = 3 * 60 * 1000;
const resources = process.env.WASCAL_RESOURCES ?? join(dirname(process.execPath), 'resources');
const dataDir = join(process.env.LOCALAPPDATA ?? homedir(), 'WASCAL-Tracker');
const logFile = join(dataDir, 'WASCAL-Tracker.log');

/** Writes to the log file (and the console when there is one). */
function say(line = '') {
  try {
    console.log(line);
  } catch {
    /* no console */
  }
  try {
    mkdirSync(dataDir, { recursive: true });
    appendFileSync(logFile, `${new Date().toISOString()}  ${line}\r\n`);
  } catch {
    /* ignore */
  }
}

/** A Windows message box (the engine has no window of its own to show errors in). */
function messageBox(text: string) {
  const safe = text.replace(/'/g, "''");
  spawn(
    'powershell',
    ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${safe}', 'WASCAL Tracker') | Out-Null`],
    { stdio: 'ignore', windowsHide: true, detached: true },
  ).unref();
}

// Hide Node's "SQLite is experimental" notice.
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

/**
 * Opens the app in its own Edge window; calls onClose when that window's process ends.
 * `detached: true` matters: without it, Node puts Edge in a group that Windows
 * closes together with this program, so the window vanished a few seconds after
 * opening (and right away when a second launch handed over and exited).
 */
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
      { stdio: 'ignore', detached: true },
    );
    child.on('exit', () => onClose?.());
    child.on('error', (e) => say(`  Could not open Edge: ${e.message}`));
    return;
  }
  // No Edge: use the default browser
  spawn('cmd', ['/c', 'start', '""', url], { stdio: 'ignore', windowsHide: true, detached: true }).unref();
  onClose?.(); // we can't watch that window; the idle timer decides when to stop
}

async function main() {
  say('WASCAL Project Tracker: starting');

  // Already open? Just show another window.
  if (await alreadyRunning(PREFERRED_PORT)) {
    say('  Already running: opening a new window.');
    openWindow(`http://127.0.0.1:${PREFERRED_PORT}/`); // detached, so it outlives this launcher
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

  const users = await one<{ n: number }>('SELECT COUNT(*) AS n FROM users');
  if (!users?.n) {
    say('  First run: loading the demo data...');
    await seed();
  }

  // Every request (including the page's 30-second "I'm here") keeps the engine alive.
  let lastSeen = Date.now();
  const app = await buildApp({ staticDir: join(resources, 'app'), onRequest: () => (lastSeen = Date.now()) });
  let port = PREFERRED_PORT;
  try {
    await app.listen({ port, host: '127.0.0.1' });
  } catch {
    await app.listen({ port: 0, host: '127.0.0.1' }); // 5199 busy: take any free port
    const addr = app.server.address();
    port = typeof addr === 'object' && addr ? addr.port : port;
  }
  const url = `http://127.0.0.1:${port}/`;
  say(`  Running at ${url}  (data: ${dataDir})`);

  // WASCAL_NO_WINDOW=1: start the server only (used to test the build automatically)
  if (process.env.WASCAL_NO_WINDOW) return;

  let windowGone = false;
  openWindow(url, () => {
    windowGone = true;
    say('  App window process ended; stopping once the page has been quiet for 3 minutes.');
  });
  setInterval(async () => {
    if (windowGone && Date.now() - lastSeen > IDLE_STOP_MS) {
      say('  No window open: stopping.');
      await app.close();
      process.exit(0);
    }
  }, 30_000);
}

process.on('uncaughtException', (err) => say(`  Unexpected error: ${err.stack ?? err.message}`));
process.on('unhandledRejection', (err) => say(`  Unexpected error: ${String((err as Error)?.stack ?? err)}`));

main().catch((err) => {
  say(`  The app could not start: ${err?.stack ?? err?.message ?? err}`);
  messageBox(`WASCAL Tracker could not start.\n\n${err?.message ?? err}\n\nDetails are in:\n${logFile}`);
  setTimeout(() => process.exit(1), 3000);
});

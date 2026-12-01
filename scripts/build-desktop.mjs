/* ==========================================================================
   BUILD THE WINDOWS DESKTOP APP   →   npm run build:desktop
   Result:  release/WASCAL-Tracker/        the app folder (double-click the .exe)
            release/WASCAL-Tracker.zip     the same, zipped, to send to someone

   How it works (no extra frameworks; uses Node's own "single executable" feature):
     1. Build the web pages            (vite build → dist/)
     2. Bundle the server into ONE file (esbuild → build/desktop/desktop.cjs)
     3. Turn that file into a blob Node can carry (node --experimental-sea-config)
     4. Copy node.exe → "WASCAL Tracker.exe" and inject the blob (postject)
     5. Put the pages + database schema next to it, plus a "How to use" note
     6. Zip the folder
   Options:  --skip-web   reuse the existing dist/ (faster when only the server changed)
   Needs Windows (the .exe is a Windows program) and Node 22+.
   ========================================================================== */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'desktop');
const release = join(root, 'release');
const appDir = join(release, 'WASCAL-Tracker');
const exe = join(appDir, 'WASCAL Tracker.exe');
const step = (n, text) => console.log(`\n[${n}/6] ${text}`);

if (process.platform !== 'win32') {
  console.error('This builds a Windows .exe: run it on Windows.');
  process.exit(1);
}

// 1. Web pages
if (process.argv.includes('--skip-web') && existsSync(join(root, 'dist', 'index.html'))) {
  step(1, 'Web pages: reusing dist/');
} else {
  step(1, 'Building the web pages (type-check + vite build)…');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}

// 2. One-file server
step(2, 'Bundling the server into one file…');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [join(root, 'server', 'src', 'desktop.ts')],
  outfile: join(out, 'desktop.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  logLevel: 'error',
  // import.meta.url is only used in development paths (desktop passes full paths instead)
  define: { 'import.meta.url': '"file:///desktop.cjs"' },
});

// 3. Blob
step(3, 'Preparing the single-executable blob…');
const seaConfig = join(out, 'sea-config.json');
writeFileSync(
  seaConfig,
  JSON.stringify({ main: join(out, 'desktop.cjs'), output: join(out, 'sea-prep.blob'), disableExperimentalSEAWarning: true, useCodeCache: false }, null, 2),
);
execFileSync(process.execPath, ['--experimental-sea-config', seaConfig], { cwd: root, stdio: 'inherit' });

// 4. The .exe
step(4, 'Creating "WASCAL Tracker.exe"…');
// Empty the old app folder (not the folder itself: File Explorer may be showing it).
mkdirSync(appDir, { recursive: true });
for (const p of [...readdirSync(appDir).map((f) => join(appDir, f)), join(release, 'WASCAL-Tracker.zip')]) {
  try {
    rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    console.error(`\nCould not replace ${p}.\nClose WASCAL Tracker if it's open, and any program using that file, then run this again.`);
    process.exit(1);
  }
}
cpSync(process.execPath, exe);
execSync(
  `npx postject "${exe}" NODE_SEA_BLOB "${join(out, 'sea-prep.blob')}" --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`,
  { cwd: root, stdio: 'inherit' },
);

// 4b. Make it a windowed program: no black console window that could be closed
//     by mistake (that would stop the engine while the app window stays open).
//     Windows reads this from the "Subsystem" field of the .exe header: 3 = console, 2 = windowed.
{
  const buf = readFileSync(exe);
  const pe = buf.readUInt32LE(0x3c); // where the PE header starts
  if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a Windows .exe');
  buf.writeUInt16LE(2, pe + 24 + 68); // optional header starts 24 bytes in; Subsystem is at +68
  writeFileSync(exe, buf);
}

// 5. Pages, schema, note
step(5, 'Adding the pages, the database schema and a "How to use" note…');
cpSync(join(root, 'dist'), join(appDir, 'resources', 'app'), { recursive: true });
cpSync(join(root, 'server', 'db', 'schema.sql'), join(appDir, 'resources', 'schema.sql'));
writeFileSync(
  join(appDir, 'How to use.txt'),
  [
    'WASCAL PROJECT TRACKER: test version',
    '====================================',
    '',
    '1. Double-click "WASCAL Tracker.exe".',
    '   The first time, Windows may say "Windows protected your PC".',
    '   Click "More info", then "Run anyway". (The app is not yet signed',
    '   with a company certificate; this is normal for a test version.)',
    '',
    '2. The tracker opens in its own window after a few seconds.',
    '',
    '3. Sign in by clicking one of the demo people, for example:',
    '     Prof. Ibrahim Sawadogo  (Executive)',
    '     Dr. Ama Owusu           (Programme Head)',
    '     Dr. Fatou Ndiaye        (project lead)',
    '     Esi Boateng             (team member)',
    '   Each person sees and can do different things.',
    '',
    '4. Close the tracker window when you are done. The engine that runs',
    '   in the background stops by itself a few minutes later.',
    '',
    'Good to know',
    '- No internet is needed. Everything stays on this computer, in',
    '  %LOCALAPPDATA%\\WASCAL-Tracker (delete that folder to start fresh).',
    '- All people, projects and numbers are invented demo data.',
    '- Settings > "Reset demo data" puts everything back to the start.',
    '- Needs Windows 10 or 11 with Microsoft Edge (installed on all of them).',
    '- If something goes wrong, the file WASCAL-Tracker.log in that folder',
    '  says what happened.',
    '',
  ].join('\r\n'),
);

// 6. Zip
step(6, 'Zipping…');
execFileSync(
  'powershell',
  ['-NoProfile', '-Command', `Compress-Archive -Path '${appDir}' -DestinationPath '${join(release, 'WASCAL-Tracker.zip')}' -Force`],
  { stdio: 'inherit' },
);

console.log(`\n✓ Done.\n  App folder: ${appDir}\n  Zip:        ${join(release, 'WASCAL-Tracker.zip')}\n`);

/* ==========================================================================
   BUILD FOR VERCEL   →   npm run build:vercel
   Vercel runs this itself on every deploy (see vercel.json). It produces
   .vercel/output/ in Vercel's "Build Output" format:

     static/                    the web pages (from vite build → dist/)
     functions/api.func/        the server, bundled into one file (index.cjs)
     config.json                which address goes where:
                                  real files        → static/
                                  /api/…            → the server
                                  anything else     → index.html (the app)

   Options:  --skip-web   reuse the existing dist/ (faster when only the server changed)
   ========================================================================== */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.vercel', 'output');
const fn = join(out, 'functions', 'api.func');
const step = (n, text) => console.log(`\n[${n}/3] ${text}`);

// 1. Web pages
if (process.argv.includes('--skip-web') && existsSync(join(root, 'dist', 'index.html'))) {
  step(1, 'Web pages: reusing dist/');
} else {
  step(1, 'Building the web pages (type-check + vite build)…');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync(join(root, 'dist'), join(out, 'static'), { recursive: true });

// 2. The server, as one file
step(2, 'Bundling the server…');
await build({
  entryPoints: [join(root, 'server', 'src', 'vercel.ts')],
  outfile: join(fn, 'index.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  logLevel: 'error',
  // Only used on a laptop (local SQLite / local test files), never on Vercel.
  // (Careful: listing a package here also leaves out everything under it, e.g. "x" drops "x/web".)
  external: ['node:sqlite', 'bufferutil', 'utf-8-validate'],
  define: {
    'import.meta.url': '"file:///var/task/index.cjs"',
    __SCHEMA_SQL__: JSON.stringify(readFileSync(join(root, 'server', 'db', 'schema.sql'), 'utf8')),
  },
  // Vercel calls the default export: make it the module itself.
  footer: { js: 'module.exports = Object.assign(module.exports.default, module.exports);' },
});
writeFileSync(
  join(fn, '.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.cjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2),
);

// 3. Routing
step(3, 'Writing the routing…');
writeFileSync(
  join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        // security headers on every page and file: same list as server/src/app.ts
        // → SECURITY_HEADERS, plus HSTS (browsers always use https for this site)
        {
          src: '^/(.*)$',
          headers: {
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'DENY',
            'content-security-policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
            'referrer-policy': 'strict-origin-when-cross-origin',
            'permissions-policy': 'camera=(), microphone=(), geolocation=()',
            'strict-transport-security': 'max-age=31536000; includeSubDomains',
          },
          continue: true,
        },
        // the app's own files: cache the fingerprinted ones for a year
        { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
        { handle: 'filesystem' },
        { src: '^/api/(.*)$', dest: '/api?__path=/api/$1' },
        { src: '^/api$', dest: '/api' },
        // every other address is a page of the app
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);

console.log(`\n✓ Ready for Vercel: ${out}\n`);

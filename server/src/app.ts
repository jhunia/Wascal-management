/* ==========================================================================
   THE API SERVER, ready to start. Used by two entry points:
     index.ts    development: API only (Vite serves the pages on port 5180)
     desktop.ts  the Windows desktop app: API + the built pages, one program
   ========================================================================== */
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { HttpError } from './auth';
import { readRoutes } from './routes/read';
import { writeRoutes } from './routes/write';
import { adminRoutes } from './routes/admin';
import { archiveRoutes } from './routes/archive';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * SECURITY HEADERS, sent with every page and API answer:
 *   nosniff               the browser never guesses a file's type (a text file can't run as a script)
 *   frame-ancestors/DENY  no other site can show the tracker inside a frame (stops "clickjacking")
 *   object-src / base-uri no plugins, and no changing where relative links point
 *   referrer              other sites only see the site's name, never the page's full address
 *   permissions           camera, microphone and location are switched off
 * The hosted pages get the same list from scripts/build-vercel.mjs: keep them in step.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'content-security-policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

/**
 * Builds the server. With `staticDir` (the built web app, `dist/`), it also
 * serves the pages: any address that isn't /api/… and isn't a file gets
 * index.html, so links like /projects/p-pv2h/board work.
 */
export async function buildApp(opts: { staticDir?: string; onRequest?: () => void } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'warn' } });
  // desktop app: note every request so it knows the window is still open
  if (opts.onRequest) app.addHook('onRequest', async () => opts.onRequest?.());

  // Turn our HttpErrors into { error: "code" } with the right status; anything else is a 500.
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.code });
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 400) return reply.status(400).send({ error: 'badRequest' });
    if (status === 413) return reply.status(413).send({ error: 'tooLarge' }); // over 1 MB
    app.log.error(err);
    return reply.status(500).send({ error: 'generic' });
  });

  app.addHook('onSend', async (_req, reply) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) reply.header(k, v);
  });

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(readRoutes);
  await app.register(writeRoutes);
  await app.register(adminRoutes);
  await app.register(archiveRoutes);

  if (opts.staticDir) {
    const root = resolve(opts.staticDir);
    const index = readFileSync(join(root, 'index.html'));
    app.setNotFoundHandler((req, reply) => {
      const path = decodeURIComponent((req.url.split('?')[0] ?? '/').replace(/^\/+/, ''));
      if (req.method !== 'GET' || path.startsWith('api/')) return reply.status(404).send({ error: 'notFound' });
      const file = normalize(join(root, path));
      // never serve anything outside the app folder
      if (file.startsWith(root) && path && existsSync(file) && statSync(file).isFile()) {
        const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
        const cache = path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
        return reply.header('content-type', type).header('cache-control', cache).send(readFileSync(file));
      }
      return reply.header('content-type', TYPES['.html']).header('cache-control', 'no-cache').send(index);
    });
  }
  return app;
}

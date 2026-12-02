/* ==========================================================================
   HOSTED ENTRY POINT (Vercel). Vercel runs this as a "serverless function":
   it starts when a request comes in and may be paused when idle, so nothing
   is kept on its disk. The data lives in the cloud database (Turso).

   Built by `npm run build:vercel` (scripts/build-vercel.mjs) into
   .vercel/output/functions/api.func/. Every /api/… address comes here; the
   pages themselves are plain files Vercel serves directly.

   Settings it needs (Vercel → Project → Settings → Environment Variables):
     TURSO_DATABASE_URL   libsql://….turso.io        (from Turso)
     TURSO_AUTH_TOKEN     the database token          (from Turso)
     JWT_SECRET           a long random text          (signs sign-in tokens)
     DEMO_MODE            1                           (demo sign-in on)
     DEMO_ACCESS_CODE     the code people type to get in
   ========================================================================== */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { one } from './db';
import { seed } from '../db/seed';

const REQUIRED = ['TURSO_DATABASE_URL', 'JWT_SECRET'];

let app: Promise<FastifyInstance> | undefined;
async function start(): Promise<FastifyInstance> {
  // An empty cloud database gets the demo data on first use.
  const users = await one<{ n: number }>('SELECT COUNT(*) AS n FROM users');
  if (!Number(users?.n)) await seed();
  const a = await buildApp();
  await a.ready();
  return a;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'notConfigured', missing }));
    return;
  }
  // If Vercel handed us "/api?__path=/api/x", put the real address back.
  const url = new URL(req.url ?? '/', 'http://x');
  const original = url.searchParams.get('__path');
  if (original && !url.pathname.startsWith('/api/')) {
    url.searchParams.delete('__path');
    req.url = original + (url.searchParams.size ? `?${url.searchParams}` : '');
  } else if (original) {
    url.searchParams.delete('__path');
    req.url = url.pathname + (url.searchParams.size ? `?${url.searchParams}` : '');
  }

  app ??= start().catch((e) => {
    app = undefined; // try again next time
    throw e;
  });
  try {
    const a = await app;
    a.server.emit('request', req, res);
  } catch (e) {
    console.error(e);
    // A short reason (never the token) so problems can be found from the browser.
    const err = e as { code?: string; message?: string };
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'databaseUnavailable', reason: err.code ?? String(err.message ?? e).slice(0, 160) }));
  }
}

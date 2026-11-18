/* ==========================================================================
   SERVER ENTRY POINT: starts the API on http://localhost:5190
   The frontend (Vite, port 5180) forwards every /api/… request here
   (see vite.config.ts → server.proxy), so the browser only talks to one address.

   Files:
     access.ts      ★ who may see / do what (the rules)
     auth.ts        sign-in + identifying the caller
     serialize.ts   database rows → what each viewer may see
     alerts.ts      alert rules
     routes/read.ts    GET endpoints
     routes/write.ts   create / change endpoints
     routes/admin.ts   sign-in, user roles, dev reset
     ../prisma/schema.prisma  the database tables
   ========================================================================== */
import Fastify from 'fastify';
import { HttpError } from './auth';
import { readRoutes } from './routes/read';
import { writeRoutes } from './routes/write';
import { adminRoutes } from './routes/admin';

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'warn' } });

// Turn our HttpErrors into { error: "code" } with the right status; anything else is a 500.
app.setErrorHandler((err, _req, reply) => {
  if (err instanceof HttpError) return reply.status(err.status).send({ error: err.code });
  if ((err as { statusCode?: number }).statusCode === 400) return reply.status(400).send({ error: 'badRequest' });
  app.log.error(err);
  return reply.status(500).send({ error: 'generic' });
});

app.get('/api/health', async () => ({ ok: true }));
await app.register(readRoutes);
await app.register(writeRoutes);
await app.register(adminRoutes);

const port = Number(process.env.API_PORT ?? 5190);
await app.listen({ port, host: '127.0.0.1' });
console.log(`✓ WASCAL Tracker API on http://localhost:${port}`);

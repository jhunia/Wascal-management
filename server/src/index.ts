/* ==========================================================================
   SERVER ENTRY POINT (development): starts the API on http://localhost:5190
   The frontend (Vite, port 5180) forwards every /api/… request here
   (see vite.config.ts → server.proxy), so the browser only talks to one address.
   The desktop app uses desktop.ts instead (API + pages in one program).

   Files:
     app.ts         builds the server (routes, error handling, page serving)
     access.ts      ★ who may see / do what (the rules)
     auth.ts        sign-in + identifying the caller
     serialize.ts   database rows → what each viewer may see
     alerts.ts      alert rules
     routes/read.ts    GET endpoints
     routes/write.ts   create / change endpoints
     routes/admin.ts   sign-in, user roles, dev reset
     ../db/schema.sql  the database tables
   ========================================================================== */
import { buildApp } from './app';

const app = await buildApp();
const port = Number(process.env.API_PORT ?? 5190);
await app.listen({ port, host: '127.0.0.1' });
console.log(`✓ WASCAL Tracker API on http://localhost:${port}`);

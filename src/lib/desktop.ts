/* ==========================================================================
   DESKTOP APP HELPERS. The Windows desktop app ("WASCAL Tracker.exe", see
   server/src/desktop.ts) serves the pages from http://127.0.0.1:<port>;
   development uses http://localhost:5180, so the address tells us which one
   we're in.

   keepDesktopEngineAlive(): while the window is open, tell the engine
   "I'm still here" every 30 seconds (and whenever the window comes back to
   the front). The engine only stops itself after 3 quiet minutes with no
   window, so it can never stop under an open window.
   ========================================================================== */
export const isDesktop = typeof window !== 'undefined' && window.location.hostname === '127.0.0.1';

export function keepDesktopEngineAlive() {
  if (!isDesktop) return;
  const ping = () => fetch('/api/health', { cache: 'no-store' }).catch(() => undefined);
  window.setInterval(ping, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) ping();
  });
}

/* ==========================================================================
   "ASSIGNED TO ME" FILTER inside a project (Board, Grid, Schedule,
   Deliverables). Starts ON for people who own work in the project, so they
   land on their own items first. Starts OFF when they own nothing there
   (e.g. leadership looking), so nobody lands on an empty list.
   Order of precedence: ?mine=1 / ?mine=0 in the address → the choice made
   earlier in this browser tab for this project → the default above.
   The choice is remembered per project while the browser tab is open, so it
   stays the same when moving between the project's tabs.
   ========================================================================== */
import { useSearchParams } from 'react-router-dom';
import type { Project } from '@/types/domain';
import { useAuth } from '@/auth/AuthContext';
import { deadlinesOf } from '@/lib/health';

const key = (projectId: string) => `wascal-tracker:mine:${projectId}`;

export function useMine(p: Project): [boolean, (on: boolean) => void] {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('mine');
  const saved = sessionStorage.getItem(key(p.id));
  const ownsAny = deadlinesOf(p).some((i) => i.ownerId === user!.id);
  const mine = fromUrl !== null ? fromUrl === '1' : saved !== null ? saved === '1' : ownsAny;

  const set = (on: boolean) => {
    sessionStorage.setItem(key(p.id), on ? '1' : '0');
    setParams(
      (cur) => {
        const next = new URLSearchParams(cur);
        next.set('mine', on ? '1' : '0');
        return next;
      },
      { replace: true },
    );
  };
  return [mine, set];
}

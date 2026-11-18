/* ==========================================================================
   ITEM PANEL CONTEXT: lets ANY screen open a slide-in panel:
       const { openItem, newItem, openProjectInfo } = useItemPanel();
       openItem({ projectId, itemId });                       // view / work on a deliverable or report
       newItem({ projectId, itemType: 'deliverable' });       // add one
       openProjectInfo(projectId);                            // general info (projects you're not on)
   Sheets: src/features/projects/sheets/ItemSheet.tsx and
           src/features/projects/LimitedProjectView.tsx (ProjectInfoSheet).
   ========================================================================== */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ItemSheet } from '@/features/projects/sheets/ItemSheet';
import { ProjectInfoSheet } from '@/features/projects/LimitedProjectView';

export type ItemTarget =
  | { projectId: string; itemId: string }
  | { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string };

interface Ctx {
  openItem: (t: { projectId: string; itemId: string }) => void;
  newItem: (t: { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string }) => void;
  openProjectInfo: (projectId: string) => void;
}

const PanelCtx = createContext<Ctx | null>(null);

export function ItemPanelProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ItemTarget | null>(null);
  const [infoFor, setInfoFor] = useState<string | null>(null);
  const openItem = useCallback((t: { projectId: string; itemId: string }) => setTarget(t), []);
  const newItem = useCallback((t: { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string }) => setTarget(t), []);
  const openProjectInfo = useCallback((id: string) => setInfoFor(id), []);
  return (
    <PanelCtx.Provider value={{ openItem, newItem, openProjectInfo }}>
      {children}
      {target && <ItemSheet key={JSON.stringify(target)} target={target} onClose={() => setTarget(null)} />}
      {infoFor && <ProjectInfoSheet projectId={infoFor} onClose={() => setInfoFor(null)} />}
    </PanelCtx.Provider>
  );
}

export function useItemPanel() {
  const ctx = useContext(PanelCtx);
  if (!ctx) throw new Error('useItemPanel must be used inside <ItemPanelProvider>');
  return ctx;
}

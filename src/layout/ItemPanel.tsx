/* ==========================================================================
   ITEM PANEL CONTEXT: lets ANY screen open the item sheet:
       const { openItem, newItem } = useItemPanel();
       openItem({ projectId: 'p-pv2h', itemId: 'dl-12' });      // view / work on it
       newItem({ projectId: 'p-pv2h', itemType: 'deliverable' }); // add one
   The sheet itself lives in src/features/projects/sheets/ItemSheet.tsx.
   ========================================================================== */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ItemSheet } from '@/features/projects/sheets/ItemSheet';

export type ItemTarget =
  | { projectId: string; itemId: string }
  | { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string };

const Ctx = createContext<{ openItem: (t: { projectId: string; itemId: string }) => void; newItem: (t: { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string }) => void } | null>(null);

export function ItemPanelProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ItemTarget | null>(null);
  const openItem = useCallback((t: { projectId: string; itemId: string }) => setTarget(t), []);
  const newItem = useCallback((t: { projectId: string; itemType: 'deliverable' | 'report'; workPackageId?: string }) => setTarget(t), []);
  return (
    <Ctx.Provider value={{ openItem, newItem }}>
      {children}
      {target && <ItemSheet key={JSON.stringify(target)} target={target} onClose={() => setTarget(null)} />}
    </Ctx.Provider>
  );
}

export function useItemPanel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useItemPanel must be used inside <ItemPanelProvider>');
  return ctx;
}

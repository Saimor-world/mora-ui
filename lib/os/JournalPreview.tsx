'use client';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { journal } from '@/lib/universe/journalSample';

const initial = {
  started: false, received: '', reviewed: false, pages: 16, scope: journal.scope, draft: '',
  layout: 'split', split: 44, field: '', start: 0, end: 0, left: 0, right: 0, x: 0, y: 0,
};
type Desk = typeof initial;
type Trial = {
  desk: Desk;
  change: (patch: Partial<Desk>) => void;
  open: () => void;
  reset: () => void;
  temporary: boolean;
};
const Context = createContext<Trial | null>(null);
export const useJournal = () => useContext(Context);

export function JournalPreview({ children, preview, navigate }: { navigate: (id:string) => void; children: React.ReactNode; preview: boolean }) {
  const company = useScopeCompanyId();
  const user = useSessionStore(s => s.user);
  const generation = useSessionStore(s => s.sessionGeneration);
  const role = useOsShellStore(s => s.rolePreview);
  if (!preview || !isLocalPreview() || company !== 'company-local-demo' || user?.tenant_id !== 'tenant-demo'
    || user.id !== 'user-demo-local' || role !== 'owner') return <>{children}</>;
  return <Session navigate={navigate} key={generation} storageKey={'saimor.local.journal.v1:' + universeNavigationScope()}>{children}</Session>;
}

function Session({ storageKey, children, navigate }: {navigate: (id:string)=>void; storageKey: string; children: React.ReactNode}) {
  const [temporary, setTemporary] = useState(false);
  const [desk, setDesk] = useState(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (data && Object.entries(initial).every(([k,v]) => typeof data[k] === typeof v)
        && [16,20,24].includes(data.pages) && ['split','paper','mail'].includes(data.layout)
        && data.split >= 36 && data.split <= 54) return data as Desk;
    } catch { /* Private browsing. */ }
    return initial;
  });
  useEffect(() => {
    try {
      if (desk === initial) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify(desk));
    } catch { setTemporary(true); }
  }, [storageKey, desk]);
  const open = () => {
    useUniverseFocus.getState().show({planetId: journal.planet, taskId: journal.task, from: 'bridge', scopeKey: universeNavigationScope()});
    navigate('universe');
  };
  return <Context.Provider value={{ desk, temporary, change: patch => setDesk(old => ({ ...old, ...patch })), open, reset: () => setDesk(initial) }}>{children}</Context.Provider>;
}

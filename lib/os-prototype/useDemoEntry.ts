'use client';
import { useSyncExternalStore } from 'react';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isDemoEntry } from './demoTour';

const never = () => () => {};
/** Demo oder echte Firma? Auf dem Server und beim ersten Zeichnen immer „echte Firma“. */
export function useDemoEntry(): boolean {
  const host = useSyncExternalStore(never, () => window.location.hostname, () => null);
  const user = useSessionStore((s) => s.user);
  return host !== null && isDemoEntry(host, user as Parameters<typeof isDemoEntry>[1]);
}

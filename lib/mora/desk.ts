/**
 * Arbeitsuniversum: Dinge, an denen du arbeitest, liegen im Raum – dort, wo du sie hingelegt hast.
 * Nur lokale Ablage (localStorage), nur echte Objekte (Mail, Dokument, Termin, Eintrag) mit ihren IDs.
 */
import { useSyncExternalStore } from 'react';

export type DeskKind = 'mail' | 'doc' | 'event' | 'task';
export type DeskItem = { id: string; kind: DeskKind; title: string; meta: string; excerpt?: string; mailId?: string; date?: string; x: number; y: number; pinned?: boolean; z: number; win?: DeskWin | null };
/** Ein offenes Fenster im Raum (Anteile des Bildschirms). min = als Kiesel am Horizont abgelegt. */
export type DeskWin = { x: number; y: number; w: number; h: number; min?: boolean };
export const DESK_KEY = 'saimor.desk.v1';
const EMPTY: DeskItem[] = [];
let items: DeskItem[] | null = null;
const subs = new Set<() => void>();
const read = (): DeskItem[] => {
  if (items) return items;
  if (typeof window === 'undefined') return EMPTY;
  try { const v = JSON.parse(window.localStorage.getItem(DESK_KEY) || '[]'); items = Array.isArray(v) ? v.filter(o => o && o.id && o.kind) : []; } catch { items = []; }
  return items!;
};
const write = (next: DeskItem[]) => {
  items = next;
  try { window.localStorage.setItem(DESK_KEY, JSON.stringify(next)); } catch { /* nur im Speicher */ }
  subs.forEach(f => f());
};
export const deskItems = () => read();
const top = () => read().reduce((m, o) => Math.max(m, o.z), 0) + 1;
/** Ablegen (x/y als Anteil des Bildschirms 0..1). Liegt es schon da, wird es nur verschoben. */
export function deskPlace(o: Omit<DeskItem, 'z' | 'x' | 'y'> & { x: number; y: number }) {
  const x = Math.max(0.075, Math.min(0.9, o.x)), y = Math.max(0.06, Math.min(0.72, o.y));
  const rest = read().filter(i => i.id !== o.id);
  write([...rest, { ...read().find(i => i.id === o.id), ...o, x, y, z: top() }]);
}
export const deskMove = (id: string, x: number, y: number) => write(read().map(i => (i.id === id ? { ...i, x: Math.max(0.075, Math.min(0.9, x)), y: Math.max(0.06, Math.min(0.72, y)), z: top() } : i)));
export const deskRaise = (id: string) => write(read().map(i => (i.id === id ? { ...i, z: top() } : i)));
export const deskPin = (id: string) => write(read().map(i => (i.id === id ? { ...i, pinned: !i.pinned } : i)));
export const deskWin = (id: string, win: Partial<DeskWin> | null) => write(read().map(i => {
  if (i.id !== id) return i;
  if (win === null) return { ...i, win: null };
  const base: DeskWin = i.win ?? { x: Math.min(0.62, i.x + 0.04), y: Math.max(0.08, i.y - 0.04), w: 0.3, h: 0.42 };
  const n = { ...base, ...win };
  n.w = Math.max(0.2, Math.min(0.7, n.w)); n.h = Math.max(0.22, Math.min(0.66, n.h));
  n.x = Math.max(0.01, Math.min(0.99 - n.w, n.x)); n.y = Math.max(0.05, Math.min(0.74 - n.h, n.y));
  return { ...i, win: n, z: top() };
}));
export const deskRemove = (id: string) => write(read().filter(i => i.id !== id));
export function useDesk(): DeskItem[] {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, read, () => EMPTY);
}
/** Nur für Tests. */
export const __resetDesk = () => { items = null; };

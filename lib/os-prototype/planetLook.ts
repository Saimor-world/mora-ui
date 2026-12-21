'use client';
import { create } from 'zustand';

/**
 * Wie die Planeten im Universe aussehen. Zur Auswahl im Control Center:
 *  glas      – die bisherigen Glaskugeln
 *  perlmutt  – schimmernde Perlen, deren Glanz langsam wandert
 *  lebend    – Wolkenbänder ziehen; die Atmosphäre zeigt, wie viel los ist (ruhig → viel → brennt)
 *  terrarium – kleine Welten unter Glas; ihr Himmel folgt der Tageszeit, nachts gehen Lichter an
 */
export type PlanetLook = 'glas' | 'perlmutt' | 'lebend' | 'terrarium';
export const PLANET_LOOKS: Array<{ id: PlanetLook; label: string; hint: string }> = [
  { id: 'glas', label: 'Glas', hint: 'wie bisher' },
  { id: 'perlmutt', label: 'Perlmutt', hint: 'schimmert, Glanz wandert' },
  { id: 'lebend', label: 'Lebend', hint: 'Atmosphäre zeigt, wie viel los ist' },
  { id: 'terrarium', label: 'Terrarium', hint: 'kleine Welten unter Glas' },
];
const LS = 'saimor_os_planet_look';
const initial = (): PlanetLook => {
  if (typeof window === 'undefined') return 'glas';
  const q = new URLSearchParams(window.location.search).get('planets');
  const v = q ?? localStorage.getItem(LS);
  return PLANET_LOOKS.some((l) => l.id === v) ? (v as PlanetLook) : 'glas';
};
export const usePlanetLook = create<{ look: PlanetLook; setLook(l: PlanetLook): void }>((set) => ({
  look: initial(),
  setLook: (look) => { try { localStorage.setItem(LS, look); } catch { /* privat */ } set({ look }); },
}));

/** Stabile Grundfarbe je Planet (Farbton), aus einer ruhigen Palette. */
const HUES = [152, 28, 268, 196, 330, 44, 176, 12];
export function planetHue(key: string): number {
  let h = 5; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
}
/** Wie viel los ist: 0 ruhig, 1 einiges, 2 viel. */
export function planetLoad(n: number): 'ruhig' | 'einiges' | 'viel' { return n >= 6 ? 'viel' : n >= 2 ? 'einiges' : 'ruhig'; }

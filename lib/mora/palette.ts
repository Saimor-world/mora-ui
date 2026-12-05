'use client';
import { useEffect, useState } from 'react';

/** Farbwelt: ?palette=3 „Morgenlicht“ (Standard, hell und warm), ?palette=2 „Polarlicht-Dämmerung“, ?palette=1 „Klare Nacht“, ?palette=0 alte warme Welt. Wahl bleibt lokal gemerkt. Die Farben selbst stehen als Token in app/world.css und app/os-morgenlicht.css (html[data-palette]). */
export type Palette = '0' | '1' | '2' | '3';
export const DEFAULT_PALETTE: Palette = '3';
const KEY = 'mora.palette';
const ok = (v: string | null): v is Palette => v === '0' || v === '1' || v === '2' || v === '3';

export function setStoredPalette(p: Palette): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(KEY, p);
      document.documentElement.dataset.palette = p;
    }
  } catch {}
}

export function usePalette(): Palette {
  const [v, setV] = useState<Palette>(DEFAULT_PALETTE);
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('palette');
      if (ok(q)) { window.localStorage.setItem(KEY, q); setV(q); return; }
      const s = window.localStorage.getItem(KEY); if (ok(s)) setV(s);
    } catch { /* egal */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.palette = v; }, [v]);
  return v;
}

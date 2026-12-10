'use client';
import { useEffect, useState } from 'react';

/** Cockpit C is the canonical default. Historical variants are explicit URL-only comparisons, never remembered browser preferences. */
export type DockVariant = 'a' | 'b' | 'c' | 'strip';
const ok = (v: string | null): v is DockVariant => v === 'a' || v === 'b' || v === 'c' || v === 'strip';
export function useDockVariant(): DockVariant {
  const [v, setV] = useState<DockVariant>('c');
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('dock');
      setV(ok(q) ? q : 'c');
    } catch { /* egal */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.dock = v; }, [v]);
  return v;
}

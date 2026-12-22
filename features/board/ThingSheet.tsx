'use client';
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { useWorld } from '@/lib/lea/useWorld';
import type { Links } from '@/lib/links/links';
import { usePlanetAim } from '@/lib/universe/planetAim';
import { ThingDetail } from './ThingDetail';

/** Welche Sache im Universe offen ist: Inhaber arbeiten hier, ohne den Überblick zu verlassen. */
export const useThingSheet = create<{ trail: string[]; left: boolean; open: (key: string, place?: string | null) => void; push: (key: string) => void; back: () => void; close: () => void }>((set) => ({
  trail: [], left: false, open: (key, place) => {
    // Die Karte legt sich nie über den Planeten, zu dem die Sache gehört.
    const box = place ? document.querySelector(`.ck-planet[data-planet-key="${CSS.escape(place)}"]`)?.getBoundingClientRect() : null;
    usePlanetAim.getState().aim(null); usePlanetAim.getState().hover(null); set({ trail: [key], left: Boolean(box && box.right > window.innerWidth - 450) }); },
  push: (key) => set((s) => ({ trail: [...s.trail, key] })), back: () => set((s) => ({ trail: s.trail.slice(0, -1) })), close: () => set({ trail: [] }),
}));

export function ThingSheet({ links, navigate, night }: { links: Links; navigate: (id: string) => void; night?: boolean }) {
  const { trail, left, push, back, close } = useThingSheet(), world = useWorld(), key = trail.at(-1);
  useEffect(() => {
    if (!key) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [key, close]);
  useEffect(() => () => useThingSheet.getState().close(), []);
  if (!key) return null;
  const enter = (id: string) => { close(); document.querySelector<HTMLElement>(`.ck-planet[data-planet-key="${CSS.escape(id)}"]`) ? usePlanetAim.getState().aim(id) : navigate('universe'); };
  return createPortal(<aside className="thing-sheet" data-left={left ? 'true' : undefined} data-tone={night ? 'night' : 'day'} data-testid="thing-sheet" aria-label="Ausgewählt">
    <ThingDetail thingKey={key} links={links} tasks={world.tasks} companyId={world.companyId ?? null} navigate={navigate} onSelect={push} onBack={trail.length > 1 ? back : undefined} onClose={close} onOpenPlace={enter} />
  </aside>, document.querySelector('.os-root') ?? document.body);
}

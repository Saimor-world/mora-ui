import { create } from 'zustand';

/**
 * Anpeilen vor dem Hineingehen: Im Universe-Pult wird ein Planet erst angepeilt
 * (Hover/Fokus zeigt, Klick hält fest) und erst der zweite Klick führt hinein.
 * Außerhalb des Pults (enabled=false) öffnet ein Klick wie bisher direkt.
 */
interface PlanetAim {
  enabled: boolean;
  aimed: string | null;
  hovered: string | null;
  /** Was in der Abteilung gerade jemanden braucht, als kurze Zeile unter ihrem Namen. */
  lines: Record<string, string>;
  setLines: (lines: Record<string, string>) => void;
  setEnabled: (on: boolean) => void;
  aim: (id: string | null) => void;
  hover: (id: string | null) => void;
}

export const usePlanetAim = create<PlanetAim>((set) => ({
  enabled: false,
  aimed: null,
  hovered: null,
  lines: {},
  setLines: (lines) => set({ lines }),
  setEnabled: (enabled) => set(enabled ? { enabled } : { enabled, aimed: null, hovered: null }),
  aim: (aimed) => set({ aimed }),
  hover: (hovered) => set({ hovered }),
}));

/** Klick auf einen Planeten: true = jetzt hineingehen, false = nur angepeilt. */
export function aimOrEnter(id: string): boolean {
  const s = usePlanetAim.getState();
  if (!s.enabled) return true;
  if (s.aimed === id) { s.aim(null); return true; }
  s.aim(id);
  return false;
}

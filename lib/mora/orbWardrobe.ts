'use client';
/**
 * Glaskugel-Garderobe: MÔRA ist die grüne Glaskugel aus dem Universe-Dock. Statt Hüten und Schals
 * (die zur alten Pixel-Figur gehörten) trägt sie, was zu einer leuchtenden Kugel passt:
 *
 *   Licht      – die Tönung ihres Kerns
 *   Ring       – ein feiner Orbit oder Lichtkranz um sie herum
 *   Begleiter  – kleine Dinge, die sie umkreisen
 *
 * Alles wird in CSS gezeichnet (skaliert vom 28-px-Zeichen bis zur Bühne) und lokal pro Nutzer
 * gespeichert. Die alten Pixel-Traits (lib/mora/mora-traits.json) bleiben als Daten unberührt.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSessionStore } from '@/lib/store/sessionStore';

export type OrbLight = 'jade' | 'bernstein' | 'mond' | 'rose' | 'nordlicht';
export type OrbRing = 'none' | 'orbit' | 'halo' | 'doppel';
export type OrbCompanion = 'none' | 'mond' | 'funken' | 'schnee';
export type OrbWardrobe = { light: OrbLight; ring: OrbRing; companion: OrbCompanion };

export type OrbOption<T extends string> = { id: T; name: string; hint: string };

export const ORB_LIGHTS: OrbOption<OrbLight>[] = [
  { id: 'jade', name: 'Jade', hint: 'Ihr eigenes Grün' },
  { id: 'bernstein', name: 'Bernstein', hint: 'Warm wie Lampenlicht' },
  { id: 'mond', name: 'Mondsilber', hint: 'Kühl und leise' },
  { id: 'rose', name: 'Rosé', hint: 'Abendhimmel' },
  { id: 'nordlicht', name: 'Nordlicht', hint: 'Türkis mit Tiefe' },
];
export const ORB_RINGS: OrbOption<OrbRing>[] = [
  { id: 'none', name: 'Keiner', hint: 'Nur die Kugel' },
  { id: 'orbit', name: 'Orbit', hint: 'Ein feiner, geneigter Ring' },
  { id: 'halo', name: 'Lichtkranz', hint: 'Ein Kranz über ihr' },
  { id: 'doppel', name: 'Doppelorbit', hint: 'Zwei Bahnen, gegenläufig' },
];
export const ORB_COMPANIONS: OrbOption<OrbCompanion>[] = [
  { id: 'none', name: 'Keine', hint: 'Allein unterwegs' },
  { id: 'mond', name: 'Kleiner Mond', hint: 'Ein Trabant zieht seine Bahn' },
  { id: 'funken', name: 'Glühfunken', hint: 'Drei Funken schweben mit' },
  { id: 'schnee', name: 'Schneefall', hint: 'Für die dunkle Jahreszeit' },
];

export const DEFAULT_ORB_WARDROBE: OrbWardrobe = { light: 'jade', ring: 'none', companion: 'none' };
export const ORB_WARDROBE_EVENT = 'saimor:orb-wardrobe';
const KEY = (user: string) => `saimor_orb_wardrobe:${user}`;

function pick<T extends string>(opts: OrbOption<T>[], v: unknown, d: T): T {
  return opts.some((o) => o.id === v) ? (v as T) : d;
}

export function normalizeOrbWardrobe(raw: unknown): OrbWardrobe {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    light: pick(ORB_LIGHTS, r.light, DEFAULT_ORB_WARDROBE.light),
    ring: pick(ORB_RINGS, r.ring, DEFAULT_ORB_WARDROBE.ring),
    companion: pick(ORB_COMPANIONS, r.companion, DEFAULT_ORB_WARDROBE.companion),
  };
}

export function loadOrbWardrobe(user: string): OrbWardrobe {
  if (typeof window === 'undefined') return DEFAULT_ORB_WARDROBE;
  try { return normalizeOrbWardrobe(JSON.parse(window.localStorage.getItem(KEY(user)) || 'null')); }
  catch { return DEFAULT_ORB_WARDROBE; }
}

export function saveOrbWardrobe(w: OrbWardrobe, user: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(KEY(user), JSON.stringify(normalizeOrbWardrobe(w))); } catch { /* private mode */ }
  window.dispatchEvent(new Event(ORB_WARDROBE_EVENT));
}

export const sameOrbWardrobe = (a: OrbWardrobe, b: OrbWardrobe) => a.light === b.light && a.ring === b.ring && a.companion === b.companion;

export function useOrbWardrobe(): [OrbWardrobe, (w: OrbWardrobe) => void] {
  const user = useSessionStore((s) => (s.user as { user_id?: string; id?: string } | null)?.user_id ?? (s.user as { id?: string } | null)?.id ?? 'me');
  const [w, setW] = useState<OrbWardrobe>(DEFAULT_ORB_WARDROBE);
  useEffect(() => {
    const read = () => setW(loadOrbWardrobe(user)); read();
    window.addEventListener(ORB_WARDROBE_EVENT, read); window.addEventListener('storage', read);
    return () => { window.removeEventListener(ORB_WARDROBE_EVENT, read); window.removeEventListener('storage', read); };
  }, [user]);
  return [w, useCallback((n: OrbWardrobe) => saveOrbWardrobe(n, user), [user])];
}

import { resolveSurfaceProfile } from '@/lib/os/surfaceProfile';
import { isDemoSessionUser } from '@/lib/hooks/useIsSaimorInternal';

/**
 * Geführter Einstieg der Demo: Die Firma ist schon eingerichtet, also fragt niemand nach
 * Namen, Farben oder Verbindungen. Man steht sofort im Universe, und vier kurze Hinweise
 * zeigen auf das, was wirklich auf dem Bildschirm ist.
 */
export interface TourStop { id: string; target: string; title: string; text: string }

export const DEMO_TOUR: readonly TourStop[] = [
  { id: 'planeten', target: '.ck-planet', title: 'Jeder Planet ist eine Abteilung', text: 'Klick einen an und schau hinein: Darin liegen Ordner, Dokumente und Aufgaben.' },
  { id: 'brauchen', target: '[data-testid="deck-needs"]', title: 'Hier steht, was dich braucht', text: 'Das Wichtigste aus Post, Terminen und Aufgaben, höchstens drei Dinge auf einmal.' },
  { id: 'mora', target: '[data-testid="deck-ask"]', title: 'Frag MÔRA', text: 'Schreib einfach, was du willst, zum Beispiel „Was steht heute an?“. Nach außen geht nichts, ohne dass du zustimmst.' },
  { id: 'raeume', target: '.cdeck__pill', title: 'Post, Heute und mehr', text: 'Von hier kommst du überall hin und mit „Universe“ wieder zurück.' },
];

type User = Parameters<typeof isDemoSessionUser>[0];

/** Nur echte Demo-Adressen und Demo-Sitzungen, nie das OS einer echten Firma. */
export function isDemoEntry(host: string | null | undefined, user: User): boolean {
  return resolveSurfaceProfile(host).isPublicDemoSurface || isDemoSessionUser(user);
}

export interface Box { left: number; top: number; width: number; height: number }

/** Umfasst alle sichtbaren Treffer; ohne sichtbares Ziel null. */
export function boxAround(boxes: Box[]): Box | null {
  const seen = boxes.filter((b) => b.width > 0 && b.height > 0);
  if (!seen.length) return null;
  const left = Math.min(...seen.map((b) => b.left)), top = Math.min(...seen.map((b) => b.top));
  return { left, top, width: Math.max(...seen.map((b) => b.left + b.width)) - left, height: Math.max(...seen.map((b) => b.top + b.height)) - top };
}

/** Karte neben das Ziel: darüber, darunter, daneben. Immer ganz im Bild. */
export function placeCard(target: Box, card: { width: number; height: number }, view: { width: number; height: number }): { left: number; top: number } {
  const gap = 18, edge = 16;
  const clamp = (v: number, size: number, max: number) => Math.max(edge, Math.min(v, max - size - edge));
  const midX = clamp(target.left + target.width / 2 - card.width / 2, card.width, view.width);
  const midY = clamp(target.top + target.height / 2 - card.height / 2, card.height, view.height);
  if (target.top - gap - card.height >= edge) return { left: midX, top: target.top - gap - card.height };
  if (target.top + target.height + gap + card.height <= view.height - edge) return { left: midX, top: target.top + target.height + gap };
  if (target.left + target.width + gap + card.width <= view.width - edge) return { left: target.left + target.width + gap, top: midY };
  if (target.left - gap - card.width >= edge) return { left: target.left - gap - card.width, top: midY };
  return { left: midX, top: midY };
}

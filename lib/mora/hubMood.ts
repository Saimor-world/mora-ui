'use client';
import { setMoraPresence, useMoraPresence, type MoraState } from '@/lib/universe/moraPresence';
import type { SpiritMood } from '@/components/world/MoraSpirit';

/**
 * MÔRAs Stimmung für Hologramm und Herz. Es gibt EINEN Zustand: lib/universe/moraPresence
 * (ruhig · hört zu · denkt · arbeitet · fertig · braucht dich). Dieses Modul übersetzt nur
 * in die Bild-Stimmung der Figur. Früher lief hier ein eigenes Ereignis, das niemand sendete –
 * deshalb stand das Hologramm immer auf „ruhig“.
 */
const TO_MOOD: Record<MoraState, SpiritMood> = { calm: 'idle', listening: 'listening', thinking: 'thinking', working: 'speaking', done: 'done', needs: 'waiting' };
const TO_STATE: Partial<Record<SpiritMood, MoraState>> = { idle: 'calm', listening: 'listening', thinking: 'thinking', speaking: 'working', done: 'done', waiting: 'needs', error: 'calm' };
export const moodForState = (s: MoraState): SpiritMood => TO_MOOD[s];
export function emitHubMood(mood: SpiritMood) {
  const st = TO_STATE[mood]; if (st) setMoraPresence({ state: st });
}
export function useHubMood(): SpiritMood {
  return TO_MOOD[useMoraPresence().state];
}
/** Platz in der Dock-Homebase, in den die Universe-Eingabe gerendert wird. */
export const DOCK_ASK_SLOT = 'os-dock-ask';

'use client';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useOsShellStore } from './shellStore';
import { berlinHour, sceneForHour, type SceneId } from './scene';

/**
 * Himmelsuhr: eine stetige Tageszeit (0–24, Bruchteile) statt vier harter Phasen.
 * Himmel, Erde, Sterne und Musik lesen dieselbe Stunde – der Wechsel ist darum fließend.
 * Ein Phasen-Override (Control Center) fährt weich zur typischen Stunde der Phase.
 * Zeitraffer: ein ganzer Tag in DEMO_SECONDS, damit man den Wechsel erleben kann.
 */
export const DEMO_SECONDS = 96;
const PHASE_HOUR: Record<SceneId, number> = { flow: 8, build: 13, lounge: 19.6, night: 23.5 };

type SkyDemo = { demoFrom: number | null; startDemo: () => void; stopDemo: () => void };
let demoTimer: ReturnType<typeof setTimeout> | null = null;
export const useSkyDemo = create<SkyDemo>((set) => ({
  demoFrom: null,
  // ein Tag, dann zurück zur echten Uhr (die Himmelsuhr fährt weich dorthin)
  startDemo: () => { if (demoTimer) clearTimeout(demoTimer); demoTimer = setTimeout(() => set({ demoFrom: null }), DEMO_SECONDS * 1000); set({ demoFrom: Date.now() }); },
  stopDemo: () => { if (demoTimer) clearTimeout(demoTimer); demoTimer = null; set({ demoFrom: null }); },
}));

function realHour(d = new Date()): number {
  return berlinHour(d) + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
export function demoHour(from: number, now = Date.now()): number {
  return (6 + ((now - from) / 1000 / DEMO_SECONDS) * 24) % 24;
}

/** Stunde für die Szene: Zeitraffer > Override > echte Uhr. Weiche Fahrt bei Sprüngen. */
export function useSkyHour(): number {
  const override = useOsShellStore((s) => s.phaseOverride);
  const demoFrom = useSkyDemo((s) => s.demoFrom);
  const target = () => (demoFrom != null ? demoHour(demoFrom) : override ? PHASE_HOUR[override] : realHour());
  const [hour, setHour] = useState<number>(() => (typeof window === 'undefined' ? 13 : target()));
  const cur = useRef(hour);
  useEffect(() => {
    let raf = 0; let idle: ReturnType<typeof setTimeout> | null = null; let alive = true;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      if (!alive) return;
      const goal = target();
      // immer vorwärts um die Uhr (Abend → Nacht, nicht zurück über den Mittag)
      let d = goal - cur.current; if (d < -12) d += 24; if (d > 12) d -= 24;
      const moving = demoFrom != null || Math.abs(d) > 0.002;
      cur.current = (cur.current + (demoFrom != null || reduced || !moving ? d : d * 0.035) + 24) % 24;
      setHour(cur.current);
      // Bewegung: Bild für Bild; Ruhe: alle 20 s nachsehen (die echte Uhr ist langsam)
      if (moving) raf = requestAnimationFrame(tick); else idle = setTimeout(tick, 20_000);
    };
    tick();
    return () => { alive = false; cancelAnimationFrame(raf); if (idle) clearTimeout(idle); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [override, demoFrom]);
  return hour;
}

/** Phase passend zur Himmelsstunde (für Deck, Grüße, Musik). */
export function phaseForSky(hour: number): SceneId { return sceneForHour(Math.floor(hour)).id; }

type RGB = [number, number, number];
export type Sky = {
  top: RGB; mid: RGB; hor: RGB; glow: RGB;   // Himmel von oben zum Horizont + Lichtsaum
  sun: number;        // 0..1 Sonnenhöhe (Glanz am Horizont)
  earth: number;      // Helligkeit der Erde
  sat: number;        // Sättigung der Erde
  warm: number;       // 0..1 warme Tönung der Erde
  lights: number;     // Stadtlichter
  stars: number;      // Sterne & Milchstraße
  deck: RGB;          // Glas der Brücke
};

const h = (x: string): RGB => [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)];
const K = (hour: number, top: string, mid: string, hor: string, glow: string, sun: number, earth: number, sat: number, warm: number, lights: number, stars: number, deck: string) =>
  ({ hour, s: { top: h(top), mid: h(mid), hor: h(hor), glow: h(glow), sun, earth, sat, warm, lights, stars, deck: h(deck) } as Sky });

/** Schlüsselbilder des Tages. Tag hell und warm; Pflaume nur am Abend und in der Nacht. */
const KEYS = [
  K(0,    '#03060f', '#081330', '#17285a', '#3f68c0', 0,   .34, .72, 0,   1,   1,   '#0d1426'),
  K(4.6,  '#060b1d', '#15204a', '#3b3f78', '#8e7fc0', 0,   .38, .75, .1,  .95, .9,  '#131a32'),
  K(6.2,  '#1d2c62', '#6a6fa6', '#f0a98c', '#ffb07a', .25, .62, .9,  .6,  .45, .35, '#1f2440'),
  K(7.6,  '#3d79c4', '#93bde6', '#ffe0bd', '#ffcf94', .55, .9,  1,   .45, .05, .04, '#1c2b44'),
  K(10,   '#2c78d6', '#79b7ef', '#dbeefc', '#fff6e2', .85, 1.04, 1.06, .15, 0,  0,   '#1a2d47'),
  K(13,   '#256fd2', '#6cb0ee', '#e8f5ff', '#fffaf0', 1,   1.1, 1.1, .1,  0,   0,   '#1a2e49'),
  K(16,   '#3474c8', '#8bbce8', '#fde9c8', '#ffdc9c', .75, 1.02, 1.05, .4, 0,   0,   '#1e2c44'),
  K(18.2, '#3a5698', '#c3879e', '#ffb67c', '#ff9450', .4,  .84, 1.04, .85, .2, .1,  '#2a2440'),
  K(19.6, '#1d1d4a', '#5b3b72', '#cf7480', '#f58a66', .12, .6,  .9,  .7,  .7,  .45, '#251d3a'),
  K(21.2, '#0b0f2a', '#1d1d4c', '#3c3672', '#7466b4', 0,   .42, .78, .2,  1,   .85, '#151831'),
  K(24,   '#03060f', '#081330', '#17285a', '#3f68c0', 0,   .34, .72, 0,   1,   1,   '#0d1426'),
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t: number) => t * t * (3 - 2 * t);

export function skyAt(hour: number): Sky {
  const x = ((hour % 24) + 24) % 24;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].hour <= x) i++;
  const A = KEYS[i], B = KEYS[i + 1];
  const t = ease((x - A.hour) / (B.hour - A.hour || 1));
  const a = A.s, b = B.s;
  return {
    top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), hor: mix(a.hor, b.hor, t), glow: mix(a.glow, b.glow, t),
    sun: lerp(a.sun, b.sun, t), earth: lerp(a.earth, b.earth, t), sat: lerp(a.sat, b.sat, t), warm: lerp(a.warm, b.warm, t),
    lights: lerp(a.lights, b.lights, t), stars: lerp(a.stars, b.stars, t), deck: mix(a.deck, b.deck, t),
  };
}

export const rgb = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/** Phase für Deck, Grüße und Musik: im Zeitraffer folgt sie der laufenden Himmelsstunde. */
export function useDemoPhase(): SceneId | null {
  const demoFrom = useSkyDemo((s) => s.demoFrom);
  const [p, setP] = useState<SceneId | null>(null);
  useEffect(() => {
    if (demoFrom == null) { setP(null); return; }
    const tick = () => setP(phaseForSky(demoHour(demoFrom)));
    tick(); const t = setInterval(tick, 400); return () => clearInterval(t);
  }, [demoFrom]);
  return demoFrom == null ? null : p;
}

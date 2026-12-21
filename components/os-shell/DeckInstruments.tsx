'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { MindEvent } from '@/lib/mora/localMind';

/* ── Tagesbogen ────────────────────────────────────────────────────────────────
   Der Tag als Sonnenbahn von 7 bis 21 Uhr: die Sonne steht, wo es gerade ist,
   Termine sind Kerben auf der Bahn, der nächste leuchtet. */
const DAY_FROM = 7, DAY_TO = 21;
const W = 240, H = 64, PAD = 10, BASE = 56, LIFT = 40;
// Flacher Sonnenbogen: x läuft gleichmäßig über den Tag, y folgt einem Sinusbogen.
const pos = (hours: number) => {
  const t = Math.min(1, Math.max(0, (hours - DAY_FROM) / (DAY_TO - DAY_FROM)));
  return { x: PAD + t * (W - 2 * PAD), y: BASE - LIFT * Math.sin(Math.PI * t) };
};
const pathTo = (hours: number) => {
  const pts: string[] = [];
  for (let h = DAY_FROM; h <= hours + 1e-6; h += 0.25) { const p = pos(h); pts.push(`${pts.length ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`); }
  return pts.join(' ');
};
const hoursOf = (hm?: string) => { if (!hm) return null; const [h, m] = hm.split(':').map(Number); return h + m / 60; };

export function DayArc({ now, events, nextId, today }: { now: Date; events: MindEvent[]; nextId: string | null; today: string }) {
  const sun = pos(now.getHours() + now.getMinutes() / 60);
  const start = pos(DAY_FROM), end = pos(DAY_TO);
  const arc = pathTo(DAY_TO);
  const past = pathTo(Math.min(DAY_TO, Math.max(DAY_FROM, now.getHours() + now.getMinutes() / 60)));
  const marks = events.filter((e) => e.date === today).map((e) => ({ e, h: hoursOf(e.time) })).filter((m): m is { e: MindEvent; h: number } => m.h !== null);
  return (
    <svg className="cdeck__arc" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <radialGradient id="cd-sun"><stop offset="0" stopColor="#fff6d8" /><stop offset=".45" stopColor="#ffc98a" /><stop offset="1" stopColor="#ffb07a" stopOpacity="0" /></radialGradient>
      </defs>
      <path d={arc} className="cdeck__arc-track" />
      <path d={past} className="cdeck__arc-past" />
      {marks.map(({ e, h }) => {
        const p = pos(h);
        const nx = e.id === nextId;
        return (
          <g key={e.id} className="cdeck__arc-mark" data-next={nx ? 'true' : undefined} data-past={hoursOf(e.time)! < now.getHours() + now.getMinutes() / 60 ? 'true' : undefined}>
            <circle cx={p.x} cy={p.y} r={nx ? 5 : 3.5} />
            <text x={p.x} y={p.y - 10} textAnchor="middle">{e.time}</text>
          </g>
        );
      })}
      <circle cx={sun.x} cy={sun.y} r="12" fill="url(#cd-sun)" className="cdeck__arc-glow" />
      <circle cx={sun.x} cy={sun.y} r="5" className="cdeck__arc-sun" />
      <text x={start.x} y={H} className="cdeck__arc-edge" textAnchor="middle">7</text>
      <text x={end.x} y={H} className="cdeck__arc-edge" textAnchor="middle">21</text>
    </svg>
  );
}

/* ── Lichtfäden ────────────────────────────────────────────────────────────────
   Von jedem „Brauchen dich“-Eintrag läuft ein Lichtfaden durch die Scheibe zu
   seinem Planeten. Leise, solange man nicht hinsieht; hell, wenn man darauf zeigt. */
type Thread = { id: string; d: string; hot: boolean };
export function AttentionThreads({ links, hot, hotDept = null }: { links: Array<{ id: string; department: string }>; hot: string | null; hotDept?: string | null }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const raf = useRef(0);
  useEffect(() => {
    let last = 0;
    const tick = (t: number) => {
      raf.current = requestAnimationFrame(tick);
      if (t - last < (hot || hotDept ? 60 : 400)) return;
      last = t;
      const next: Thread[] = [];
      for (const l of links) {
        const src = document.querySelector<HTMLElement>(`[data-signal-id="${l.id}"]`);
        const dst = document.querySelector<HTMLElement>(`[data-planet-key="${l.department}"] .glass-orb`) ?? document.querySelector<HTMLElement>(`[data-planet-key="${l.department}"]`);
        if (!src || !dst) continue;
        const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
        if (!b.width) continue;
        const x1 = a.left + 18, y1 = a.top + a.height / 2;
        const x2 = b.left + b.width / 2, y2 = b.top + b.height / 2;
        const bend = Math.max(80, (y1 - y2) * .55);
        next.push({ id: l.id, hot: hot === l.id || (!hot && hotDept === l.department), d: `M${x1} ${y1} C${x1 - 60} ${y1 - bend}, ${x2} ${y2 + bend}, ${x2} ${y2 + b.height / 2 - 4}` });
      }
      setThreads((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [links, hot, hotDept]);
  return (
    <svg className="cdeck__threads" aria-hidden="true">
      <defs>
        <linearGradient id="cd-thread" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="var(--sa-accent)" /><stop offset="1" stopColor="#bff7e4" /></linearGradient>
      </defs>
      {threads.map((t) => (
        <g key={t.id} data-hot={t.hot ? 'true' : undefined}>
          <path d={t.d} className="cdeck__thread-glow" />
          <path d={t.d} className="cdeck__thread" />
        </g>
      ))}
    </svg>
  );
}

/** Planeten pulsieren nach ihrem Aufmerksamkeitswert; der gezeigte leuchtet. */
export function usePlanetPulse(pulse: Record<string, number>, hotDept: string | null) {
  useEffect(() => {
    const apply = () => {
      document.querySelectorAll<HTMLElement>('[data-planet-key]').forEach((el) => {
        const k = el.dataset.planetKey!;
        const v = pulse[k] ?? 0;
        if (v > 0) { el.dataset.attention = v > .66 ? 'high' : v > .33 ? 'mid' : 'low'; el.style.setProperty('--attention', String(v)); }
        else { delete el.dataset.attention; el.style.removeProperty('--attention'); }
        if (hotDept && k === hotDept) el.dataset.thread = 'on'; else delete el.dataset.thread;
      });
    };
    apply();
    const t = setInterval(apply, 1500);
    return () => {
      clearInterval(t);
      document.querySelectorAll<HTMLElement>('[data-planet-key]').forEach((el) => { delete el.dataset.attention; delete el.dataset.thread; el.style.removeProperty('--attention'); });
    };
  }, [pulse, hotDept]);
}

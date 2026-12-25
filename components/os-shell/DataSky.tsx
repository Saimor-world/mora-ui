'use client';
import { planetHue, planetLoad, usePlanetLook } from '@/lib/os-prototype/planetLook';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MindContext } from '@/lib/mora/localMind';
import { useThingSheet } from '@/features/board/ThingSheet';
import { usePlanetAim } from '@/lib/universe/planetAim';

/**
 * Lebendiger Himmel im Universe: ein Milchstraßenband aus Sternenstaub (reine Atmosphäre, gemalt einmal),
 * darüber die Datensterne. Jede Aufgabe, Mail, jedes Dokument und jeder Termin ist ein Lichtpunkt:
 * mit Abteilung kreist er als Mond um seinen Planeten, ohne Abteilung steht er als Stern am Himmel.
 * Zeigen nennt ihn, Klicken öffnet die Sache mit allem, was dazugehört.
 */
type Kind = 'task' | 'mail' | 'doc' | 'event';
type Datum = { id: string; key: string; kind: Kind; label: string; dept: string | null; seed: number };
const KIND_LABEL: Record<Kind, string> = { task: 'Aufgabe', mail: 'Post', doc: 'Dokument', event: 'Termin' };
const MAX_MOONS = 9;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967295; }

export function dataPoints(ctx: MindContext): Datum[] {
  const out: Datum[] = [];
  ctx.tasks.filter((t) => t.status !== 'done').forEach((t) => out.push({ id: `t-${t.id}`, key: `task:${t.id}`, kind: 'task', label: t.title, dept: t.department ?? null, seed: hash(t.id) }));
  ctx.mails.forEach((m) => out.push({ id: `m-${m.id}`, key: `mail:${m.id}`, kind: 'mail', label: m.subject, dept: m.department ?? null, seed: hash(m.id) }));
  ctx.docs.forEach((d) => out.push({ id: `d-${d.id}`, key: `doc:${d.id}`, kind: 'doc', label: d.title, dept: d.department ?? null, seed: hash(d.id) }));
  ctx.events.forEach((e) => out.push({ id: `e-${e.id}`, key: `event:${e.id}`, kind: 'event', label: e.title, dept: e.department ?? null, seed: hash(e.id) }));
  return out;
}

/** Milchstraße + Staub: einmal gemalt, danach nur leises Funkeln einzelner heller Sterne. */
function useMilkyWay(canvas: React.RefObject<HTMLCanvasElement | null>, host: HTMLElement | null) {
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const g = c.getContext('2d'); if (!g) return;
    let raf = 0, w = 0, h = 0; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const base = document.createElement('canvas');
    let twinkle: Array<{ x: number; y: number; r: number; p: number; s: number }> = [];
    const paint = () => {
      w = c.clientWidth; h = c.clientHeight; if (!w || !h) return;
      c.width = base.width = w * dpr; c.height = base.height = h * dpr;
      const b = base.getContext('2d')!; b.setTransform(dpr, 0, 0, dpr, 0, 0); b.clearRect(0, 0, w, h);
      // Band: schräg von links unten nach rechts oben, mit Kern-Glühen und dunklen Staubbahnen.
      const ax = -w * .1, ay = h * .78, bx = w * 1.1, by = h * .02;
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
      let rnd = 1; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 300; i++) {
        const t = rand(), off = (rand() + rand() - 1) * h * .14, x = ax + dx * t + nx * off, y = ay + dy * t + ny * off, r = 18 + rand() * 60;
        const grd = b.createRadialGradient(x, y, 0, x, y, r); const a = .03 + .085 * Math.exp(-(((t - .45) / .25) ** 2));
        grd.addColorStop(0, `rgba(${215 + rand() * 40 | 0},${222 + rand() * 30 | 0},${245 + rand() * 10 | 0},${a})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = grd; b.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 26; i++) { // Staubbahnen
        const t = rand(), off = (rand() - .5) * h * .08, x = ax + dx * t + nx * off, y = ay + dy * t + ny * off, r = 30 + rand() * 70;
        const grd = b.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, 'rgba(12,6,22,.28)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = grd; b.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const n = Math.round(w * h / 380);
      for (let i = 0; i < n; i++) { // Staubsterne, dicht im Band, dünn außerhalb
        const inBand = rand() < .62; let x: number, y: number;
        if (inBand) { const t = rand(), off = (rand() + rand() + rand() - 1.5) * h * .13; x = ax + dx * t + nx * off; y = ay + dy * t + ny * off; }
        else { x = rand() * w; y = rand() * h; }
        const m = rand(); b.fillStyle = `rgba(255,${235 + rand() * 20 | 0},${225 + rand() * 30 | 0},${.25 + m * .6})`;
        b.fillRect(x, y, m > .97 ? 1.6 : m > .8 ? 1.1 : .7, m > .97 ? 1.6 : m > .8 ? 1.1 : .7);
      }
      twinkle = Array.from({ length: 60 }, () => ({ x: rand() * w, y: rand() * h * .75, r: .45 + rand() * .45, p: rand() * 6.28, s: .4 + rand() * 1.2 }));
    };
    let frame = 0, visible = true;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      if (frame++ % 60 === 0) visible = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sky-stars') || '1') > 0.02;
      if (!visible) return;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const s of twinkle) { const a = .15 + .5 * (.5 + .5 * Math.sin(time / 1000 * s.s + s.p)); g.fillStyle = `rgba(255,250,240,${a})`; g.beginPath(); g.arc(s.x, s.y, s.r * (.7 + .3 * a), 0, 6.283); g.fill(); }
    };
    paint();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { g.drawImage(base, 0, 0); } else raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(paint); ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [canvas, host]);
}

export function DataSky({ ctx, onPoint }: { ctx: MindContext; onPoint?: (key: string | null) => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { const find = () => setHost((prev) => { const el = document.querySelector<HTMLElement>('.ck-universe-unified .ck-space'); return el === prev ? prev : el; }); find(); const t = window.setInterval(find, 1500); return () => clearInterval(t); }, []);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useMilkyWay(canvas, host);
  const data = useMemo(() => dataPoints(ctx), [ctx]);
  const moons = useMemo(() => {
    const by = new Map<string, Datum[]>();
    data.filter((d) => d.dept).forEach((d) => { const l = by.get(d.dept!) ?? []; if (l.length < MAX_MOONS) l.push(d); by.set(d.dept!, l); });
    return by;
  }, [data]);
  const free = useMemo(() => data.filter((d) => !d.dept).slice(0, 40), [data]);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const hovered = usePlanetAim((s) => s.hovered ?? s.aimed);

  // Planeten-Aussehen: Farbe und „wie viel los ist“ an die Planeten schreiben (für Perlmutt/Lebend/Terrarium).
  const look = usePlanetLook((s) => s.look);
  useEffect(() => { document.documentElement.dataset.planetLook = look; }, [look]);
  useEffect(() => {
    const count = new Map<string, number>();
    data.forEach((d) => { if (d.dept) count.set(d.dept, (count.get(d.dept) ?? 0) + 1); });
    const paint = () => document.querySelectorAll<HTMLElement>('.ck-universe-unified .ck-planet[data-planet-key]').forEach((el) => {
      const key = el.dataset.planetKey ?? '';
      el.style.setProperty('--pl-h', String(planetHue(key)));
      el.dataset.load = planetLoad(count.get(key) ?? 0);
    });
    paint(); const t = window.setInterval(paint, 1500); return () => clearInterval(t);
  }, [data]);

  // Monde kreisen: Positionen direkt am Element, ohne React-Render pro Bild.
  useEffect(() => {
    let raf = 0; const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = (time: number) => {
      raf = requestAnimationFrame(tick);
      moons.forEach((list, dept) => {
        const orb = document.querySelector<HTMLElement>(`.ck-planet[data-planet-key="${dept}"] .glass-orb`);
        const box = orb?.getBoundingClientRect();
        list.forEach((d, i) => {
          const el = refs.current.get(d.id); if (!el) return;
          if (!box || !box.width) { el.style.opacity = '0'; el.style.visibility = 'hidden'; return; } // ohne Planet auch nicht anklickbar
          const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
          const ring = i % 3, rx = box.width / 2 + 14 + ring * 11, ry = rx * .42;
          // Auf einer Bahn laufen alle gleich schnell und gleich weit auseinander: Kein Punkt verdeckt den nächsten.
          const onRing = Math.ceil((list.length - ring) / 3), speed = (reduce ? 0 : 1) * (.05 + ring * .012) * (ring % 2 ? -1 : 1);
          const a = hash(dept) * 6.283 + ring * .7 + (Math.floor(i / 3) / onRing) * 6.283 + (time / 1000) * speed;
          const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, front = Math.sin(a) > 0;
          el.style.transform = `translate(${x}px, ${y}px) scale(${front ? 1 : .78})`;
          el.style.opacity = '1';
          el.style.visibility = 'visible';
          el.style.zIndex = front ? '3' : '1';
          el.dataset.side = front ? 'front' : 'back';
        });
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [moons]);

  const pick = (dept: string | null) => { if (dept) { usePlanetAim.getState().hover(null); usePlanetAim.getState().aim(dept); } };
  const point = (key: string) => ({ onMouseEnter: () => onPoint?.(key), onMouseLeave: () => onPoint?.(null), onFocus: () => onPoint?.(key), onBlur: () => onPoint?.(null) });
  const moonEls: React.ReactNode[] = [];
  moons.forEach((list, dept) => list.forEach((d) => moonEls.push(
    <button key={d.id} type="button" ref={(el) => { if (el) refs.current.set(d.id, el); else refs.current.delete(d.id); }}
      className="dsky__moon" data-kind={d.kind} data-lit={hovered === dept ? 'true' : undefined}
      aria-label={`${KIND_LABEL[d.kind]}: ${d.label}`} data-label={`${KIND_LABEL[d.kind]} · ${d.label}`}
      data-thing-key={d.key} {...point(d.key)} onClick={() => (ctx.links?.get(d.key) ? useThingSheet.getState().open(d.key, dept) : pick(dept))} />,
  )));

  return (
    <>
      {host ? createPortal(<canvas ref={canvas} className="dsky__milkyway" aria-hidden />, host) : <canvas ref={canvas} className="dsky__milkyway" hidden aria-hidden />}
      <div className="dsky" aria-label="Datenhimmel">
        {free.map((d) => (
          <button key={d.id} type="button" className="dsky__star" data-kind={d.kind}
            style={{ left: `${6 + d.seed * 88}%`, top: `${8 + hash(d.id + 'y') * 32}%`, ['--tw' as string]: `${3 + d.seed * 5}s` } as React.CSSProperties}
            aria-label={`${KIND_LABEL[d.kind]}: ${d.label}`} data-label={`${KIND_LABEL[d.kind]} · ${d.label}`}
            data-thing-key={d.key} {...point(d.key)} onClick={() => { if (ctx.links?.get(d.key)) useThingSheet.getState().open(d.key); }} />
        ))}
        {moonEls}
      </div>
    </>
  );
}

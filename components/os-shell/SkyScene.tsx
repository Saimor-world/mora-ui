'use client';
import { useEffect, useRef } from 'react';
import { rgb, skyAt, useSkyHour, type Sky } from '@/lib/os-prototype/skyClock';

/**
 * Der Himmel über der Erde – eine Ebene für alle Flächen.
 * Die Erde (earth-limb.webp) ist vom alten Pflaumenhimmel befreit; der Himmel
 * darüber wird je Tageszeit gemalt: Verlauf, Sonne, Atmosphärensaum. Nachts
 * gehen die Stadtlichter an (earth-lights.webp), tagsüber ist alles hell und warm.
 */
const IMG_W = 1450, IMG_H = 967, POS_Y = 0.67;
const LIMB = [1.05096460e-04, -2.82721891e-01, 6.58963796e+02]; // y = a x² + b x + c (Bildpixel)

function layout(w: number, h: number) {
  const s = Math.max(w / IMG_W, h / IMG_H);
  const ox = (w - IMG_W * s) * 0.5, oy = (h - IMG_H * s) * POS_Y;
  const limb = (x: number) => { const ix = (x - ox) / s; return oy + s * (LIMB[0] * ix * ix + LIMB[1] * ix + LIMB[2]); };
  return { s, limb };
}

function paint(c: HTMLCanvasElement, sky: Sky) {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d'); if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { s, limb } = layout(w, h);
  const yMid = limb(w / 2);
  // Himmel: oben tief, zum Horizont heller und wärmer
  const lg = g.createLinearGradient(0, 0, 0, yMid + 40);
  lg.addColorStop(0, rgb(sky.top)); lg.addColorStop(0.55, rgb(sky.mid)); lg.addColorStop(1, rgb(sky.hor));
  g.fillStyle = lg; g.fillRect(0, 0, w, h);
  // Sonne/Lichtquelle hinter dem rechten Horizont
  const sx = w * 0.76, sy = limb(sx) - 8 - sky.sun * h * 0.06;
  const r = h * (0.35 + sky.sun * 0.45);
  const rg = g.createRadialGradient(sx, sy, 0, sx, sy, r);
  rg.addColorStop(0, rgb(sky.glow, 0.55 + sky.sun * 0.35)); rg.addColorStop(0.25, rgb(sky.glow, 0.22)); rg.addColorStop(1, rgb(sky.glow, 0));
  g.globalCompositeOperation = 'screen'; g.fillStyle = rg; g.fillRect(0, 0, w, h);
  // Atmosphärensaum entlang der Erdkrümmung
  const path = () => { g.beginPath(); for (let x = -20; x <= w + 20; x += 16) { const y = limb(x); if (x === -20) g.moveTo(x, y); else g.lineTo(x, y); } };
  g.lineCap = 'round';
  for (const [lw, a] of [[s * 70, 0.10], [s * 34, 0.16], [s * 14, 0.24], [s * 5, 0.5]] as const) {
    path(); g.strokeStyle = rgb(sky.glow, a); g.lineWidth = lw; g.stroke();
  }
  path(); g.strokeStyle = rgb([255, 255, 255], 0.35 + 0.35 * sky.sun); g.lineWidth = Math.max(1, s * 1.6); g.stroke();
  g.globalCompositeOperation = 'source-over';
}

export function SkyScene() {
  const hour = useSkyHour();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const sky = skyAt(hour);

  useEffect(() => {
    const c = canvas.current; if (c) paint(c, sky);
    const root = document.documentElement.style;
    root.setProperty('--sky-stars', sky.stars.toFixed(3));
    root.setProperty('--sky-deck', rgb(sky.deck));
    root.setProperty('--sky-glow', rgb(sky.glow));
    root.setProperty('--sky-hor', rgb(sky.hor));
    root.setProperty('--sky-top', rgb(sky.top));
    root.setProperty('--sky-mid', rgb(sky.mid));
    root.setProperty('--sky-day', sky.sun.toFixed(3));
    document.documentElement.dataset.sky = sky.sun > 0.3 ? 'day' : sky.stars > 0.6 ? 'night' : 'dusk';
  });
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const ro = new ResizeObserver(() => paint(c, skyAt(hour)));
    ro.observe(c); return () => ro.disconnect();
  }, [hour]);

  const warm = sky.warm;
  const earthFilter = `brightness(${sky.earth.toFixed(3)}) saturate(${sky.sat.toFixed(3)}) sepia(${(warm * 0.28).toFixed(3)}) hue-rotate(${(-warm * 8).toFixed(1)}deg)`;
  return (
    <div className="sky" aria-hidden data-testid="sky-scene" data-hour={hour.toFixed(2)}>
      <canvas ref={canvas} className="sky__air" />
      <img className="sky__earth" src="/universe/earth-limb.webp" alt="" draggable={false} style={{ filter: earthFilter }} />
      <img className="sky__lights" src="/universe/earth-lights.webp" alt="" draggable={false} style={{ opacity: sky.lights }} />
    </div>
  );
}

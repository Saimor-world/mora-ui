'use client';
import type React from 'react';
import { deskPlace, type DeskItem } from '@/lib/mora/desk';

/**
 * „Herausziehen“ für jedes echte Objekt (Fall in der Mitte, Abteilung): Tippen bleibt Tippen,
 * Ziehen legt es als Arbeitsobjekt in den Raum. Kein Zustand im Aufrufer nötig.
 */
type Pull = { x: number; y: number; moved: boolean };
const live = new WeakMap<Element, Pull>();
export function pullHandlers(get: () => Omit<DeskItem, 'x' | 'y' | 'z'> | null) {
  return {
    onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) live.set(e.currentTarget, { x: e.clientX, y: e.clientY, moved: false }); },
    onPointerMove: (e: React.PointerEvent) => {
      const s = live.get(e.currentTarget); if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.moved && Math.hypot(dx, dy) < 12) return;
      const el = e.currentTarget as HTMLElement;
      if (!s.moved) { s.moved = true; el.setPointerCapture?.(e.pointerId); el.dataset.pulling = 'true'; }
      el.style.translate = `${dx}px ${dy}px`;
    },
    onPointerUp: (e: React.PointerEvent) => {
      const el = e.currentTarget as HTMLElement, s = live.get(el); live.delete(el);
      if (!s) return;
      el.style.translate = ''; delete el.dataset.pulling;
      if (!s.moved) return;
      const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
      el.addEventListener('click', stop, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 400);
      const o = get(); if (!o) return;
      deskPlace({ ...o, x: e.clientX / window.innerWidth - 0.08, y: e.clientY / window.innerHeight - 0.05 });
    },
    onPointerCancel: (e: React.PointerEvent) => { const el = e.currentTarget as HTMLElement; live.delete(el); el.style.translate = ''; delete el.dataset.pulling; },
  };
}

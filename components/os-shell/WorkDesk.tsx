'use client';
import React, { useRef, useState } from 'react';
import { Mail, CalendarDays, Circle, FileText, Pin, Minus, X, ArrowUpRight } from 'lucide-react';
import { deskMove, deskPin, deskRaise, deskRemove, deskWin, useDesk, type DeskItem } from '@/lib/mora/desk';
import { openWorkObject } from '@/lib/mora/openObject';
import { objectText } from '@/lib/mora/moraHome';
import { useJournal } from '@/lib/os/JournalPreview';
import type { TodaySnapshot } from '@/lib/api/todayClient';

const ICON = { mail: Mail, event: CalendarDays, task: Circle, doc: FileText } as const;
const KIND = { mail: 'Mail', event: 'Termin', task: 'Eintrag', doc: 'Dokument' } as const;
const WHERE = { mail: 'In der Post öffnen', event: 'Im Kalender öffnen', task: 'In Heute öffnen', doc: 'Als Dokument öffnen' } as const;

/** Zeiger-Ziehen mit Schwelle: Tippen bleibt Tippen. */
function useDragSession() {
  const s = useRef<{ id: string; mode: 'move' | 'size' | 'win'; x: number; y: number; moved: boolean } | null>(null);
  return s;
}

/**
 * Arbeitsobjekte im Raum.
 * Blatt: Tippen = als Fenster im Raum öffnen · Ziehen = umlegen (bleibt nach Neuladen) · Nadel = festpinnen · zu MÔRA ziehen = weglegen.
 * Fenster: Kopf ziehen = verschieben · Ecke = Größe · „–“ = Kiesel am Horizont · „×“ = schließen (das Blatt bleibt liegen).
 */
export function WorkDesk({ mora, onNavigate, snapshot }: { mora: { cx: number; cy: number; r: number }; onNavigate: (id: string) => void; snapshot: TodaySnapshot | null }) {
  const items = useDesk();
  const trial = useJournal();
  const [drag, setDrag] = useState<{ id: string; mode: 'move' | 'size' | 'win'; dx: number; dy: number; home: boolean } | null>(null);
  const start = useDragSession();
  if (!items.length) return null;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1180, vh = typeof window !== 'undefined' ? window.innerHeight : 820;
  const near = (x: number, y: number) => Math.hypot(x - mora.cx, y - mora.cy) < mora.r * 2.2;
  // Gehört das Objekt zum laufenden Fall, öffnet die volle Ansicht genau dort, wo Astras Fall-Arbeitsfläche es zeigt.
  const openFull = (o: DeskItem) => {
    if (trial && o.kind === 'task' && o.id === trial.item.task) return trial.open();
    if (trial && o.kind === 'doc' && o.id === trial.item.doc) { trial.change({ layout: 'paper' }); return trial.open(); }
    openWorkObject(o, onNavigate);
  };
  const begin = (o: DeskItem, mode: 'move' | 'size' | 'win') => (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button') && mode !== 'size') return;
    e.stopPropagation();
    start.current = { id: o.id, mode, x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); deskRaise(o.id);
  };
  const move = (o: DeskItem) => (e: React.PointerEvent) => {
    const s = start.current; if (!s || s.id !== o.id || (s.mode === 'move' && o.pinned)) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.moved && Math.hypot(dx, dy) < 8) return;
    s.moved = true; setDrag({ id: o.id, mode: s.mode, dx, dy, home: s.mode === 'move' && near(e.clientX, e.clientY) });
  };
  const end = (o: DeskItem) => (e: React.PointerEvent) => {
    const s = start.current; start.current = null; if (!s || s.id !== o.id) return;
    const dd = drag; setDrag(null);
    const fx = (e.clientX - s.x) / vw, fy = (e.clientY - s.y) / vh;
    if (s.mode === 'move') {
      if (!s.moved) { deskWin(o.id, { min: false }); return; }
      if (dd?.home) { deskRemove(o.id); return; }
      deskMove(o.id, o.x + fx, o.y + fy);
    } else if (s.moved && o.win) {
      if (s.mode === 'win') deskWin(o.id, { x: o.win.x + fx, y: o.win.y + fy });
      else deskWin(o.id, { w: o.win.w + fx, h: o.win.h + fy });
    }
  };
  const cancel = () => { start.current = null; setDrag(null); };
  const sorted = [...items].sort((a, b) => a.z - b.z);
  const pebbles = sorted.filter(o => o.win?.min);
  return <div className="au" aria-label="Arbeitsobjekte im Raum">
    {sorted.map((o: DeskItem, i: number) => {
      const Icon = ICON[o.kind];
      const d = drag?.id === o.id && drag.mode === 'move' ? drag : null;
      return <div key={o.id} className="au-sheet" role="button" tabIndex={0} data-kind={o.kind} data-pinned={o.pinned ? 'true' : undefined} data-drag={d ? 'true' : undefined} data-drop={d?.home ? 'home' : undefined}
        data-open={o.win && !o.win.min ? 'true' : undefined} data-testid={`desk-${o.id}`} aria-label={`${KIND[o.kind]} im Raum: ${o.title}`}
        style={{ left: o.x * vw, top: o.y * vh, zIndex: 20 + i, ...(d ? { translate: `${d.dx}px ${d.dy}px` } : {}) }}
        onPointerDown={begin(o, 'move')} onPointerMove={move(o)} onPointerUp={end(o)} onPointerCancel={cancel}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); deskWin(o.id, { min: false }); } if (e.key === 'Delete' || e.key === 'Backspace') deskRemove(o.id); }}>
        <span className="au-k"><Icon size={12} aria-hidden />{KIND[o.kind]}<em>{o.meta}</em></span>
        <b>{o.title}</b>
        {o.excerpt ? <p>{o.excerpt}</p> : null}
        <button type="button" className="au-pin" aria-pressed={!!o.pinned} aria-label={o.pinned ? 'Lösen' : 'Festpinnen'} title={o.pinned ? 'Lösen' : 'Festpinnen'} onClick={e => { e.stopPropagation(); deskPin(o.id); }}><Pin size={12} aria-hidden /></button>
      </div>;
    })}
    {sorted.filter(o => o.win && !o.win.min).map((o: DeskItem, i: number) => {
      const w = o.win!, Icon = ICON[o.kind], t = objectText(o, snapshot);
      const d = drag?.id === o.id && drag.mode !== 'move' ? drag : null;
      const box = { left: w.x * vw, top: w.y * vh, width: w.w * vw, height: w.h * vh };
      if (d?.mode === 'win') { box.left += d.dx; box.top += d.dy; }
      if (d?.mode === 'size') { box.width = Math.max(0.2 * vw, box.width + d.dx); box.height = Math.max(0.22 * vh, box.height + d.dy); }
      return <section key={'w' + o.id} className="au-win" role="dialog" aria-label={o.title} data-kind={o.kind} data-testid={`desk-win-${o.id}`} style={{ ...box, zIndex: 40 + i }}
        tabIndex={-1} onPointerDown={() => deskRaise(o.id)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); deskWin(o.id, null); } }}>
        <header className="au-win__head" onPointerDown={begin(o, 'win')} onPointerMove={move(o)} onPointerUp={end(o)} onPointerCancel={cancel}>
          <span className="au-k"><Icon size={12} aria-hidden />{KIND[o.kind]}<em>{t?.meta || o.meta}</em></span>
          <button type="button" aria-label="Zum Horizont legen" title="Zum Horizont legen" onClick={() => deskWin(o.id, { min: true })}><Minus size={14} aria-hidden /></button>
          <button type="button" aria-label="Fenster schließen" title="Schließen – das Blatt bleibt liegen" onClick={() => deskWin(o.id, null)}><X size={14} aria-hidden /></button>
        </header>
        <div className="au-win__body">
          <h3>{t?.head || o.title}</h3>
          {t ? t.body.map((p, k) => <p key={k}>{p}</p>) : <p className="au-win__none">Den Inhalt habe ich hier nicht – öffne es in seiner App.</p>}
        </div>
        <footer className="au-win__foot"><button type="button" onClick={() => openFull(o)}>{WHERE[o.kind]}<ArrowUpRight size={13} aria-hidden /></button></footer>
        <span className="au-win__size" aria-hidden onPointerDown={begin(o, 'size')} onPointerMove={move(o)} onPointerUp={end(o)} onPointerCancel={cancel} />
      </section>;
    })}
    {pebbles.length ? <div className="au-horizon" aria-label="Abgelegte Fenster">
      {pebbles.map(o => { const Icon = ICON[o.kind]; return <button key={'p' + o.id} type="button" className="au-pebble" data-testid={`desk-pebble-${o.id}`} title={o.title} aria-label={`Fenster zurückholen: ${o.title}`} onClick={() => deskWin(o.id, { min: false })}><Icon size={13} aria-hidden /></button>; })}
    </div> : null}
  </div>;
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';
import { attentionSignals, type MindContext } from '@/lib/mora/localMind';
import { usePlanetAim } from '@/lib/universe/planetAim';
import { NeedsList } from './NeedsList';
import { useThingSheet } from '@/features/board/ThingSheet';
import { signalKey } from '@/lib/links/signalKey';

const LINGER_MS = 260;

/**
 * Angepeilter Planet: kleine Glaskarte neben der Kugel mit dem, was dort gerade braucht.
 * Hover/Fokus zeigt sie, Klick hält sie fest, „Hineingehen“ (oder zweiter Klick) öffnet den Planeten.
 */
export function PlanetPreview({ ctx, pulse, onNavigate, night }: { ctx: MindContext; pulse: Record<string, number>; onNavigate: (id: string) => void; night?: boolean }) {
  const aimed = usePlanetAim((s) => s.aimed);
  const hovered = usePlanetAim((s) => s.hovered);
  const target = hovered ?? aimed;

  // Kurz nachklingen lassen, damit die Maus vom Planeten auf die Karte wechseln kann.
  const [shown, setShown] = useState<string | null>(target);
  useEffect(() => {
    if (target) { setShown(target); return; }
    const t = setTimeout(() => setShown(null), LINGER_MS);
    return () => clearTimeout(t);
  }, [target]);

  // Esc oder Klick ins Leere gibt den Planeten wieder frei.
  useEffect(() => {
    if (!aimed) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') usePlanetAim.getState().aim(null); };
    const down = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest('.ck-planet, .cdeck-planet, .cdeck')) usePlanetAim.getState().aim(null);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', down);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', down); };
  }, [aimed]);

  const [pos, setPos] = useState<{ x: number; y: number; side: 'left' | 'right' } | null>(null);
  const raf = useRef(0);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!shown) { setPos(null); return; }
    let last = 0;
    const tick = (t: number) => {
      raf.current = requestAnimationFrame(tick);
      if (t - last < 120) return;
      last = t;
      const orb = document.querySelector<HTMLElement>(`[data-planet-key="${shown}"] .glass-orb`) ?? document.querySelector<HTMLElement>(`[data-planet-key="${shown}"]`);
      if (!orb) return;
      const r = orb.getBoundingClientRect();
      const side = r.left + r.width / 2 > window.innerWidth * .58 ? 'left' : 'right';
      const x = side === 'right' ? r.right + 22 : r.left - 22;
      // Ganz im Bild halten: unter der Kopfleiste, über dem Pult (die Karte ist vertikal mittig verankert).
      const half = (card.current?.offsetHeight ?? 280) / 2;
      const deckTop = document.querySelector('.cdeck')?.getBoundingClientRect().top ?? window.innerHeight;
      const floor = Math.min(window.innerHeight, deckTop) - 12 - half;
      const y = Math.max(64 + half, Math.min(floor, r.top + r.height / 2));
      setPos((p) => (p && Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1 && p.side === side ? p : { x, y, side }));
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [shown]);

  const name = shown ? document.querySelector<HTMLElement>(`[data-planet-key="${shown}"]`)?.dataset.planetName ?? '' : '';
  const signals = useMemo(() => (shown ? attentionSignals(ctx).filter((s) => s.department === shown).slice(0, 3) : []), [ctx, shown]);
  // Überblick in einer Zeile, aus denselben Verknüpfungen wie die Abteilung selbst.
  const facts = useMemo(() => {
    const here = (ctx.links?.things ?? []).filter((t) => shown && t.places.includes(shown));
    const n = (kind: string) => here.filter((t) => t.kind === kind && !t.done).length, say = (c: number, one: string, many: string) => (c ? `${c} ${c === 1 ? one : many}` : '');
    return [say(n('task'), 'Aufgabe', 'Aufgaben'), say(n('mail'), 'Mail', 'Mails'), say(n('event'), 'Termin', 'Termine'), say(n('doc'), 'Dokument', 'Dokumente')].filter(Boolean).join(' · ');
  }, [ctx.links, shown]);
  if (!shown || !pos) return null;

  const enter = () => document.querySelector<HTMLElement>(`[data-planet-key="${shown}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  // Hineingehen gibt das Ziel frei: Wer zurückkommt, findet das Universe ruhig vor, nicht die alte Vorschau.
  const open = () => { usePlanetAim.getState().aim(shown); enter(); usePlanetAim.getState().aim(null); usePlanetAim.getState().hover(null); };
  const level = pulse[shown] ?? 0;

  // Über der Szene: ins OS-Root portiert (die Szene liegt sonst über dem Pult).
  const host = document.querySelector('.os-root') ?? document.body;
  return createPortal(
    <aside ref={card} className="cdeck-planet" data-tone={night ? 'night' : 'day'} data-side={pos.side} data-pinned={aimed === shown ? 'true' : undefined}
      style={{ left: pos.x, top: pos.y }} aria-label={`${name} – Vorschau`} data-testid="planet-preview"
      onMouseEnter={() => usePlanetAim.getState().hover(shown)} onMouseLeave={() => usePlanetAim.getState().hover(null)}>
      <header>
        <span>
          <small>{level > .66 ? 'Braucht dich am meisten' : level > 0 ? 'Etwas offen' : 'Ruhig'}</small>
          <strong>{name}</strong>
        </span>
        {aimed === shown ? <button type="button" className="cdeck-planet__close" onClick={() => usePlanetAim.getState().aim(null)} aria-label="Freigeben"><X size={14} aria-hidden /></button> : null}
      </header>
      {facts ? <p className="cdeck-planet__facts">{facts}</p> : null}
      <NeedsList signals={signals} onNavigate={onNavigate} onPick={(id) => { const key = signalKey(id); if (key) useThingSheet.getState().open(key, shown); }} empty="Hier ist gerade alles ruhig." />
      <button type="button" className="cdeck-planet__enter" onClick={open} data-testid="planet-preview-enter">
        Hineingehen <ArrowRight size={14} aria-hidden />
      </button>
    </aside>,
    host,
  );
}

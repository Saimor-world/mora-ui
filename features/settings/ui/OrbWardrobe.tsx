'use client';
import React, { useState } from 'react';
import { Surface, Text } from '@/components/os-kit';
import { JadeMora } from '@/components/world/JadeMora';
import {
  DEFAULT_ORB_WARDROBE, ORB_COMPANIONS, ORB_LIGHTS, ORB_RINGS, sameOrbWardrobe, useOrbWardrobe,
  type OrbOption, type OrbWardrobe,
} from '@/lib/mora/orbWardrobe';

type Key = keyof OrbWardrobe;
const GROUPS: { key: Key; title: string; options: OrbOption<string>[] }[] = [
  { key: 'light', title: 'Licht', options: ORB_LIGHTS },
  { key: 'ring', title: 'Ring', options: ORB_RINGS },
  { key: 'companion', title: 'Begleiter', options: ORB_COMPANIONS },
];

/**
 * Garderobe für die Glaskugel. Drei ruhige Entscheidungen statt sieben Pixel-Kategorien:
 * Licht, Ring, Begleiter. Zeigen = Vorschau auf der Bühne, Klicken = anziehen (lokal gespeichert).
 */
export function OrbWardrobe() {
  const [w, save] = useOrbWardrobe();
  const [hover, setHover] = useState<OrbWardrobe | null>(null);
  const shown = hover ?? w;
  const label = (k: Key) => GROUPS.find((g) => g.key === k)!.options.find((o) => o.id === shown[k])?.name;
  return (
    <Surface padding={5} data-testid="orb-wardrobe" className="os-wd os-orbwd">
      <header className="os-orbwd__head">
        <Text variant="eyebrow">Garderobe · MÔRA</Text>
        <Text variant="meta">Was sie trägt, sieht man überall: im Dock, auf der Bühne, in jedem Raum.</Text>
      </header>
      <div className="os-orbwd__body">
        <div className="os-wd__stage os-orbwd__stage" onPointerLeave={() => setHover(null)}>
          <JadeMora size={190} wardrobe={shown} active />
          <div className="os-wd__chip" data-on={hover ? 'true' : undefined} role="status" aria-live="polite">
            {hover ? 'Vorschau · ' : ''}{label('light')} · {label('ring')} · {label('companion')}
          </div>
        </div>
        <div className="os-orbwd__groups">
          {GROUPS.map((g) => (
            <section key={g.key} className="os-orbwd__group" aria-label={g.title} onPointerLeave={() => setHover(null)}>
              <span className="os-wd__label">{g.title}</span>
              <div className="os-orbwd__row">
                {g.options.map((o) => {
                  const next = { ...w, [g.key]: o.id } as OrbWardrobe;
                  return (
                    <button key={o.id} type="button" className="os-wd__card os-orbwd__card" aria-pressed={w[g.key] === o.id}
                      onClick={() => { save(next); setHover(null); }} onPointerEnter={() => setHover(next)} onFocus={() => setHover(next)} onBlur={() => setHover(null)}
                      title={o.hint} data-testid={`orbwd-${g.key}-${o.id}`}>
                      <span className="os-orbwd__thumb"><JadeMora size={46} wardrobe={{ ...DEFAULT_ORB_WARDROBE, ...(g.key === 'light' ? {} : { light: w.light }), [g.key]: o.id } as OrbWardrobe} /></span>
                      <span className="os-wd__name">{o.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <div className="os-wd__bar">
            <button type="button" onClick={() => save(DEFAULT_ORB_WARDROBE)} disabled={sameOrbWardrobe(w, DEFAULT_ORB_WARDROBE)} data-testid="orbwd-reset">Zurücksetzen</button>
          </div>
        </div>
      </div>
    </Surface>
  );
}

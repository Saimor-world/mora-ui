'use client';
import React from 'react';
import type { SpiritMood } from './MoraSpirit';
import { useOrbWardrobe, type OrbWardrobe } from '@/lib/mora/orbWardrobe';

export const JADE_MORA_SRC = '/mora/jade-light.webp';

/**
 * MÔRA als grüne Glaskugel – die einzige MÔRA-Figur im OS. Trägt weiter `px-mora`.
 * Die Glaskugel-Garderobe (Licht, Ring, Begleiter) wird hier gezeichnet; `wardrobe` überschreibt
 * die gespeicherte Auswahl (Vorschau in den Einstellungen). Begleiter erscheinen erst ab 40 px.
 */
export function JadeMora({ size, mood = 'idle', mark = false, active = false, wardrobe }: { size: number; mood?: SpiritMood; mark?: boolean; active?: boolean; wardrobe?: OrbWardrobe }) {
  const [mine] = useOrbWardrobe();
  const w = wardrobe ?? mine;
  const companion = size >= 40 ? w.companion : 'none';
  return (
    <span
      className={`px-mora jade-mora${mark ? ' px-mora--mark' : ''}`}
      data-mood={mood}
      data-testid={mark ? 'mora-mark' : undefined}
      data-active={active ? 'true' : undefined}
      data-light={w.light}
      data-ring={w.ring}
      data-companion={companion}
      style={{ width: size, height: size, ['--orb' as string]: `${size}px` } as React.CSSProperties}
      aria-hidden
    >
      <span className="jade-mora__glow" />
      {w.ring !== 'none' ? <span className="jade-mora__ring jade-mora__ring--back" /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={JADE_MORA_SRC} alt="" width={size} height={size} draggable={false} />
      {w.ring !== 'none' ? <span className="jade-mora__ring jade-mora__ring--front" /> : null}
      {companion !== 'none' ? (
        <span className="jade-mora__companions">{Array.from({ length: companion === 'mond' ? 1 : companion === 'funken' ? 3 : 7 }, (_, i) => <i key={i} style={{ ['--i' as string]: i } as React.CSSProperties} />)}</span>
      ) : null}
    </span>
  );
}

/** Compact representation of the same glass orb; no separate character. */
export function JadeMoraMark({ size = 28, active = false, wardrobe }: { size?: number; active?: boolean; wardrobe?: OrbWardrobe }) {
  return <JadeMora size={size} mark active={active} wardrobe={wardrobe} />;
}

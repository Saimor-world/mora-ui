import React from 'react';
import type { SpiritMood } from './MoraSpirit';

export const JADE_MORA_SRC = '/mora/jade-light.webp';

/** MÔRA als runde Jade (Variante 01). Trägt weiter `px-mora`: genau eine MÔRA-Figur im OS. */
export function JadeMora({ size, mood = 'idle', mark = false, active = false }: { size: number; mood?: SpiritMood; mark?: boolean; active?: boolean }) {
  const w = size;
  return (
    <span className={`px-mora jade-mora${mark ? ' px-mora--mark' : ''}`} data-mood={mood} data-testid={mark ? 'mora-mark' : undefined} data-active={active ? 'true' : undefined} style={{ width: w, height: size }} aria-hidden>
      <span className="jade-mora__glow" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={JADE_MORA_SRC} alt="" width={w} height={size} draggable={false} />
    </span>
  );
}

/** Compact representation of the same Jade identity; no separate character. */
export function JadeMoraMark({ size = 28, active = false }: { size?: number; active?: boolean }) {
  return <JadeMora size={size} mark active={active} />;
}

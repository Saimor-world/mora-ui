import React from 'react';
import type { SpiritMood } from './MoraSpirit';

export const JADE_MORA_SRC = '/mora/jade-light.webp';

/** MÔRA als runde Jade (Variante 01). Trägt weiter `px-mora`: genau eine MÔRA-Figur im OS. */
export function JadeMora({ size, mood = 'idle', mark = false, active = false, holo = false }: { size: number; mood?: SpiritMood; mark?: boolean; active?: boolean; holo?: boolean }) {
  const w = size;
  if (holo) return (
    // Hologramm im Dock: randlos im eigenen Becken, atmet, driftet, inneres Licht, Scanlinien.
    <span className="px-mora jade-mora jade-mora--holo" data-mood={mood} data-active={active ? 'true' : undefined} style={{ width: w, height: size }} aria-hidden>
      <span className="jm-halo" />
      <span className="jm-drift"><span className="jm-disc">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={JADE_MORA_SRC} alt="" width={w} height={size} draggable={false} />
        <span className="jm-l1" /><span className="jm-l2" /><span className="jm-scan" />
      </span></span>
    </span>
  );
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

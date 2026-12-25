import React from 'react';
import { JadeMoraMark } from '@/components/world/JadeMora';
import { cx } from './cx';

export interface MoraStoneProps {
  size?: number;
  thinking?: boolean;
  /** Halo glow behind MÔRA. */
  halo?: boolean;
  /** Kept for callers; the glass orb has no face. */
  face?: boolean;
  className?: string;
  label?: string;
}

/**
 * MÔRA presence in small places (chat, sources, status lines): the green glass orb from the Universe dock,
 * with a halo and the thinking state. The pixel figure and the jade figurine are retired.
 */
export function MoraStone({ size = 30, thinking = false, halo = true, className, label }: MoraStoneProps) {
  return (
    <span
      className={cx('os-mora-stone', halo && 'os-mora-stone--halo', thinking && 'os-mora-stone--thinking', className)}
      style={{ width: size, height: size }}
      data-testid="mora-stone"
      data-thinking={thinking ? 'true' : 'false'}
      data-face="false"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <JadeMoraMark size={size} active={thinking} />
    </span>
  );
}

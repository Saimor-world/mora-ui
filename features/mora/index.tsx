'use client';
import React from 'react';
import type { FeatureSurfaceProps } from '../types';
import { MoraStage } from './ui/MoraStage';

/**
 * Die MÔRA-Seite ist kein zweiter Chat mehr: Sie öffnet MÔRAs eines Zuhause (dieselbe Fläche wie Pult, Pille und ⌘J).
 * Schließen führt zurück ins Universe.
 */
export default function MoraSurface({ navigate }: FeatureSurfaceProps) {
  return (
    <div data-testid="feature-mora">
      <MoraStage navigate={navigate} onClose={() => navigate('universe')} />
    </div>
  );
}

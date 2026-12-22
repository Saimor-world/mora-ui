'use client';
import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SkyScene } from '@/components/os-shell/SkyScene';
import { JADE_MORA_SRC } from '@/components/world/JadeMora';
import './demo-door.css';

/** Einstieg der Demo: derselbe Himmel wie im OS, damit Tür und Haus zusammengehören. */
export function DemoSky() {
  return <div className="ddoor-sky" aria-hidden><SkyScene /></div>;
}

export function DemoDoor({ onLogin }: { onLogin: () => void }) {
  return (
    <section className="ddoor" aria-labelledby="ddoor-title" data-testid="demo-door">
      {/* eslint-disable-next-line @next/next/no-img-element -- Pixel-Sprite */}
      <img className="ddoor__mora" src={JADE_MORA_SRC} alt="" width={104} height={104} draggable={false} />
      <p className="ddoor__kicker">SAIMÔR OS · Demo</p>
      <h1 id="ddoor-title">Café Morgenrot</h1>
      <p className="ddoor__text">Mit deinem Demo-Zugang ins Beispielunternehmen</p>
      <button type="button" onClick={onLogin}>Anmelden<ArrowRight size={18} aria-hidden /></button>
      <small>Firma, Menschen und Zahlen sind erfunden.</small>
    </section>
  );
}

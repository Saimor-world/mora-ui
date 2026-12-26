'use client';
import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SkyScene } from '@/components/os-shell/SkyScene';
import { JADE_MORA_SRC } from '@/components/world/JadeMora';
import './entry-door.css';

/** Derselbe Himmel wie im OS, damit Tür und Haus zusammengehören. */
export function EntrySky() {
  // Erst im Browser: Der Server kennt die Uhrzeit hier nicht und würde immer Mittag malen.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <div className="door-sky" aria-hidden>{mounted && <SkyScene />}</div>;
}

type EntryDoorProps = {
  demo: boolean;
  text: string;
  /** Vorname aus einer früheren Sitzung auf diesem Gerät. */
  name?: string | null;
  onLogin: () => void;
  /** Gesetzt, wenn auf diesem Gerät noch eine Sitzung läuft. */
  onContinue?: () => void;
  onLogout?: () => void;
  busy?: boolean;
  onDevLogin?: () => void;
};

/** Die eine Tür ins OS, für Demo und HQ. */
export function EntryDoor({ demo, text, name, onLogin, onContinue, onLogout, busy, onDevLogin }: EntryDoorProps) {
  return (
    <section className="door" aria-labelledby="door-title" data-testid="entry-door">
      {/* eslint-disable-next-line @next/next/no-img-element -- kleines festes Markenbild */}
      <img className="door__mora" src={JADE_MORA_SRC} alt="" width={104} height={104} draggable={false} />
      <p className="door__kicker">{demo ? 'SAIMÔR OS · Demo' : 'SAIMÔR OS'}</p>
      <h1 id="door-title">{name ? `Willkommen, ${name}` : demo ? 'Café Morgenrot' : 'Willkommen'}</h1>
      <p className="door__text">{text}</p>
      <button type="button" onClick={onContinue ?? onLogin} disabled={busy}>{onContinue ? 'Fortsetzen' : 'Anmelden'}<ArrowRight size={18} aria-hidden /></button>
      {onLogout && <button type="button" className="door__quiet" onClick={onLogout}>Abmelden</button>}
      {demo && <small>Firma, Menschen und Zahlen sind erfunden.</small>}
      {onDevLogin && <button type="button" className="door__quiet" onClick={onDevLogin}>Dev Master Login (HQ Admin)</button>}
    </section>
  );
}

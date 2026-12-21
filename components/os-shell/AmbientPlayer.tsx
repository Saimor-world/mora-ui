'use client';
import { useEffect, useRef } from 'react';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useSkyHour } from '@/lib/os-prototype/skyClock';
import { getBlob, tracksFor, useMusicStore } from '@/lib/os-prototype/musicStore';
import type { AmbientEngine } from '@/lib/os-prototype/ambientEngine';
import type { SceneId } from '@/lib/os-prototype/scene';

/**
 * Musik zur Himmelsuhr. Aus ist der Standard; Start nur durch eine Nutzer-Geste.
 * Zwei Quellen (lib/os-prototype/musicStore.ts):
 *  gen     – SAIMÔR-Klang, live erzeugt, Stil wählbar; „Tageslauf“ blendet mit dem Himmel
 *  own     – eigene Dateien aus dem Browser-Speicher, je Tageszeit zuordenbar, mit Überblendung
 */
export function AmbientPlayer({ phase }: { phase: SceneId }) {
  const on = useOsShellStore((s) => s.audioOn);
  const volume = useOsShellStore((s) => s.audioVolume);
  const source = useMusicStore((s) => s.source);
  return (
    <>
      <GenPlayer active={on && source === 'gen'} volume={volume} />
      <OwnPlayer active={on && source === 'own'} volume={volume} phase={phase} />
    </>
  );
}

function GenPlayer({ active, volume }: { active: boolean; volume: number }) {
  const style = useMusicStore((s) => s.style);
  const hour = useSkyHour();
  const engine = useRef<AmbientEngine | null>(null);
  const lastHour = useRef(hour);
  lastHour.current = hour;

  useEffect(() => {
    if (!active) { engine.current?.stop(); return; }
    let cancelled = false;
    void import('@/lib/os-prototype/ambientEngine').then(({ AmbientEngine }) => {
      if (cancelled) return;
      if (!engine.current) engine.current = new AmbientEngine();
      const e = engine.current;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      e.setVolume(volume * (reduced ? 0.7 : 1));
      e.setStyle(style);
      e.setHour(lastHour.current, 0.1);
      e.start();
      if (e.state === 'suspended') resumeOnGesture(() => e.resume());
    });
    return () => { cancelled = true; };
  }, [active, volume, style]);

  useEffect(() => { if (active && engine.current) engine.current.setHour(hour, 6); }, [active, Math.round(hour * 20)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { engine.current?.dispose(); engine.current = null; }, []);
  return null;
}

/** Eigene Musik: zwei Audio-Elemente, die weich ineinander blenden. */
function OwnPlayer({ active, volume, phase }: { active: boolean; volume: number; phase: SceneId }) {
  const tracks = useMusicStore((s) => s.tracks);
  const playlists = useMusicStore((s) => s.playlists);
  const playing = useMusicStore((s) => s.playing);
  const shuffle = useMusicStore((s) => s.shuffle);
  const skipToken = useMusicStore((s) => s.skipToken);
  const decks = useRef<HTMLAudioElement[]>([]);
  const cur = useRef(0);
  const playingId = useRef<string | null>(null);
  const urls = useRef<string[]>([]);
  const fades = useRef<number[]>([]);

  const fade = (a: HTMLAudioElement, to: number, ms: number, done?: () => void) => {
    const from = a.volume, t0 = performance.now();
    const id = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { window.clearInterval(id); done?.(); }
    }, 50);
    fades.current.push(id);
  };

  const pick = (exclude: string | null) => {
    const list = tracksFor(useMusicStore.getState(), phase);
    if (!list.length) return null;
    if (useMusicStore.getState().shuffle) { const pool = list.length > 1 ? list.filter((t) => t.id !== exclude) : list; return pool[Math.floor(Math.random() * pool.length)]; }
    const i = list.findIndex((t) => t.id === exclude);
    return list[(i + 1) % list.length];
  };

  const playNext = async () => {
    const t = pick(playingId.current);
    if (!t) { useMusicStore.getState().setNowPlaying(null); return; }
    const blob = await getBlob(t.id).catch(() => null);
    if (!blob) { useMusicStore.getState().removeTrack(t.id); return; }
    if (!decks.current.length) decks.current = [new Audio(), new Audio()];
    const old = decks.current[cur.current];
    cur.current = 1 - cur.current;
    const a = decks.current[cur.current];
    if (urls.current[cur.current]) URL.revokeObjectURL(urls.current[cur.current]);
    urls.current[cur.current] = URL.createObjectURL(blob);
    a.src = urls.current[cur.current]; a.volume = 0;
    a.onended = () => { void playNext(); };
    playingId.current = t.id;
    useMusicStore.getState().setNowPlaying(t.name);
    try { await a.play(); } catch { resumeOnGesture(() => a.play()); }
    fade(a, volume, 2500);
    if (!old.paused) fade(old, 0, 2500, () => old.pause());
  };

  // an/aus, Lautstärke
  useEffect(() => {
    if (!active) {
      for (const a of decks.current) if (!a.paused) fade(a, 0, 1200, () => a.pause());
      if (!active) useMusicStore.getState().setNowPlaying(null);
      return;
    }
    const a = decks.current[cur.current];
    if (a && a.src && !a.ended && playingId.current) { if (a.paused) void a.play().catch(() => undefined); fade(a, volume, 800); }
    else void playNext();
  }, [active, volume]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tageszeit gewechselt: passt der laufende Titel nicht mehr, weich wechseln
  useEffect(() => {
    if (!active || !playingId.current) return;
    const list = tracksFor({ tracks, playlists, playing }, phase);
    if (!list.some((t) => t.id === playingId.current)) void playNext();
  }, [phase, tracks, playlists, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (active && skipToken) void playNext(); }, [skipToken]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (active && !playingId.current && tracks.length) void playNext(); }, [tracks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  void shuffle;

  useEffect(() => () => {
    fades.current.forEach((id) => window.clearInterval(id));
    decks.current.forEach((a) => a.pause());
    urls.current.forEach((u) => u && URL.revokeObjectURL(u));
  }, []);
  return null;
}

function resumeOnGesture(fn: () => unknown) {
  const go = () => { void Promise.resolve(fn()).catch(() => undefined); window.removeEventListener('pointerdown', go); };
  window.addEventListener('pointerdown', go);
}

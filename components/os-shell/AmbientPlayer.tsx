'use client';
import { songById } from '@/lib/music/catalog';
import { useEffect, useRef } from 'react';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useSkyHour } from '@/lib/os-prototype/skyClock';
import { getBlob, tracksFor, useMusicStore } from '@/lib/os-prototype/musicStore';
import type { AmbientEngine } from '@/lib/os-prototype/ambientEngine';
import type { SceneId } from '@/lib/os-prototype/scene';

/**
 * Musik zur Himmelsuhr. Aus ist der Standard; Start nur durch eine Nutzer-Geste.
 * Drei Quellen (lib/os-prototype/musicStore.ts):
 *  gen     – SAIMÔR-Klang, live erzeugt, Stil wählbar; „Tageslauf“ blendet mit dem Himmel
 *  bibliothek – endliche Kompositionen mit festen Motiven
 *  own     – eigene Dateien aus dem Browser-Speicher, je Tageszeit zuordenbar, mit Überblendung
 */
export function AmbientPlayer({ phase }: { phase: SceneId }) {
  const on = useOsShellStore((s) => s.audioOn);
  const volume = useOsShellStore((s) => s.audioVolume);
  const source = useMusicStore((s) => s.source);
  return (
    <>
      <GenPlayer active={on && source === 'gen'} volume={volume} />
      <OwnPlayer active={on && source !== 'gen'} volume={volume} phase={phase} />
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
  const source = useMusicStore(s => s.source);
  const engine = useRef<AmbientEngine | null>(null);
  const epoch = useRef(0);
  const lastSkip = useRef(-1);
  const currentPhase = useRef(phase);
  currentPhase.current = phase;
  const level = useRef(volume);
  level.current = volume;
  const skipToken = useMusicStore((s) => s.skipToken);
  const decks = useRef<HTMLAudioElement[]>([]);
  const cur = useRef(0);
  const playingId = useRef<string | null>(null);
  const urls = useRef<string[]>([]);
  const fades = useRef(new Map<HTMLAudioElement, number>());

  const fade = (a: HTMLAudioElement, to: number, ms: number, done?: () => void) => {
    window.clearInterval(fades.current.get(a));
    const from = a.volume, t0 = performance.now();
    const id = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { window.clearInterval(id); done?.(); }
    }, 50);
    fades.current.set(a, id);
  };

  const pick = (exclude: string | null) => {
    const list = tracksFor(useMusicStore.getState(), currentPhase.current);
    if (!list.length) return null;
    if (useMusicStore.getState().shuffle) { const pool = list.length > 1 ? list.filter((t) => t.id !== exclude) : list; return pool[Math.floor(Math.random() * pool.length)]; }
    const i = list.findIndex((t) => t.id === exclude);
    return list[(i + 1) % list.length];
  };

  const playNext = async () => {
    const token = ++epoch.current;
    const t = pick(playingId.current);
    const store = useMusicStore.getState();
    const ended = () => {
      if (token !== epoch.current || !useOsShellStore.getState().audioOn || useMusicStore.getState().source !== store.source) return;
      if (store.source === 'bibliothek' && store.selection) store.nextSong();
      else void playNext();
    };
    engine.current?.dispose();
    engine.current = null;
    playingId.current = null;
    const song = t && songById.get(t.id);
    for (const deck of decks.current) {
      deck.onended = null;
      if ((song || !t) && !deck.paused) fade(deck, 0, 350, () => deck.pause());
    }
    if (song) {
      const { AmbientEngine } = await import('@/lib/os-prototype/ambientEngine');
      if (token !== epoch.current) return;
      const e = new AmbientEngine(song, ended);
      engine.current = e;
      playingId.current = song.id;
      e.setVolume(level.current);
      e.start();
      if (e.state === 'suspended') resumeOnGesture(() => engine.current === e && useOsShellStore.getState().audioOn && e.resume());
      store.setNowPlaying(song.title);
      return;
    }
    if (!t) { useMusicStore.getState().setNowPlaying(null); return; }
    const blob = await getBlob(t.id).catch(() => null);
    if (token !== epoch.current) return;
    if (!blob) { useMusicStore.getState().removeTrack(t.id); return; }
    if (!decks.current.length) decks.current = [new Audio(), new Audio()];
    const old = decks.current[cur.current];
    cur.current = 1 - cur.current;
    const a = decks.current[cur.current];
    if (urls.current[cur.current]) URL.revokeObjectURL(urls.current[cur.current]);
    urls.current[cur.current] = URL.createObjectURL(blob);
    a.src = urls.current[cur.current]; a.volume = 0;
    a.onended = ended;
    playingId.current = t.id;
    useMusicStore.getState().setNowPlaying(t.name);
    try { await a.play(); } catch { resumeOnGesture(() => token === epoch.current && useOsShellStore.getState().audioOn && a.play()); }
    if (token !== epoch.current) return;
    fade(a, level.current, 2500);
    if (!old.paused) fade(old, 0, 2500, () => old.pause());
  };

  useEffect(() => {
    const state = useMusicStore.getState();
    if (!active) {
      if (!playingId.current) ++epoch.current;
      if (engine.current) void engine.current.pauseSong();
      for (const a of decks.current) if (!a.paused) fade(a, 0, 350, () => a.pause());
      state.setNowPlaying(null);
      return;
    }
    const current = tracksFor(state, phase).find(t => t.id === playingId.current);
    const changed = lastSkip.current !== skipToken;
    lastSkip.current = skipToken;
    if (changed || !current) {
      void playNext();
      return;
    }
    state.setNowPlaying(current.name);
    if (engine.current) void engine.current.resume().catch(() => undefined);
    else {
      const a = decks.current[cur.current];
      if (a?.ended) { void playNext(); return; }
      if (a?.paused) void a.play().catch(() => undefined);
      if (a) fade(a, level.current, 350);
    }
  }, [active, source, phase, tracks, playlists, playing, skipToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!active) return;
    if (engine.current) engine.current.setVolume(volume);
    else if (decks.current[cur.current]) fade(decks.current[cur.current], volume, 350);
  }, [active, volume]);

  useEffect(() => () => {
    ++epoch.current;
    engine.current?.dispose();
    engine.current = null;
    playingId.current = null;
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

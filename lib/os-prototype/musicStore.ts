'use client';
import { catalog, songById } from '../music/catalog';
import { create } from 'zustand';
import type { SceneId } from './scene';

/**
 * Musik im OS: drei Quellen.
 *  bibliothek – komponierte Titel aus lokalen Rezepten
 *  gen – SAIMÔR-Klang, live erzeugt, mit wählbarem Stil
 *  own – eigene Dateien in eigenen Playlists; liegen nur in diesem Browser (IndexedDB)
 * Eine Playlist kann einer Tageszeit gehören – dann spielt sie automatisch, wenn der Himmel dort ist.
 */
export type MusicSource = 'gen' | 'own' | 'bibliothek';
export type GenStyle = 'tageslauf' | 'fokus' | 'morgen' | 'lounge' | 'ruhe' | 'retro' | 'regen';
export type TrackSlot = 'immer' | SceneId;
export type PlaylistSlot = 'manuell' | TrackSlot;
export type OwnTrack = { id: string; name: string; size: number };
export type Playlist = { id: string; name: string; slot: PlaylistSlot; trackIds: string[] };

export const GEN_STYLES: Array<{ id: GenStyle; label: string; hint: string }> = [
  { id: 'tageslauf', label: 'Tageslauf', hint: 'folgt dem Himmel: Morgen, Tag, Abend, Nacht' },
  { id: 'fokus', label: 'Fokus', hint: 'Marimba und leiser Puls' },
  { id: 'morgen', label: 'Morgenglas', hint: 'Glocken, viel Luft' },
  { id: 'lounge', label: 'Lounge', hint: 'E-Piano, Besen, warmer Bass' },
  { id: 'ruhe', label: 'Tiefe Ruhe', hint: 'Flächen, kaum Töne' },
  { id: 'retro', label: 'Phosphor', hint: 'alte Synthesizer, Bandleiern' },
  { id: 'regen', label: 'Regen & Klavier', hint: 'Regen am Fenster, Klavier' },
];
export const SLOT_LABEL: Record<PlaylistSlot, string> = { manuell: 'Nur von Hand', immer: 'Immer', flow: 'Morgens', build: 'Tagsüber', lounge: 'Abends', night: 'Nachts' };

const LS = 'saimor_os_music';
type Persisted = { source: MusicSource; style: GenStyle; tracks: OwnTrack[]; playlists: Playlist[]; playing: 'auto' | string; shuffle: boolean };
const DEFAULTS: Persisted = { source: 'gen', style: 'tageslauf', tracks: [], playlists: [], playing: 'auto', shuffle: true };
const uid = (p: string) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

function load(): Persisted {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    type Legacy = OwnTrack & { slot?: TrackSlot };
    const raw = JSON.parse(localStorage.getItem(LS) || '{}') as Omit<Partial<Persisted>, 'tracks' | 'source'> & { tracks?: Legacy[]; source?: string };
    const out: Persisted = { ...DEFAULTS, ...raw, source: raw.source === 'own' || raw.source === 'bibliothek' ? raw.source : 'gen' } as Persisted;
    // Übernahme: frühere Tageszeit-Zuordnung je Titel → Playlists je Tageszeit
    if (!raw.playlists && raw.tracks?.some((t) => t.slot && t.slot !== 'immer')) {
      const by = new Map<TrackSlot, string[]>();
      for (const t of raw.tracks) { const k = t.slot ?? 'immer'; by.set(k, [...(by.get(k) ?? []), t.id]); }
      out.playlists = [...by].map(([slot, ids]) => ({ id: uid('p'), name: SLOT_LABEL[slot], slot, trackIds: ids }));
    }
    out.tracks = (raw.tracks ?? []).map(({ id, name, size }) => ({ id, name, size }));
    return out;
  } catch { return DEFAULTS; }
}

type MusicState = Persisted & {
  selection: string | null;
  queue: string[];
  selectSong(id: string | null, queue?: string[]): void;
  nextSong(): void;
  nowPlaying: string | null;
  skipToken: number;
  setSource(s: MusicSource): void;
  setStyle(s: GenStyle): void;
  setShuffle(v: boolean): void;
  setPlaying(p: 'auto' | string): void;
  addTracks(t: OwnTrack[], toPlaylist?: string | null): void;
  removeTrack(id: string): void;
  createPlaylist(name: string): string;
  renamePlaylist(id: string, name: string): void;
  setPlaylistSlot(id: string, slot: PlaylistSlot): void;
  deletePlaylist(id: string): void;
  toggleInPlaylist(playlistId: string, trackId: string): void;
  setNowPlaying(n: string | null): void;
  skip(): void;
};

export const useMusicStore = create<MusicState>((set, get) => {
  const save = () => { const { source, style, tracks, playlists, playing, shuffle } = get(); try { localStorage.setItem(LS, JSON.stringify({ source, style, tracks, playlists, playing, shuffle })); } catch { /* voll/privat */ } };
  const up = (p: Partial<MusicState>) => { set(p); save(); };
  const mapPl = (id: string, f: (p: Playlist) => Playlist) => up({ playlists: get().playlists.map((p) => (p.id === id ? f(p) : p)) });
  return {
    ...load(),
    selection: null,
    queue: [],
    selectSong: (selection, queue = []) => set({ selection, queue, skipToken: get().skipToken + 1 }),
    nextSong: () => {
      const { selection, queue, selectSong } = get();
      const next = selection && queue[queue.indexOf(selection) + 1];
      selectSong(next || null, next ? queue : []);
    },
    nowPlaying: null,
    skipToken: 0,
    setSource: (source) => up({ source }),
    setStyle: (style) => up({ style }),
    setShuffle: (shuffle) => up({ shuffle }),
    setPlaying: (playing) => { up({ playing }); set({ skipToken: get().skipToken + 1 }); },
    addTracks: (t, toPlaylist) => up({
      tracks: [...get().tracks, ...t],
      playlists: toPlaylist ? get().playlists.map((p) => (p.id === toPlaylist ? { ...p, trackIds: [...p.trackIds, ...t.map((x) => x.id)] } : p)) : get().playlists,
    }),
    removeTrack: (id) => { up({ tracks: get().tracks.filter((x) => x.id !== id), playlists: get().playlists.map((p) => ({ ...p, trackIds: p.trackIds.filter((t) => t !== id) })) }); void deleteBlob(id); },
    createPlaylist: (name) => { const id = uid('p'); up({ playlists: [...get().playlists, { id, name: name.trim() || 'Neue Playlist', slot: 'manuell', trackIds: [] }] }); return id; },
    renamePlaylist: (id, name) => mapPl(id, (p) => ({ ...p, name })),
    setPlaylistSlot: (id, slot) => mapPl(id, (p) => ({ ...p, slot })),
    deletePlaylist: (id) => up({ playlists: get().playlists.filter((p) => p.id !== id), playing: get().playing === id ? 'auto' : get().playing }),
    toggleInPlaylist: (pid, tid) => mapPl(pid, (p) => ({ ...p, trackIds: p.trackIds.includes(tid) ? p.trackIds.filter((t) => t !== tid) : [...p.trackIds, tid] })),
    setNowPlaying: (nowPlaying) => set({ nowPlaying }),
    skip: () => set({ skipToken: get().skipToken + 1 }),
  };
});

/**
 * Was jetzt läuft: eine gewählte Playlist; sonst automatisch die Playlists der
 * Tageszeit, sonst die „immer“-Playlists, sonst alle eigenen Titel.
 */
export function tracksFor(state: Pick<Persisted, 'tracks' | 'playlists' | 'playing'> & { source?: MusicSource; selection?: string | null }, phase: SceneId): OwnTrack[] {
  if (state.source === 'bibliothek') {
    const chosen = state.selection && songById.get(state.selection);
    return chosen ? [chosen] : catalog.filter(s => s.moods.includes(phase));
  }
  const byId = new Map(state.tracks.map((t) => [t.id, t]));
  const of = (pls: Playlist[]) => [...new Set(pls.flatMap((p) => p.trackIds))].map((id) => byId.get(id) ?? songById.get(id)).filter(Boolean) as OwnTrack[];
  if (state.playing !== 'auto') { const pl = state.playlists.find((p) => p.id === state.playing); if (pl) return of([pl]); }
  const now = of(state.playlists.filter((p) => p.slot === phase));
  if (now.length) return now;
  const always = of(state.playlists.filter((p) => p.slot === 'immer'));
  return always.length ? always : state.tracks;
}

// ── IndexedDB: eigene Audiodateien bleiben lokal im Browser ──────────────────
const DB = 'saimor-music', STORE = 'tracks';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function putBlob(id: string, blob: Blob) {
  const d = await db();
  await new Promise<void>((res, rej) => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(blob, id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
export async function getBlob(id: string): Promise<Blob | null> {
  const d = await db();
  return new Promise((res, rej) => { const r = d.transaction(STORE).objectStore(STORE).get(id); r.onsuccess = () => res((r.result as Blob) ?? null); r.onerror = () => rej(r.error); });
}
export async function deleteBlob(id: string) {
  try { const d = await db(); await new Promise<void>((res) => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = () => res(); tx.onerror = () => res(); }); } catch { /* egal */ }
}

/** Dateien aufnehmen: nur Audio, lokal speichern, Namen ohne Endung. */
export async function importFiles(files: FileList | File[]): Promise<OwnTrack[]> {
  const out: OwnTrack[] = [];
  for (const f of Array.from(files)) {
    if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i.test(f.name)) continue;
    const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    await putBlob(id, f);
    out.push({ id, name: f.name.replace(/\.[^.]+$/, ''), size: f.size });
  }
  return out;
}

'use client';
import { useRef, useState } from 'react';
import { Check, Music, Pause, Play, Plus, Shuffle, SkipForward, Trash2 } from 'lucide-react';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { GEN_STYLES, SLOT_LABEL, importFiles, useMusicStore, type MusicSource, type PlaylistSlot } from '@/lib/os-prototype/musicStore';

const SOURCES: Array<{ id: MusicSource; label: string }> = [
  { id: 'gen', label: 'SAIMÔR-Klang' },
  { id: 'own', label: 'Eigene Musik' },
];
const SLOTS: PlaylistSlot[] = ['manuell', 'immer', 'flow', 'build', 'lounge', 'night'];

/** Musik: SAIMÔR-Klang oder eigene Playlists. Alles bleibt lokal im Browser. */
export function MusicPanel() {
  const on = useOsShellStore((s) => s.audioOn);
  const volume = useOsShellStore((s) => s.audioVolume);
  const m = useMusicStore();
  const shell = useOsShellStore.getState();
  return (
    <section className="os-cc__card os-cc__card--wide music" data-testid="cc-music">
      <div className="music__head">
        <span className="music__eyebrow"><Music size={13} aria-hidden /> Musik{on && m.nowPlaying && m.source === 'own' ? <em> · {m.nowPlaying}</em> : null}</span>
        <button type="button" className="music__play" data-testid="cc-ambient" aria-pressed={on} onClick={() => shell.setAudioOn(!on)}>
          {on ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />} {on ? 'Pause' : 'Abspielen'}
        </button>
        <input className="music__vol" type="range" min={0} max={1} step={0.01} value={volume} aria-label="Lautstärke" onChange={(e) => shell.setAudioVolume(Number(e.target.value))} />
      </div>

      <div className="music__tabs" role="tablist" aria-label="Quelle">
        {SOURCES.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={m.source === s.id} data-testid={`music-src-${s.id}`} onClick={() => m.setSource(s.id)}>{s.label}</button>
        ))}
      </div>

      {m.source === 'gen' ? (
        <div className="music__styles">
          {GEN_STYLES.map((st) => (
            <button key={st.id} type="button" className="music__style" aria-pressed={m.style === st.id} data-testid={`music-style-${st.id}`}
              onClick={() => { m.setStyle(st.id); if (!on) shell.setAudioOn(true); }}>
              <b>{st.label}</b><span>{st.hint}</span>
            </button>
          ))}
        </div>
      ) : <OwnMusic />}
    </section>
  );
}

function OwnMusic() {
  const m = useMusicStore();
  const on = useOsShellStore((s) => s.audioOn);
  const file = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  // Welche Playlist wird gerade bearbeitet? (null = Bibliothek)
  const [edit, setEdit] = useState<string | null>(m.playing !== 'auto' ? m.playing : m.playlists[0]?.id ?? null);
  const pl = m.playlists.find((p) => p.id === edit) ?? null;

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try { const t = await importFiles(files); if (t.length) { m.addTracks(t, pl?.id ?? null); if (!on) useOsShellStore.getState().setAudioOn(true); } } finally { setBusy(false); }
  };
  const newList = () => { const id = m.createPlaylist(`Playlist ${m.playlists.length + 1}`); setEdit(id); };
  const play = (id: 'auto' | string) => { m.setPlaying(id); if (!on) useOsShellStore.getState().setAudioOn(true); };
  const shown = pl ? m.tracks.filter((t) => pl.trackIds.includes(t.id)) : m.tracks;
  const others = pl ? m.tracks.filter((t) => !pl.trackIds.includes(t.id)) : [];

  return (
    <div className={`music__own${drag ? ' is-drag' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}>

      {/* Was läuft: automatisch nach Tageszeit oder eine Playlist */}
      <div className="music__lists" role="group" aria-label="Playlists">
        <button type="button" className="music__chip" aria-pressed={m.playing === 'auto'} data-testid="music-auto" onClick={() => play('auto')} title="Spielt die Playlists der aktuellen Tageszeit">
          Auto · nach Tageszeit
        </button>
        {m.playlists.map((p) => (
          <span key={p.id} className="music__chip-wrap" data-editing={edit === p.id ? 'true' : undefined}>
            <button type="button" className="music__chip" aria-pressed={m.playing === p.id} onClick={() => play(p.id)} data-testid="music-playlist">
              {m.playing === p.id && on ? '♪ ' : ''}{p.name}{p.slot !== 'manuell' ? <small> · {SLOT_LABEL[p.slot]}</small> : null}
            </button>
            <button type="button" className="music__chip-edit" aria-label={`${p.name} bearbeiten`} onClick={() => setEdit(edit === p.id ? null : p.id)}>…</button>
          </span>
        ))}
        <button type="button" className="music__chip music__chip--new" onClick={newList} data-testid="music-new-playlist"><Plus size={13} aria-hidden /> Playlist</button>
      </div>

      {pl ? (
        <div className="music__edit">
          <input className="music__title" value={pl.name} aria-label="Name der Playlist" onChange={(e) => m.renamePlaylist(pl.id, e.target.value)} />
          <label className="music__slot">läuft
            <select value={pl.slot} onChange={(e) => m.setPlaylistSlot(pl.id, e.target.value as PlaylistSlot)} data-testid="music-slot">
              {SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s].toLowerCase()}</option>)}
            </select>
          </label>
          <button type="button" className="music__icon" aria-label="Playlist löschen" title="Playlist löschen (die Titel bleiben)" onClick={() => { m.deletePlaylist(pl.id); setEdit(null); }}><Trash2 size={14} /></button>
        </div>
      ) : <small className="music__note">Alle Titel. Leg Playlists an und gib ihnen eine Tageszeit – dann wechselt die Musik mit dem Himmel.</small>}

      {shown.length || others.length ? (
        <ul className="music__list">
          {shown.map((t) => (
            <li key={t.id} data-playing={m.nowPlaying === t.name ? 'true' : undefined}>
              <span className="music__name" title={t.name}>{m.nowPlaying === t.name && on ? '♪ ' : ''}{t.name}</span>
              {pl ? <button type="button" aria-label={`${t.name} aus ${pl.name} nehmen`} title="Aus der Playlist nehmen" onClick={() => m.toggleInPlaylist(pl.id, t.id)}><Check size={13} /></button> : null}
              <button type="button" aria-label={`${t.name} löschen`} title="Ganz löschen" onClick={() => m.removeTrack(t.id)}><Trash2 size={13} /></button>
            </li>
          ))}
          {others.length ? <li className="music__divider">Weitere Titel – antippen zum Hinzufügen</li> : null}
          {others.map((t) => (
            <li key={t.id} className="music__other">
              <button type="button" className="music__name" onClick={() => pl && m.toggleInPlaylist(pl.id, t.id)}><Plus size={12} aria-hidden /> {t.name}</button>
            </li>
          ))}
        </ul>
      ) : <p className="music__empty">Zieh Audiodateien hierher (MP3, M4A, WAV, OGG, FLAC). Sie bleiben nur in diesem Browser.</p>}

      <div className="music__row">
        <button type="button" className="music__btn" onClick={() => file.current?.click()} disabled={busy} data-testid="music-add"><Plus size={14} aria-hidden /> {busy ? 'Lädt …' : pl ? `Titel zu „${pl.name}“` : 'Titel hinzufügen'}</button>
        <button type="button" className="music__btn" aria-pressed={m.shuffle} onClick={() => m.setShuffle(!m.shuffle)}><Shuffle size={14} aria-hidden /> Zufall</button>
        <button type="button" className="music__btn" onClick={() => m.skip()} disabled={!on || !m.tracks.length}><SkipForward size={14} aria-hidden /> Weiter</button>
      </div>
      <input ref={file} type="file" accept="audio/*" multiple hidden data-testid="music-file" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

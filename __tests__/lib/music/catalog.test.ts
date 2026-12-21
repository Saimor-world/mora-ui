import { catalog, findSongs, genres, phases, score, songById } from '@/lib/music/catalog';
import { tracksFor, useMusicStore } from '@/lib/os-prototype/musicStore';

it('has unique local compositions across every ensemble and time of day', () => {
  expect(catalog.length).toBeGreaterThanOrEqual(300);
  expect(new Set(genres).size).toBeGreaterThanOrEqual(10);
  expect(songById.size).toBe(catalog.length);
  expect(new Set(catalog.map(s => s.title)).size).toBe(catalog.length);
  for (const genre of genres) for (const phase of phases) {
    expect(findSongs('', genre, phase).length).toBeGreaterThan(0);
  }
  for (const s of catalog) {
    expect(s).toMatchObject({license:'generated', artist:'SAIMÔR Studio'});
    expect(s.source).toContain(String(s.recipe.seed));
    expect(s.durationSec).toBeGreaterThan(60);
    expect(s.bpm).toBeGreaterThan(0);
    expect(s.key).toBeTruthy();
    expect(s.vibes.length).toBeGreaterThan(0);
  }
});

it('reproduces complete scores from the recipes, with distinct music and finite endings', () => {
  const signatures = new Set<string>();
  for (const song of catalog) {
    const length = song.recipe.bars * 16;
    const render = () => JSON.stringify(Array.from({length}, (_,i) => score(song,i)));
    const first = render();
    expect(first).toBe(render());
    expect(score(song,length)).toBeNull();
    expect(score(song,length - 1)?.fade).toBeLessThan(0.02);
    signatures.add(first);
  }
  expect(signatures.size).toBe(catalog.length);
});

it('combines search terms and preserves order across local files and catalog IDs', () => {
  const s = catalog[0];
  expect(findSongs('WEITE kanal', 'Ambient', s.moods[0])).toEqual([s]);
  const own = {id:'local',name:'Test',size:10};
  const mixed = {id:'p', name:'Mix',slot:'night' as const, trackIds:[s.id, own.id, s.id, 'missing']};
  const state = {tracks:[own],playlists:[mixed],playing:'auto'};
  expect(tracksFor(state,'night')).toEqual([s,own]);
  expect(tracksFor(state,'flow')).toEqual([own]);
  expect(tracksFor({...state,playing:'p'},'flow')).toEqual([s,own]);
  for (const phase of phases) {
    expect(tracksFor({...state,source:'bibliothek'},phase)).toEqual(findSongs('','',phase));
    expect(tracksFor({...state,source:'bibliothek',selection:s.id},phase)).toEqual([s]);
  }
});

it('advances through the filtered selection before returning to automatic playback', () => {
  const songs = findSongs('', 'Ambient', 'flow');
  const state = useMusicStore.getState();
  state.selectSong(songs[0].id, songs.map(s => s.id));
  for (const song of songs) {
    expect(useMusicStore.getState().selection).toBe(song.id);
    state.nextSong();
  }
  expect(useMusicStore.getState().selection).toBeNull();
  expect(useMusicStore.getState().queue).toEqual([]);
});

it('keeps new phrases in a playable register with breathing room and accents', () => {
  for (const song of catalog) {
    const bars = song.recipe.bars;
    const steps = Array.from({length:bars*16}, (_,i) => score(song,i)!);
    const notes = steps.flatMap(part => part.lead === null ? [] : [part.lead]);
    expect(Math.max(...notes)).toBeLessThanOrEqual(76);
    expect(Math.min(...notes)).toBeGreaterThanOrEqual(57);
    expect(new Set(steps.filter(s => s.lead).map(s => s.velocity)).size).toBeGreaterThan(3);
    expect(steps.every(s => s.lag >= 0 && s.lag < 0.015)).toBe(true);
    expect(steps.slice(-8).every(s => s.lead === null && !s.kick && !s.hat)).toBe(true);
    if (['Neoklassik', 'Akustikfolk', 'Bossa Nova'].includes(song.genre)) {
      expect(steps.some(s => s.backing.length)).toBe(true);
      expect(steps.every(s => !s.chord && !s.bass && s.backing.every(n => n !== s.lead && n >= 33 && n <= 72))).toBe(true);
      expect(steps.slice(-8).every(s => !s.backing.length)).toBe(true);
    } else expect(steps.every(s => !s.backing.length)).toBe(true);
  }
});

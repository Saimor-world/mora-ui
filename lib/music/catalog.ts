import type { SceneId } from '../os-prototype/scene';

// Original compositions. One row per ensemble: tempo, voicing, phrasing and sixteenth-note patterns.
const ensembles = [
  ['Ambient', 62, 'flow', 'Weite', [0, 7, 12], [], []],
  ['Lo-Fi', 78, 'lounge', 'Regen', [0, 6, 10, 14], [0, 9], [2, 6, 10, 14]],
  ['Kammerjazz', 91, 'lounge', 'Samt', [0, 3, 7, 10, 14], [0, 10], [4, 12]],
  ['Neoklassik', 72, 'regen', 'Klavier', [0, 2, 4, 6, 8, 12, 14], [], []],
  ['Synthwave', 101, 'retro', 'Retro', [0, 2, 6, 8, 10, 14], [0, 8], [2, 6, 10, 14]],
  ['Chillhop', 85, 'build', 'Fokus', [0, 5, 6, 9, 14], [0, 6, 11], [2, 4, 10, 12, 15]],
  ['Downtempo', 81, 'night', 'Tiefe', [0, 3, 8, 11], [0, 7, 10], [4, 12, 14]],
  ['Bossa Nova', 106, 'lounge', 'Sommer', [0, 3, 6, 10, 12], [0, 6, 8, 14], [2, 5, 10, 13]],
  ['Post-Rock', 88, 'flow', 'Horizont', [0, 4, 7, 8, 12, 15], [0, 8, 11], [4, 12]],
  ['Drone', 50, 'night', 'Stille', [0, 10], [], []],
  ['Akustikfolk', 94, 'regen', 'Holz', [0, 3, 6, 8, 11, 14], [], [4, 12]],
  ['Deep House', 116, 'build', 'Puls', [0, 2, 6, 10, 13], [0, 4, 8, 12], [2, 6, 10, 14]],
] as const;
const images = ['Wolkenlinie','Fensterplatz','Kleiner Hafen','Papiermond','Neonfluss','Sonnenflecken','Treibholz','Salzwind','Ferne Antennen','Polarnacht','Birkenweg','Stadtlichter'];
const places = ['am Kanal','in Blau','am Kap','im April','zwischen den Brücken','vor dem Regen','in der Ferne','am Westufer','über den Dächern','hinter Glas','im Wind','in Kyoto','unter den Linden','auf dem Rückweg','am Fjord','in Zeitlupe','über dem Tal','in Lissabon','an der Grenze','im Schnee','am Kai','im Spiegel','auf der Insel','im Süden','in Bewegung','am Horizont'];
export const phases: SceneId[] = ['flow', 'build', 'lounge', 'night'];
export const genres = ensembles.map(e => e[0]);
const progressions = [[0,4,5,3],[0,2,3,4],[0,5,1,4],[0,3,2,5],[0,6,3,4],[0,1,5,4]];
const keys = ['C','Des','D','Es','E','F','Ges','G','As','A','B','H'];

export function randomFrom(seed: number) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export const catalog = ensembles.flatMap(([genre, tempo, layer, vibe, rhythm, kick, hats], g) =>
  places.map((place, i) => {
    const seed = (g + 1) * 7919 + i * 337;
    const random = randomFrom(seed);
    const mood = phases[(i + g) % 4];
    const minor = mood === 'night' || (mood !== 'flow' && random() < 0.45);
    const tonic = Math.floor(random() * 12);
    const bpm = tempo + Math.floor(random() * 9) - 4 + (mood === 'build' ? 5 : mood === 'night' ? -6 : 0);
    const bars = 32 + 8 * (i % 3);
    const title = images[(g + i * 5) % images.length] + ' ' + place;
    const id = 'studio-' + seed;
    return {
      id, title, name: title, size: 0, artist: 'SAIMÔR Studio', genre, moods: [mood], vibes: [vibe],
      bpm, key: keys[tonic] + (minor ? '-Moll' : '-Dur'), durationSec: bars * 240 / bpm,
      license: 'generated' as const, source: 'SAIMÔR Studio · Web Audio · v1/' + seed,
      recipe: {
        seed, bars, layer, tonic, minor, rhythm, kick, hats,
        guitar: ['Akustikfolk','Bossa Nova','Post-Rock'].includes(genre),
        progression: progressions[Math.floor(random() * progressions.length)],
        motif: Array.from({ length: 16 }, () => Math.floor(random() * 5)),
      },
    };
  }));
export type Song = typeof catalog[number];
export const songById = new Map(catalog.map(song => [song.id, song]));

export function findSongs(text: string, genre: string, phase: string) {
  const words = text.toLowerCase().trim().split(/\s+/);
  return catalog.filter(s => (!genre || s.genre === genre) && (!phase || s.moods.some(p => p === phase))
    && words.every(w => [s.title, s.genre, s.key, ...s.vibes, s.artist].join(' ').toLowerCase().includes(w)));
}

// Intro and reprise frame a contrasting middle section. Return only the next step, never a full audio buffer.
export function score(song: Song, step: number) {
  const r = song.recipe;
  const bar = Math.floor(step / 16);
  if (bar >= r.bars) return null;
  const tick = step % 16;
  const intro = bar < 4, outro = bar >= r.bars - 4;
  const bridge = bar >= r.bars / 2 && bar < r.bars - 8;
  const scale = r.minor ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11];
  const tone = (d: number) => 36 + r.tonic + scale[d % 7] + 12 * Math.floor(d / 7);
  const degree = bar === r.bars - 1 ? 0 : r.progression[(bar + (bridge ? 2 : 0)) % 4];
  // Keep the inner voices close across chord changes, with space below the melody.
  const extensions = song.genre === 'Kammerjazz' || song.genre === 'Bossa Nova' || song.genre === 'Lo-Fi';
  const intervals = extensions ? [0,2,4,6,8] : song.genre === 'Drone' ? [0,4,8] : [0,2,4,8];
  const fold = (n: number, low: number) => low + ((n - low) % 12 + 12) % 12;
  const chord = intervals.map(d => fold(tone(degree + d), 49)).sort((a,b) => a-b);
  // Open the voicing instead of clustering seconds at the bottom of the chord.
  if (chord[1] - chord[0] < 3) chord[1] += 12;
  chord.sort((a,b) => a-b);
  const idx = r.rhythm.findIndex(n => n === tick);
  const sparse = intro || outro;
  const root = fold(tone(degree), 33);
  const position = bar % 4;
  const phrase = Math.floor(bar / 4);
  const variation = randomFrom(r.seed + 7919 * step);
  const passing = tick % 4 !== 0 && position !== 3;
  const motif = r.motif[(Math.max(0,idx) + 4 * (position % 2) + (bridge ? 8 : 0)) % 16];
  const offset = (passing ? [0,1,2,4,5] : [0,2,2,4,4])[motif];
  const target = 64 + (bridge ? 4 : 0) + [0,2,0,-2][position];
  const rest = idx < 0 || (sparse && (idx % 2 !== 0 || tick > 10)) ||
    (position === 3 && tick >= 8) || (tick !== 0 && variation() < (phrase % 2 ? 0.18 : 0.08));
  const cadence = bar === r.bars - 1 || (position === 3 && tick === 0);
  const lead = rest ? null : fold(tone(degree + (cadence ? 0 : offset)), target - 5);
  const velocity = (tick === 0 ? 1 : tick % 4 === 0 ? 0.85 : 0.68) *
    (0.87 + 0.13 * variation()) * (sparse ? 0.7 : 1);
  // Schedule each attack on its own step so pause and track changes stay responsive.
  const piano = song.genre === 'Neoklassik';
  const folk = song.genre === 'Akustikfolk';
  const bossa = song.genre === 'Bossa Nova';
  const acoustic = piano || folk || bossa;
  const backing: number[] = [];
  if (acoustic && !(position === 3 && tick >= 8) && !(sparse && tick > 8)) {
    if (tick === 0) backing.push(root + (piano || root >= 40 ? 0 : 12));
    else if (bossa) {
      if ((bar % 2 ? [2,6,12] : [3,6,10,14]).includes(tick)) backing.push(chord[1], chord[2], chord[3]);
      if (tick === 8) backing.push(chord[0]);
    } else {
      const rhythm = folk ? [2,4,6,8,10,12,14] : bridge ? [3,6,10,12] : [4,8,12];
      const index = rhythm.indexOf(tick);
      if (index >= 0) backing.push(chord[(bar % 2 ? [1,2,0,1,2,1,0] : [0,2,1,0,1,2,1])[index]]);
    }
  }
  return {
    velocity, lag: tick === 0 ? 0 : variation() * 0.014,
    chord: !acoustic && tick === 0 ? chord : null, lead,
    backing: backing.filter(note => note !== lead),
    bass: !acoustic && !sparse && (tick === 0 || (tick === 8 && r.kick.length)) ? root + (tick ? (r.minor && degree === 1 || !r.minor && degree === 6 ? 6 : 7) : 0) : null,
    kick: !sparse && r.kick.some(k => k === tick),
    hat: !sparse && r.hats.some(k => k === tick),
    swing: ['Lo-Fi', 'Kammerjazz','Chillhop'].includes(song.genre) && tick % 4 === 2 ? 0.29 : 0,
    fade: outro ? (r.bars * 16 - step) / 64 : 1,
  };
}

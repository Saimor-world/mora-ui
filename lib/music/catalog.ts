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
  const chord = [0,2,4,6].map(d => tone(degree + d) + 12);
  const idx = r.rhythm.findIndex(n => n === tick);
  const motif = r.motif[(idx + (bar % 4) * 4 + (bridge ? 7 : 0)) % 16];
  const sparse = intro || outro;
  const root = tone(degree);
  const lead = idx < 0 || (sparse && idx % 2 !== 0) ? null :
    tick === 0 ? chord[bar % 2 ? 2 : 0] : tone(degree + [0,1,2,4,6][motif]) + (bridge ? 24 : 12);
  return {
    chord: tick === 0 ? chord : null, lead,
    bass: !sparse && (tick === 0 || (tick === 8 && r.kick.length)) ? root + (tick ? 7 : 0) : null,
    kick: !sparse && r.kick.some(k => k === tick),
    hat: !sparse && r.hats.some(k => k === tick),
    swing: ['Lo-Fi', 'Kammerjazz','Chillhop'].includes(song.genre) && tick % 4 === 2 ? 0.48 : 0,
    fade: outro ? (r.bars * 16 - step) / 64 : 1,
  };
}

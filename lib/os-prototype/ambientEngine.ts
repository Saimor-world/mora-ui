import { loadInstrument, playSample } from '../music/piano';
import { randomFrom, score, type Song } from '../music/catalog';
/**
 * Generative Ambient-Musik für SAIMÔR OS – komplett im Browser erzeugt (Web Audio),
 * optional mit lokalen CC0-Instrumenten. Vier Stimmungen folgen der Himmelsuhr und
 * blenden stetig ineinander:
 *   Morgen  – D-lydisch, gläserne Glocken, offene Flächen, Luft
 *   Tag     – F-Dur, weiche Marimba-Arpeggien, leiser Puls (Fokus, nicht Club)
 *   Abend   – Es-Dur-Jazz, Rhodes-Akkorde, Besen, warmer Bass
 *   Nacht   – A-Moll, tiefe Flächen, seltene Glasglocken, langer Hall
 * Nichts wiederholt sich exakt: Akkorde folgen festen Progressionen, die Melodie
 * wird je Takt neu aus der Tonleiter gezogen.
 */

type LayerId = 'flow' | 'build' | 'lounge' | 'night' | 'retro' | 'regen';
export type EngineStyle = 'tageslauf' | 'fokus' | 'morgen' | 'lounge' | 'ruhe' | 'retro' | 'regen';
const STYLE_LAYER: Record<Exclude<EngineStyle, 'tageslauf'>, LayerId> = { fokus: 'build', morgen: 'flow', lounge: 'lounge', ruhe: 'night', retro: 'retro', regen: 'regen' };
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

type Chord = { root: number; notes: number[] };
type LayerDef = {
  id: LayerId; center: number; bpm: number; barsPerChord: number; swing: number;
  chords: Chord[]; scale: number[];
  pad: { cutoff: number; level: number; wave: OscillatorType };
  keys: { ratio: number; index: number; decay: number; level: number; density: number; octave: number; arp?: boolean; comp?: boolean; trem?: boolean; chip?: boolean };
  bass?: { level: number; pattern: number[] };
  pulse?: { kick: number[]; hat: number[]; level: number };
  brush?: number[];
  air: number; reverb: number; airFreq?: number; drops?: boolean;
};

// MIDI: C4 = 60
const LAYERS: LayerDef[] = [
  {
    id: 'flow', center: 8, bpm: 72, barsPerChord: 2, swing: 0,
    chords: [
      { root: 38, notes: [57, 62, 64, 66, 73] },   // Dmaj9
      { root: 35, notes: [54, 57, 62, 64, 69] },   // Bm11
      { root: 43, notes: [55, 59, 62, 66, 68] },   // Gmaj7#11
      { root: 45, notes: [57, 61, 64, 66, 71] },   // A6/9
    ],
    scale: [62, 64, 66, 68, 69, 71, 73, 74, 76, 78],
    pad: { cutoff: 1900, level: 0.05, wave: 'triangle' },
    keys: { ratio: 3.5, index: 1.4, decay: 2.6, level: 0.09, density: 0.32, octave: 12 },
    air: 0.022, reverb: 0.55,
  },
  {
    id: 'build', center: 13.5, bpm: 86, barsPerChord: 2, swing: 0,
    chords: [
      { root: 41, notes: [57, 60, 64, 67, 69] },   // Fmaj9
      { root: 38, notes: [53, 57, 60, 64, 65] },   // Dm9
      { root: 46, notes: [58, 62, 65, 69, 72] },   // Bbmaj9
      { root: 48, notes: [55, 58, 62, 64, 67] },   // C9sus
    ],
    scale: [65, 67, 69, 72, 74, 76, 77, 79, 81],
    pad: { cutoff: 1500, level: 0.035, wave: 'triangle' },
    keys: { ratio: 4, index: 0.9, decay: 0.75, level: 0.075, density: 0.7, octave: 0, arp: true },
    bass: { level: 0.11, pattern: [0, 6, 8, 14] },
    pulse: { kick: [0, 8], hat: [2, 6, 10, 14], level: 0.5 },
    air: 0, reverb: 0.32,
  },
  {
    id: 'lounge', center: 19.6, bpm: 66, barsPerChord: 1, swing: 0.18,
    chords: [
      { root: 39, notes: [55, 58, 62, 65] },       // Ebmaj9
      { root: 36, notes: [51, 55, 58, 62] },       // Cm9
      { root: 44, notes: [55, 60, 63, 67] },       // Abmaj7
      { root: 46, notes: [56, 60, 63, 67] },       // Bb13sus
    ],
    scale: [63, 65, 67, 70, 72, 75, 77, 79],
    pad: { cutoff: 1100, level: 0.03, wave: 'sawtooth' },
    keys: { ratio: 1, index: 2.2, decay: 2.2, level: 0.07, density: 0.2, octave: 12, comp: true, trem: true },
    bass: { level: 0.12, pattern: [0, 10] },
    brush: [4, 12],
    air: 0, reverb: 0.42,
  },
  {
    id: 'night', center: 1, bpm: 52, barsPerChord: 2, swing: 0,
    chords: [
      { root: 33, notes: [52, 55, 59, 60, 64] },   // Am9
      { root: 29, notes: [52, 57, 60, 64] },       // Fmaj7
      { root: 36, notes: [52, 55, 59, 62] },       // Cmaj9
      { root: 28, notes: [50, 55, 59, 64] },       // Em7
    ],
    scale: [69, 71, 72, 74, 76, 79, 81, 84],
    pad: { cutoff: 850, level: 0.06, wave: 'sawtooth' },
    keys: { ratio: 2.01, index: 1.1, decay: 4.5, level: 0.07, density: 0.12, octave: 0 },
    air: 0.03, reverb: 0.75,
  },
  {
    id: 'retro', center: -100, bpm: 92, barsPerChord: 2, swing: 0,
    chords: [
      { root: 36, notes: [55, 58, 60, 63, 67] },   // Cm9
      { root: 44, notes: [55, 60, 63, 67] },       // Abmaj7
      { root: 39, notes: [55, 58, 62, 67] },       // Ebmaj7
      { root: 46, notes: [55, 58, 62, 65] },       // Bb6
    ],
    scale: [60, 63, 65, 67, 70, 72, 75],
    pad: { cutoff: 1200, level: 0.035, wave: 'square' },
    keys: { ratio: 1, index: 0, decay: 0.32, level: 0.05, density: 0.85, octave: 12, arp: true, chip: true },
    bass: { level: 0.1, pattern: [0, 3, 8, 11] },
    pulse: { kick: [0, 8], hat: [4, 12], level: 0.35 },
    air: 0.006, airFreq: 4000, reverb: 0.35,
  },
  {
    id: 'regen', center: -100, bpm: 60, barsPerChord: 2, swing: 0,
    chords: [
      { root: 40, notes: [55, 59, 62, 64] },       // Em7
      { root: 36, notes: [52, 55, 59, 62] },       // Cmaj9
      { root: 43, notes: [54, 59, 62, 66] },       // Gmaj7
      { root: 38, notes: [54, 57, 60, 64] },       // D6/9
    ],
    scale: [64, 66, 67, 71, 74, 76, 78, 79],
    pad: { cutoff: 700, level: 0.03, wave: 'triangle' },
    keys: { ratio: 1, index: 0.35, decay: 3.4, level: 0.1, density: 0.28, octave: 0 },
    air: 0.07, airFreq: 2600, drops: true, reverb: 0.5,
  },
];

function circDist(a: number, b: number) { const d = Math.abs(a - b) % 24; return Math.min(d, 24 - d); }
export function layerWeights(hour: number, style: EngineStyle = 'tageslauf'): Record<LayerId, number> {
  if (style !== 'tageslauf') return Object.fromEntries(LAYERS.map((l) => [l.id, l.id === STYLE_LAYER[style] ? 1 : 0])) as Record<LayerId, number>;
  const raw = LAYERS.map((l) => (l.center < 0 ? 0 : Math.exp(-((circDist(hour, l.center) / 2.4) ** 2))));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(LAYERS.map((l, i) => [l.id, raw[i] / sum])) as Record<LayerId, number>;
}

type LayerState = { def: LayerDef; bus: GainNode; air?: GainNode; step: number; next: number; chord: number; active: boolean; motif: number[] };

export class AmbientEngine {
  private instrument?: AudioBuffer;
  private instrumentPending = false;
  private ctx: AudioContext;
  private master: GainNode;
  private verb: ConvolverNode;
  private verbIn: GainNode;
  private delay: DelayNode;
  private delayIn: GainNode;
  private noise: AudioBuffer;
  private layers: LayerState[];
  private timer: number | null = null;
  private volume = 0.6;
  private on = false;

  private random: () => number;
  constructor(private song?: Song, private onEnd?: () => void) {
    this.random = song ? randomFrom(song.recipe.seed) : Math.random;
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    this.ctx = new AC();
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -19; comp.ratio.value = 2; comp.attack.value = 0.02; comp.release.value = 0.4;
    if (song && ['Neoklassik','Kammerjazz','Lo-Fi','Akustikfolk','Bossa Nova'].includes(song.genre)) {
      this.instrumentPending = true;
      void loadInstrument(ctx, song.recipe.guitar ? 'nylon' : 'upright').then(buffer => {
        if (buffer && this.layers.every(l => l.step === 0)) this.instrument = buffer;
        this.instrumentPending = false;
      });
    }
    this.master = ctx.createGain(); this.master.gain.value = 0;
    comp.connect(this.master).connect(ctx.destination);
    // Hall: synthetischer Raum (abklingendes Rauschen, stereo)
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.35, 3.2);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 1;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.42;
    this.verbIn.connect(this.verb).connect(verbOut).connect(comp);
    // Echo für Glocken
    this.delay = ctx.createDelay(2); this.delay.delayTime.value = 0.375 * 60 / (song?.bpm ?? 78);
    const fb = ctx.createGain(); fb.gain.value = 0.19;
    const dLp = ctx.createBiquadFilter(); dLp.type = 'lowpass'; dLp.frequency.value = 2600;
    this.delayIn = ctx.createGain(); this.delayIn.gain.value = 0.32;
    this.delayIn.connect(this.delay); this.delay.connect(dLp).connect(fb).connect(this.delay);
    dLp.connect(this.verbIn); dLp.connect(comp);
    this.noise = this.noiseBuffer();
    this.layers = LAYERS.map((def) => {
      const bus = ctx.createGain(); bus.gain.value = 0;
      bus.connect(comp);
      const send = ctx.createGain(); send.gain.value = def.reverb; bus.connect(send).connect(this.verbIn);
      return { def, bus, step: 0, next: 0, chord: 0, active: false, motif: [] };
    });
  }

  private impulse(seconds: number, decay: number) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (this.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  private noiseBuffer() {
    const ctx = this.ctx, len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = this.random() * 2 - 1;
    return buf;
  }

  get state() { return this.ctx.state; }
  resume() { return this.ctx.resume(); }

  setVolume(v: number) { this.volume = Math.max(0, Math.min(1, v)); if (this.on) this.ramp(this.master.gain, this.volume * 0.9, 1.5); }

  start() {
    if (this.on) return; this.on = true;
    if (this.song) {
      const layer = this.layers.find(l => l.def.id === this.song?.recipe.layer)!;
      layer.active = true;
      layer.next = this.ctx.currentTime + 0.08;
      layer.bus.gain.value = 1;
    }
    void this.ctx.resume().catch(() => undefined);
    this.ramp(this.master.gain, this.volume * 0.9, 4);
    if (this.timer == null) this.timer = window.setInterval(() => this.schedule(), 60);
  }
  stop(after?: () => void) {
    if (!this.on) return; this.on = false;
    this.ramp(this.master.gain, 0, 2);
    window.setTimeout(() => { if (!this.on) { if (this.timer != null) window.clearInterval(this.timer); this.timer = null; void this.ctx.suspend(); after?.(); } }, 2300);
  }
  pauseSong() { return this.ctx.suspend(); }
  dispose() { if (this.timer != null) window.clearInterval(this.timer); void this.ctx.close(); }

  /** Stetiger Übergang zwischen den Stimmungen nach Tageszeit. */
  private hour = 12;
  private style: EngineStyle = 'tageslauf';
  setStyle(style: EngineStyle) { if (style === this.style) return; this.style = style; this.setHour(this.hour, 4); }
  setHour(hour: number, fade = 6) {
    this.hour = hour;
    const w = layerWeights(hour, this.style);
    for (const L of this.layers) {
      const g = w[L.def.id];
      this.ramp(L.bus.gain, g < 0.03 ? 0 : g, fade);
      if (L.def.air) this.ensureAir(L, g);
      const want = g >= 0.03;
      if (want && !L.active) { L.active = true; L.next = this.ctx.currentTime + 0.1; L.step = 0; }
      if (!want && L.active) window.setTimeout(() => { if (layerWeights(this.hour, this.style)[L.def.id] < 0.03) L.active = false; }, fade * 1000);
    }
  }

  private ramp(p: AudioParam, to: number, sec: number) {
    const t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + sec);
  }

  private ensureAir(L: LayerState, weight: number) {
    if (L.air) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = L.def.airFreq ?? 900; bp.Q.value = L.def.airFreq ? 0.35 : 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05; const lfoG = ctx.createGain(); lfoG.gain.value = (L.def.airFreq ?? 900) * 0.5;
    lfo.connect(lfoG).connect(bp.frequency); lfo.start();
    const g = ctx.createGain(); g.gain.value = L.def.air;
    src.connect(bp).connect(g).connect(L.bus); src.start();
    L.air = g; void weight;
  }

  private schedule() {
    const ctx = this.ctx, ahead = ctx.currentTime + 0.3;
    for (const L of this.layers) {
      if (!L.active) continue;
      if (this.song) {
        this.scheduleSong(this.song, L, ahead);
        continue;
      }
      const d = L.def, sixteenth = 60 / d.bpm / 4, stepsPerChord = 16 * d.barsPerChord;
      if (L.next < ctx.currentTime - 0.5) L.next = ctx.currentTime + 0.05; // nach Pausen nicht nachholen
      while (L.next < ahead) {
        const s = L.step % stepsPerChord;
        const t = L.next + (L.step % 2 === 1 ? d.swing * sixteenth : 0);
        if (s === 0) {
          L.chord = Math.floor(L.step / stepsPerChord) % d.chords.length;
          const ch = d.chords[L.chord];
          this.pad(L, ch.notes, t, stepsPerChord * sixteenth);
          L.motif = this.newMotif(d);
        }
        this.voices(L, s, t, sixteenth);
        L.step++; L.next += sixteenth;
      }
    }
  }

  private scheduleSong(song: Song, layer: LayerState, ahead: number) {
    if (this.instrumentPending && this.ctx.currentTime < layer.next + 0.5) return;
    if (!layer.step) layer.next = Math.max(layer.next, this.ctx.currentTime + 0.01);
    const unit = 15 / song.bpm;
    if (layer.next < this.ctx.currentTime - 0.5) layer.next = this.ctx.currentTime + 0.04;
    while (layer.next < ahead) {
      const part = score(song, layer.step);
      if (!part) {
        if (this.ctx.currentTime >= layer.next) {
          layer.active = false;
          this.onEnd?.();
        }
        return;
      }
      const t = layer.next + part.swing * unit + part.lag;
      layer.bus.gain.linearRampToValueAtTime(part.fade, t);
      if (part.chord) this.pad(layer, part.chord, t, 16 * unit);
      part.backing.forEach((note, i) => {
        const weight = part.backing.length > 1 ? 0.42 : part.lead ? 0.54 : 0.76;
        this.stringVoice(layer, note, t + i * 0.012, part.velocity * weight, song.recipe.guitar);
      });
      if (part.bass) this.bass(layer, part.bass, t, 7 * unit, 0.085);
      if (part.kick) this.kick(layer, t, 0.36);
      if (part.hat) this.hat(layer, t, 0.24);
      if (part.lead) {
        if (song.recipe.guitar) this.stringVoice(layer, part.lead, t, part.velocity, true);
        else this.bell(layer, part.lead, t, { ...layer.def.keys, level: layer.def.keys.level * part.velocity });
      }
      layer.next += unit;
      layer.step++;
    }
  }

  // Piano strings have stretched partials and a beating unison. A picked string
  // has a different attack, a darker body and a faster high-frequency decay.
  private stringVoice(layer: LayerState, note: number, t: number, velocity: number, guitar: boolean) {
    const ctx = this.ctx;
    if (this.instrument) return playSample(guitar ? 'nylon' : 'upright', ctx, this.instrument, layer.bus, note, t, velocity);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.3, Math.min(0.3, (note - 63) / 42));
    pan.connect(layer.bus);
    const frequency = midi(note);
    const length = (guitar ? 2.65 : 3.9) * Math.pow(220 / frequency, 0.24);
    const spectrum = guitar ? [1,0.54,0.18,0.055,0.085,0.03] : [1,0.44,0.22,0.12,0.055,0.025];
    const attack = guitar ? 0.004 : 0.009;
    const partial = (h: number, level: number, cents: number) => {
      const osc = ctx.createOscillator(), amp = ctx.createGain();
      const f = frequency * h * Math.sqrt(1 + (guitar ? 0.00005 : 0.0003) * h * h);
      const decay = length / Math.pow(h, 0.8);
      const peak = 0.103 * velocity * level;
      osc.frequency.setValueAtTime(f * (guitar ? 1.005 : 1.001), t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.055);
      osc.detune.value = cents;
      amp.gain.setValueAtTime(0,t);
      amp.gain.linearRampToValueAtTime(peak,t + attack);
      amp.gain.exponentialRampToValueAtTime(peak * 0.33,t + decay * 0.11);
      amp.gain.exponentialRampToValueAtTime(0.00001,t + decay);
      osc.connect(amp).connect(pan);
      osc.start(t); osc.stop(t + decay + 0.01);
    };
    spectrum.forEach((v,i) => partial(i + 1, v * (i ? velocity : guitar ? 1 : 0.73), 0));
    if (!guitar) partial(1,0.27,2.1);
    const contact = ctx.createBufferSource(), body = ctx.createBiquadFilter(), env = ctx.createGain();
    contact.buffer = this.noise;
    body.type = 'bandpass'; body.frequency.value = guitar ? 1370 : 680; body.Q.value = 0.85;
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(velocity * (guitar ? 0.027 : 0.018),t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.00001,t + 0.075);
    contact.connect(body).connect(env).connect(pan);
    contact.start(t, this.random()); contact.stop(t + 0.08);
  }

  private newMotif(d: LayerDef) {
    const out: number[] = []; let i = Math.floor(this.random() * d.scale.length);
    for (let k = 0; k < 6; k++) { i = Math.max(0, Math.min(d.scale.length - 1, i + [-1, -1, 1, 1, 0][Math.floor(this.random() * 5)])); out.push(d.scale[i]); }
    return out;
  }

  private voices(L: LayerState, s: number, t: number, six: number) {
    const d = L.def, ch = d.chords[L.chord];
    if (d.bass && d.bass.pattern.includes(s % 16)) this.bass(L, s % 16 === 0 ? ch.root : (s % 16 === 10 ? ch.root + 7 : ch.root), t, six * 5, d.bass.level);
    if (d.pulse) {
      if (d.pulse.kick.includes(s % 16)) this.kick(L, t, d.pulse.level);
      if (d.pulse.hat.includes(s % 16) && this.random() < 0.85) this.hat(L, t, d.pulse.level * (s % 4 === 2 ? 1 : 0.6));
    }
    if (d.brush && d.brush.includes(s % 16)) this.brush(L, t);
    if (d.drops && this.random() < 0.35) this.drop(L, t + this.random() * six);
    const k = d.keys;
    if (k.arp) {
      if (s % 2 === 0 && this.random() < k.density) {
        const notes = ch.notes, idx = (s / 2) % (notes.length * 2 - 2), n = idx < notes.length ? notes[idx] : notes[notes.length * 2 - 2 - idx];
        this.bell(L, n > 71 ? n - 12 : n, t, k);
      }
    } else if (k.comp) {
      if ((s % 16 === 0 || s % 16 === 7 || (s % 16 === 11 && this.random() < 0.5))) for (const n of ch.notes) this.bell(L, n + k.octave - 12, t + this.random() * 0.02, { ...k, level: k.level * 0.55 });
      if (s % 4 === 2 && this.random() < k.density) this.bell(L, L.motif[(s / 2) % L.motif.length | 0] + 12, t, { ...k, decay: 1.4 });
    } else if (s % 2 === 0 && this.random() < k.density) {
      this.bell(L, L.motif[(s / 2) % L.motif.length | 0] + k.octave, t, k, true);
    }
  }

  private pad(L: LayerState, notes: number[], t: number, dur: number) {
    const ctx = this.ctx, p = L.def.pad;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = p.cutoff; lp.Q.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + this.random() * 0.05; const lg = ctx.createGain(); lg.gain.value = p.cutoff * 0.35;
    lfo.connect(lg).connect(lp.frequency);
    const g = ctx.createGain(); g.gain.value = 0;
    const att = Math.min(1.6, dur * 0.26), end = t + dur + Math.min(1.4, dur * 0.4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p.level, t + att); g.gain.setValueAtTime(p.level, t + dur); g.gain.linearRampToValueAtTime(0, end);
    lp.connect(g).connect(L.bus);
    for (const n of notes) for (const det of [-3, 3]) {
      const o = ctx.createOscillator(); o.type = p.wave === 'sawtooth' || p.wave === 'square' ? 'triangle' : 'sine'; o.frequency.value = midi(n); o.detune.value = det + (this.random() * 4 - 2);
      const og = ctx.createGain(); og.gain.value = 1 / notes.length;
      o.connect(og).connect(lp); o.start(t); o.stop(end + 0.1);
    }
    lfo.start(t); lfo.stop(end + 0.1);
  }

  private bell(L: LayerState, n: number, t: number, k: LayerDef['keys'], echo = false) {
    while (n > 78) n -= 12;
    if (k.chip) { this.chip(L, n, t, k); return; }
    if (L.def.id === 'regen' || ['Neoklassik','Lo-Fi','Kammerjazz'].includes(this.song?.genre ?? '')) {
      this.stringVoice(L, n, t, Math.min(1, k.level / L.def.keys.level) * 0.9, false);
      return;
    }
    const ctx = this.ctx, f = midi(n);
    const car = ctx.createOscillator(); car.frequency.value = f;
    const mod = ctx.createOscillator(); mod.frequency.value = f * Math.min(2, Math.round(k.ratio));
    const mg = ctx.createGain(); mg.gain.setValueAtTime(f * k.index * 0.21, t); mg.gain.exponentialRampToValueAtTime(f * 0.05 + 0.01, t + k.decay * 0.6);
    mod.connect(mg).connect(car.frequency);
    const g = ctx.createGain(); const lvl = k.level * (0.6 + this.random() * 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + k.decay);
    let out: AudioNode = g;
    if (k.trem) { const tr = ctx.createGain(); const lfo = ctx.createOscillator(); lfo.frequency.value = 4.6; const lg = ctx.createGain(); lg.gain.value = 0.25; tr.gain.value = 0.75; lfo.connect(lg).connect(tr.gain); lfo.start(t); lfo.stop(t + k.decay + 0.1); g.connect(tr); out = tr; }
    const pan = ctx.createStereoPanner(); pan.pan.value = this.random() * 0.38 - 0.19;
    car.connect(g); out.connect(pan).connect(L.bus);
    if (echo) { const s = ctx.createGain(); s.gain.value = 0.5 * (L.bus.gain.value || 0.5); pan.connect(s).connect(this.delayIn); }
    car.start(t); mod.start(t); car.stop(t + k.decay + 0.1); mod.stop(t + k.decay + 0.1);
  }

  /** Phosphor: weiche Rechteckwelle mit Bandleiern, wie alte Heimcomputer. */
  private chip(L: LayerState, n: number, t: number, k: LayerDef['keys']) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n);
    const wob = ctx.createOscillator(); wob.frequency.value = 5.2; const wg = ctx.createGain(); wg.gain.value = 2; wob.connect(wg).connect(o.detune);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(700, t + k.decay);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k.level, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + k.decay);
    const pan = ctx.createStereoPanner(); pan.pan.value = this.random() * 0.8 - 0.4;
    o.connect(lp).connect(g).connect(pan).connect(L.bus);
    const s = ctx.createGain(); s.gain.value = 0.35; pan.connect(s).connect(this.delayIn);
    o.start(t); wob.start(t); o.stop(t + k.decay + 0.05); wob.stop(t + k.decay + 0.05);
  }

  /** Regentropfen am Fenster: kurze, hohe Tupfer. */
  private drop(L: LayerState, t: number) {
    const ctx = this.ctx, o = ctx.createOscillator(); const f = 1800 + this.random() * 2600;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.05);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012 + this.random() * 0.012, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    const pan = ctx.createStereoPanner(); pan.pan.value = this.random() * 1.8 - 0.9;
    o.connect(g).connect(pan).connect(L.bus); o.start(t); o.stop(t + 0.08);
  }

  private bass(L: LayerState, n: number, t: number, dur: number, level: number) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = midi(n); const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g2).connect(g); g.connect(L.bus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  private kick(L: LayerState, t: number, level: number) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.18);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * level, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(L.bus); o.start(t); o.stop(t + 0.4);
  }

  private hat(L: LayerState, t: number, level: number) {
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03 * level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    const pan = ctx.createStereoPanner(); pan.pan.value = 0.3;
    src.connect(hp).connect(g).connect(pan).connect(L.bus); src.start(t, this.random()); src.stop(t + 0.08);
  }

  private brush(L: LayerState, t: number) {
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.017, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    src.connect(bp).connect(g).connect(L.bus); src.start(t, this.random()); src.stop(t + 0.3);
  }
}

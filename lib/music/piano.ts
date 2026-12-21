import upright from './upright.json';
import nylon from './nylon.json';

const banks = { upright, nylon };
type Instrument = keyof typeof banks;

export function sampleKey(note: number, instrument: Instrument) {
  const spec = banks[instrument];
  const keys = spec.samples;
  const index = keys.reduce((best, key, i) =>
    Math.abs(key.midi - note) < Math.abs(keys[best].midi - note) ? i : best, 0);
  const rate = 2 ** ((note - keys[index].midi) / 12);
  return { rate, offset: index * spec.seconds, duration: (spec.seconds - 0.02) / rate };
}

// Optional local bank built by node scripts/music-piano.mjs (add --nylon for guitar). Never contact the sample host.
const cache: Partial<Record<Instrument, Promise<AudioBuffer | null>>> = {};
export function loadInstrument(ctx: BaseAudioContext, instrument: Instrument) {
  const spec = banks[instrument];
  return cache[instrument] ??= Promise.resolve().then(() => fetch('/music/' + instrument + '-v1.wav', { credentials: 'omit', signal: AbortSignal.timeout(1500) }))
    .then(async response => {
      if (!response.ok) return null;
      const audio = await ctx.decodeAudioData(await response.arrayBuffer());
      return Math.abs(audio.duration - spec.seconds * spec.samples.length) < 0.01 ? audio : null;
    }).catch(() => null);
}

export function playSample(instrument: Instrument, ctx: BaseAudioContext, buffer: AudioBuffer, bus: AudioNode, note: number, t: number, velocity: number) {
  const key = sampleKey(note, instrument);
  const voice = ctx.createBufferSource(), gain = ctx.createGain();
  voice.buffer = buffer;
  voice.playbackRate.value = key.rate;
  const length = Math.min(key.duration, (instrument === 'nylon' ? 1.65 : 2.8) * 2 ** ((60 - note) / 48));
  const level = (instrument === 'nylon' ? 0.125 : 0.17) * velocity;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.003);
  gain.gain.setValueAtTime(level, t + length * 0.52);
  gain.gain.exponentialRampToValueAtTime(0.00001, t + length);
  voice.connect(gain).connect(bus);
  voice.start(t, key.offset);
  voice.stop(t + length);
}

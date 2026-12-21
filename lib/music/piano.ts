import spec from './upright.json';

export function pianoKey(note: number) {
  const keys = spec.samples;
  const index = keys.reduce((best, key, i) =>
    Math.abs(key.midi - note) < Math.abs(keys[best].midi - note) ? i : best, 0);
  const rate = 2 ** ((note - keys[index].midi) / 12);
  return { rate, offset: index * spec.seconds, duration: (spec.seconds - 0.02) / rate };
}

// Optional local bank built by node scripts/music-piano.mjs. Never contact the sample host.
let bank: Promise<AudioBuffer | null> | undefined;
export function loadPiano(ctx: BaseAudioContext) {
  return bank ??= Promise.resolve().then(() => fetch('/music/upright-v1.wav', { credentials: 'omit', signal: AbortSignal.timeout(1500) }))
    .then(async response => {
      if (!response.ok) return null;
      const audio = await ctx.decodeAudioData(await response.arrayBuffer());
      return Math.abs(audio.duration - spec.seconds * spec.samples.length) < 0.01 ? audio : null;
    }).catch(() => null);
}

export function playPiano(ctx: BaseAudioContext, buffer: AudioBuffer, bus: AudioNode, note: number, t: number, velocity: number) {
  const key = pianoKey(note);
  const voice = ctx.createBufferSource(), gain = ctx.createGain();
  voice.buffer = buffer;
  voice.playbackRate.value = key.rate;
  const length = Math.min(key.duration, 2.8 * 2 ** ((60 - note) / 48));
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.17 * velocity, t + 0.003);
  gain.gain.setValueAtTime(0.17 * velocity, t + length * 0.52);
  gain.gain.exponentialRampToValueAtTime(0.00001, t + length);
  voice.connect(gain).connect(bus);
  voice.start(t, key.offset);
  voice.stop(t + length);
}

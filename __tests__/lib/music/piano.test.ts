import { pianoKey } from '@/lib/music/piano';
import spec from '@/lib/music/upright.json';

it('keeps every playable piano voice within its own recording', () => {
  for (let note = 33; note <= 76; note++) {
    const key = pianoKey(note);
    expect(Math.abs(Math.log2(key.rate) * 12)).toBeLessThanOrEqual(4.01);
    expect(key.duration * key.rate).toBeLessThan(spec.seconds);
    expect(key.offset + key.duration * key.rate).toBeLessThan(spec.samples.length * spec.seconds);
  }
  spec.samples.forEach(({midi}, i) => {
    expect(pianoKey(midi)).toMatchObject({offset:i * spec.seconds, rate:1});
  });
});

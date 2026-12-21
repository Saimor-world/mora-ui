import { sampleKey } from '@/lib/music/piano';
import upright from '@/lib/music/upright.json';

import nylon from '@/lib/music/nylon.json';

it.each(['upright', 'nylon'] as const)('keeps every playable %s voice within its recording', instrument => {
  const spec = { upright, nylon }[instrument];
  for (let note = 33; note <= 76; note++) {
    const key = sampleKey(note, instrument);
    expect(Math.abs(Math.log2(key.rate) * 12)).toBeLessThanOrEqual(instrument === 'nylon' ? 2.01 : 4.01);
    expect(key.duration * key.rate).toBeLessThan(spec.seconds);
    expect(key.offset + key.duration * key.rate).toBeLessThan(spec.samples.length * spec.seconds);
  }
  spec.samples.forEach(({midi}, i) => {
    expect(sampleKey(midi, instrument)).toMatchObject({offset:i * spec.seconds, rate:1});
  });
});

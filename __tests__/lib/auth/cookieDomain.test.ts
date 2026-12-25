import { sharedCookieDomain } from '@/lib/auth/cookieDomain';

test.each([
  ['hq.saimor.world', '.saimor.world'],
  ['saimor.world', '.saimor.world'],
  ['HQ.saimor.world:443', '.saimor.world'],
  ['demo.saimor.xyz', null],
  ['notsaimor.world', null],
  ['saimor.world.evil.test', null],
  ['localhost:3000', null],
  [null, null],
])('%s → %s', (host, erwartet) => { expect(sharedCookieDomain(host)).toBe(erwartet); });

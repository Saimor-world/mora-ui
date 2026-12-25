/**
 * Auf *.saimor.world teilen sich die Produktflächen eine Sitzung (Domain-Cookie).
 * Überall sonst (z. B. demo.saimor.xyz) gilt das Cookie nur für genau diesen Host:
 * Ein fremdes Domain-Attribut würde der Browser verwerfen, und eine Demo soll
 * ihre Sitzung mit niemandem teilen.
 */
export function sharedCookieDomain(host: string | null | undefined): string | null {
  const name = (host ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  return name === 'saimor.world' || name.endsWith('.saimor.world') ? '.saimor.world' : null;
}

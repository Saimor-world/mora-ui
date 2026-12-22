import { readable } from '@/lib/demo/readable';

it('lässt Text und Gliederung stehen und nimmt die Formatzeichen weg', () => {
  expect(readable('# Pakete 2026\n\n\n- **Paket Morgenlicht (ab 20 Pers.):** Kaffee, *Obst* – 16,50 €\n* __Tea__ mit `Milch`\n1. Erst [Angebot](https://example.org "x")\n- [ ] offen\n- [x] fertig\n> Notiz\n---\nEnde'))
    .toBe('Pakete 2026\n\n• Paket Morgenlicht (ab 20 Pers.): Kaffee, Obst – 16,50 €\n• Tea mit Milch\n1. Erst Angebot\n☐ offen\n☑ fertig\nNotiz\n\nEnde');
});

it('fasst nichts an, was keine Formatierung ist', () => {
  for (const s of ['Preis 3 * 4 = 12 und 5 * 2 = 10', 'datei_name_alt.pdf', '#1 im Kiez', '-5 °C im Kühlraum', 'Reihe 2 – 40 x 60 cm', '10 % * inkl. MwSt.']) expect(readable(s)).toBe(s);
});

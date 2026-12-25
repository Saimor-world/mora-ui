import { profiles, personal, profileFor, suggest, taskFrom } from '@/features/workworld/profiles';

test('alle 50 Betriebe haben einen eigenen Einstieg und drei Ortsideen', () => {
  expect(new Set(profiles.map(p => p.name)).size).toBe(50);
  for (const p of profiles) {
    expect(profileFor(p.name)).toBe(p);
    expect(p.places).toHaveLength(3);
    expect(p.start).not.toEqual(p.team);
  }
});
test.each([['Ich bin Schreiner.', 'Tischlerei'], ['Ich betreibe eine Bäckerei.', 'Bäckerei'], ['Wir sind eine Agentur', 'Kreativagentur']])('%s', (words, name) => {
  expect(suggest(words).name).toBe(name);
});
test('ohne eindeutige Branche gibt es keine erfundene Zuordnung', () => {
  expect(suggest('Termine prüfen')).toBe(personal);
  expect(suggest('Bäckerei und Café')).toBe(personal);
  expect(profileFor('unbekannt')).toBe(personal);
});
test('eine Selbstbeschreibung lässt die eigentliche Aufgabe editierbar und wörtlich stehen', () => {
  expect(taskFrom('Ich bin Schreiner. Entwurf für Lea prüfen')).toBe('Entwurf für Lea prüfen');
  expect(taskFrom('Angebot: 40 Gäste')).toBe('Angebot: 40 Gäste');
});

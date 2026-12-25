import { senderName } from '@/lib/mora/senderName';

it('macht aus Adressen lesbare Absender und lässt Namen in Ruhe', () => {
  expect(senderName('bestellung@roesterei-hoehenblick.demo')).toBe('Roesterei Hoehenblick');
  expect(senderName('nora.beispiel@gmail.com')).toBe('Nora Beispiel');
  expect(senderName('Nora Beispiel <nora@firma.de>')).toBe('Nora Beispiel');
  expect(senderName('<post@firma.de>')).toBe('Firma');
  expect(senderName('Studio Nordbahnhof')).toBe('Studio Nordbahnhof');
  expect(senderName('')).toBe('');
});

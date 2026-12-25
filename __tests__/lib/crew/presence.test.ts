import { asksFor } from '@/lib/crew/crew';
import { presence } from '@/lib/crew/presence';
const now = Date.parse('2026-12-22T12:00:00Z');
const ago = (min: number) => new Date(now - min * 60_000).toISOString();

test.each([
  [undefined, undefined, false, 'noch nie da'],
  [ago(1), undefined, true, 'da'],
  [ago(6), ago(300), true, 'da'],          // nur mitgelesen zählt
  [ago(300), ago(2), true, 'da'],          // geschrieben zählt auch
  [ago(8), undefined, false, 'vor 8 Min.'],
  [ago(130), undefined, false, 'vor 2 Std.'],
  [ago(1500), undefined, false, 'vor 1 Tag'],
  [ago(4000), undefined, false, 'vor 2 Tagen'],
  ['kaputt', undefined, false, 'noch nie da'],
])('%s / %s', (seen, wrote, here, label) => { expect(presence(seen, wrote, now)).toEqual({ here, label }); });

test('auf einen Menschen warten nur Fragen an ihn, auf Agenten auch Rundfragen', () => {
  const crew = { account: '', members: [{ id: 'marius', name: 'Marius', role: 'owner' as const }, { id: 'astra', name: 'Astra', role: 'agent' as const }, { id: 'grok', name: 'Grok', role: 'agent' as const }] };
  const ask = (id: string, to: string) => ({ id, at: '', from: 'grok', to, kind: 'ask' as const, text: id });
  const msgs = [ask('rund', 'alle'), ask('direkt', 'marius')];
  expect(asksFor(crew, msgs, 'marius').map((m) => m.id)).toEqual(['direkt']);
  expect(asksFor(crew, msgs, 'astra').map((m) => m.id)).toEqual(['rund']);
});

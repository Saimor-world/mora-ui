import { claimConflicts, moraSummary, openAsks, openClaims, parseFunk, type Crew, type FunkMsg } from '@/lib/crew/crew';

const crew: Crew = { account: 'Test', members: [
  { id: 'marius', name: 'Marius', role: 'owner' }, { id: 'claude', name: 'Claude', role: 'agent' }, { id: 'astra', name: 'Astra', role: 'agent' },
] };
const m = (id: string, from: string, kind: FunkMsg['kind'], text: string, extra: Partial<FunkMsg> = {}): FunkMsg => ({ id, at: '2026-12-21T12:00:00Z', from, kind, text, ...extra });

describe('Crew-Funk', () => {
  test('parseFunk liest Zeilen und überspringt kaputte', () => {
    const t = `${JSON.stringify(m('a', 'claude', 'note', 'hi'))}\nkaputt\n\n${JSON.stringify(m('b', 'astra', 'note', 'hallo'))}\n`;
    expect(parseFunk(t).map((x) => x.id)).toEqual(['a', 'b']);
  });
  test('Übernahmen bleiben offen bis fertig oder freigegeben', () => {
    const log = [m('1', 'astra', 'claim', 'Musikbibliothek bauen'), m('2', 'claude', 'claim', 'Planeten Feinschliff'), m('3', 'claude', 'done', 'Planeten Feinschliff fertig')];
    expect(openClaims(log).map((c) => c.id)).toEqual(['1']);
    expect(openClaims([...log, m('4', 'astra', 'release', 'x', { reply: '1' })])).toEqual([]);
  });
  test('Fragen an Marius bleiben offen bis zur Antwort', () => {
    const log = [m('q', 'astra', 'ask', 'Welche Genres?', { to: 'marius' }), m('q2', 'claude', 'ask', 'Für Astra', { to: 'astra' })];
    expect(openAsks(log, 'marius').map((a) => a.id)).toEqual(['q']);
    expect(openAsks([...log, m('r', 'marius', 'note', 'Alle!', { reply: 'q' })], 'marius')).toEqual([]);
  });
  test('Konflikt, wenn zwei an dieselben Dateien wollen', () => {
    const a = m('1', 'astra', 'claim', 'Musik', { files: ['lib/music/**'] });
    const b = m('2', 'claude', 'claim', 'Player', { files: ['lib/music/player.ts'] });
    const c = m('3', 'claude', 'claim', 'Himmel', { files: ['components/os-shell/SkyScene.tsx'] });
    expect(claimConflicts([a, b, c])).toEqual([[a, b]]);
  });
  test('MÔRA fasst zusammen: wer woran, Fragen, Konflikte', () => {
    const s = moraSummary(crew, [
      m('1', 'astra', 'claim', 'Musikbibliothek', { files: ['lib/music/**'] }),
      m('2', 'claude', 'claim', 'Player', { files: ['lib/music/x.ts'] }),
      m('3', 'astra', 'ask', 'Welche Genres?', { to: 'marius' }),
    ]);
    expect(s).toContain('Astra arbeitet an „Musikbibliothek“');
    expect(s).toContain('Achtung');
    expect(s).toContain('Eine Frage wartet auf dich (von Astra)');
  });
});

import { crewExchange, answerCrew, isCrewQuestion, claimConflicts, moraSummary, openAsks, openClaims, parseFunk, type Crew, type FunkMsg } from '@/lib/crew/crew';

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
  test('MÔRA erkennt Crew-Fragen, auch nach Namen', () => {
    expect(isCrewQuestion('Was macht Astra?', crew)).toBe(true);
    expect(isCrewQuestion('Gibt es was Neues im Funk?', crew)).toBe(true);
    expect(isCrewQuestion('Was steht heute an?', crew)).toBe(false);
    expect(isCrewQuestion('Antworte Marius', crew)).toBe(false);
  });
  test('MÔRA antwortet zu einer Person nur aus dem Funk', () => {
    const log = [m('1', 'astra', 'claim', 'Musikbibliothek'), m('2', 'astra', 'commit', 'abc123 auf astra/music-library: 40 Jazz-Rezepte'), m('3', 'astra', 'ask', 'Wie viele Titel pro Stimmung?', { to: 'marius' })];
    const a = answerCrew('was macht astra', crew, log);
    expect(a).toContain('arbeitet gerade an „Musikbibliothek“');
    expect(a).toContain('40 Jazz-Rezepte');
    expect(a).toContain('wartet auf eine Antwort von dir');
    expect(answerCrew('Was macht Claude?', crew, log)).toContain('noch nichts im Funk');
    expect(answerCrew('Welche Commits gab es?', crew, log)).toContain('abc123');
  });
});

test('Head und Grok bezeichnen dieselbe Quelle, ohne aktive Verbindung zu behaupten', () => {
  const team: Crew = { ...crew, members: [...crew.members, {id:'grok', name:'Grok', role:'agent', aliases:['Head']}] };
  expect(isCrewQuestion('Was macht Head?', team)).toBe(true);
  expect(isCrewQuestion('Header ändern', team)).toBe(false);
  expect(answerCrew('Head?', team, [])).toContain('noch nichts im Funk');
  const log = [m('g1', 'grok', 'note', 'Testmeldung')];
  expect(answerCrew('Head?', team, log)).toEqual(answerCrew('Grok?', team, log));
  expect(answerCrew('Head?', team, log)).toContain('Testmeldung');
});

test('MÔRA antwortet nur auf direkte Fragen und startet keine Schleife', () => {
  const team: Crew = { ...crew, members: [...crew.members, {id:'mora',name:'MÔRA',role:'host'}] };
  const question = m('q','astra','ask','Was macht Claude?',{to:'mora'});
  const history = [m('n','claude','note','Teststand')];
  const messages = crewExchange(team,history,question);
  expect(messages).toHaveLength(2);
  expect(messages[1]).toMatchObject({from:'mora',to:'astra',reply:'q',kind:'note'});
  expect(messages[1].text).toContain('Teststand');
  expect(openAsks(messages,'mora')).toEqual([]);
  for (const extra of [{from:'mora'}, {to:'alle'}, {kind:'commit' as const}, {from:'unbekannt'}]) {
    expect(crewExchange(team,history,{...question,...extra})).toHaveLength(1);
  }
  expect(crewExchange(team,history,{...question,kind:'note',text:'Wo stehen wir?'})).toHaveLength(2);
});

test('eine Antwort schließt eine Rundfrage nur für ihren Absender', () => {
  const question = m('q', 'marius', 'ask', 'Stand?', {to:'alle'});
  const log = [question, m('r', 'grok', 'note', 'Geprüft', {reply:'q'})];
  expect(openAsks(log,'grok')).toEqual([]);
  expect(openAsks(log,'marius')).toEqual([]);
  expect(openAsks(log,'astra')).toEqual([question]);
  expect(openAsks([...log,m('a','astra','note','Fertig',{reply:'q'})],'astra')).toEqual([]);
  expect(openAsks([{...question,to:'astra'},log[1]],'astra')).toHaveLength(1);
});

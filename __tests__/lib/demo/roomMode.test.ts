import { dayParts, roomModeFor, teamPulse } from '@/lib/demo/roomMode';

test('jede Abteilung bekommt ihre Arbeitsweise', () => {
  expect(['Küche & Backstube', 'Service & Gastraum', 'Einkauf & Rösterei', 'Events & Catering', 'Team & Schichtplan', 'Buchhaltung & Kasse'].map(roomModeFor))
    .toEqual(['tagesfluss', 'resonanz', 'versorgung', 'resonanz', 'tagesfluss', 'klarheit']);
});

test('Tageslauf zeigt nur heute und sortiert nach Uhrzeit', () => {
  const e = (id: string, date: string, time?: string) => ({ id, title: id, date, time });
  expect(dayParts([e('spät', '2026-12-22', '18:00'), e('b', '2026-12-22', '09:00'), e('a', '2026-12-22', '06:00'), e('morgen', '2026-12-23', '09:00'), e('m', '2026-12-22', '11:30')], '2026-12-22')
    .map((p) => p.items.map((x) => x.id))).toEqual([['a', 'b'], ['m'], ['spät']]);
});

test('Team-Puls: laufende zuerst, je Person eine, ohne Erledigtes, Freigaben und mich', () => {
  const t = (id: string, assignee: string | null, status = 'backlog', title = id) => ({ id, title, status, assignee });
  expect(teamPulse([t('1', 'Lena K.'), t('2', 'Tarek B.', 'in_progress'), t('3', 'Tarek B.'), t('4', 'Mira S.', 'done'), t('5', 'Marius F.'), t('6', null), t('7', 'Inhaber'), t('8', 'David M.', 'backlog', 'Freigabe Kasse')], 'Marius', 5)
    .map((p) => [p.name, p.taskId, p.doing])).toEqual([['Tarek', '2', true], ['Lena', '1', false]]);
});

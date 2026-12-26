import { eventLine, eventTime, type TaskEvent } from '@/lib/links/taskHistory';

const now = new Date(2026, 11, 26, 12, 0);
const line = (e: Partial<TaskEvent>) => eventLine({ id: 'e', at: '', kind: 'changed', actor: 'person', mine: true, ...e }, (id) => (id === 'f1' ? 'Angebote' : ''), now);

it.each<[Partial<TaskEvent>, string | null]>([
  [{ kind: 'created' }, 'Du hast die Aufgabe angelegt'],
  [{ kind: 'created', mail_id: 'm1' }, 'Du hast die Aufgabe aus einer Mail angelegt'],
  [{ kind: 'created', actor: 'sync', mine: false }, 'Aus einer Mail entstanden'],
  [{ kind: 'mail_added', actor: 'sync', mine: false }, 'Neue Mail im selben Gespräch'],
  [{ kind: 'reply_sent' }, 'Du hast geantwortet'],
  [{ field: 'title', old: 'Alt', new: 'Neu' }, 'Du hast den Titel geändert, vorher „Alt“'],
  [{ field: 'due_date', old: '2026-12-28', new: '2027-01-07' }, 'Du hast die Frist von 28.12. auf 7.1.2027 geändert'],
  [{ field: 'due_date', old: null, new: '2026-12-28T09:00' }, 'Du hast die Frist auf 28.12. gesetzt'],
  [{ field: 'due_date', old: '2026-12-28', new: null }, 'Du hast die Frist entfernt, vorher 28.12.'],
  [{ field: 'status', old: 'backlog', new: 'done' }, 'Du hast die Aufgabe erledigt'],
  [{ field: 'status', old: 'done', new: 'in_progress' }, 'Du hast die Aufgabe wieder geöffnet'],
  [{ field: 'status', old: 'done', new: 'backlog', actor: 'sync', mine: false }, 'Durch die neue Mail wieder offen'],
  [{ field: 'assignee', new: 'Mira S.', mine: false, actor_name: 'Jonas K.' }, 'Jonas K. hat Mira S. als zuständig eingetragen'],
  [{ field: 'priority', new: 'high', mine: false }, 'Jemand hat die Priorität auf hoch gesetzt'],
  [{ field: 'folder_id', new: 'f1' }, 'Du hast die Aufgabe in „Angebote“ gelegt'],
  [{ field: 'folder_id', new: 'weg' }, 'Du hast den Ordner geändert'],
  [{ kind: 'decision', new: 'Montag' }, 'Du hast beschlossen: „Montag“'],
  [{ kind: 'decision', old: 'Montag', new: null }, 'Du hast den Beschluss aufgehoben: „Montag“'],
  [{ kind: 'irgendwas' }, null],
  [{ field: 'irgendwas' }, null],
])('%j', (event, expected) => { expect(line(event)).toBe(expected); });

it('nennt Tag und Uhrzeit', () => {
  expect(eventTime(new Date(2026, 11, 26, 9, 5).toISOString(), now)).toBe('heute, 09:05');
  expect(eventTime(new Date(2026, 11, 25, 23, 59).toISOString(), now)).toBe('gestern, 23:59');
  expect(eventTime(new Date(2025, 11, 24, 8, 0).toISOString(), now)).toBe('24.12.2025, 08:00');
  expect(eventTime('kaputt', now)).toBe('');
});

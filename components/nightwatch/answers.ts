import type { BoardView } from '@/features/board/groups';
import type { Thing } from '@/lib/links/links';

export type Question = 'nacht' | 'liegt' | 'kommt';
export const QUESTIONS: [Question, string][] = [['nacht', 'Letzte Nacht'], ['liegt', 'Was liegt noch?'], ['kommt', 'Was kommt?']];
export interface Answer { says: string; items: Thing[] }

const sachen = (n: number) => (n === 1 ? 'Eine Sache' : `${n} Sachen`);
/** Was heute noch offen ist: dieselben Listen wie in „Heute“, damit beide immer dieselbe Zahl nennen. */
export function whatIsLeft(v: BoardView, tasksKnown: boolean, mailKnown: boolean): Answer {
  const items = [...v.needs.filter((t) => t.kind !== 'incident' && (tasksKnown || t.kind !== 'task') && (mailKnown || t.kind !== 'mail')), ...(tasksKnown ? v.due : [])];
  const blind = [tasksKnown ? '' : 'die Aufgaben', mailKnown ? '' : 'die Post'].filter(Boolean).join(' und ');
  const gap = blind ? ` Ich kann ${blind} gerade nicht vollständig lesen.` : '';
  if (items.length) return { says: `${sachen(items.length)} ${items.length === 1 ? 'liegt' : 'liegen'} noch.${gap}`, items };
  return { says: blind ? gap.trim() : v.counts.open ? `Für heute nichts mehr. ${v.counts.open} offene ${v.counts.open === 1 ? 'Aufgabe hat' : 'Aufgaben haben'} noch Zeit.` : 'Nichts. Alles ist erledigt.', items };
}
/** Der nächste Termin von heute, sonst der nächste Tag, an dem etwas steht. */
export function whatIsNext(v: BoardView, past: (e: Thing) => boolean, calendarKnown: boolean): Answer {
  if (!calendarKnown) return { says: 'Ich kann den Kalender gerade nicht lesen.', items: [] };
  const today = v.events.filter((e) => !past(e));
  if (today.length) return { says: today.length === 1 ? 'Heute kommt noch ein Termin.' : `Heute kommen noch ${today.length} Termine.`, items: today };
  return v.later.length ? { says: 'Heute ist nichts mehr. Danach geht es so weiter:', items: v.later } : { says: 'Im Kalender steht nichts mehr, was ich sehen kann.', items: [] };
}

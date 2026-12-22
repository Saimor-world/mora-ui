/**
 * Raum-Modi der Demo (Idee und erste Fassung: Head). Jede Abteilung arbeitet anders,
 * also zeigt ihr Kern etwas anderes. Alles kommt aus den Daten der Abteilung;
 * Beispielwerte ohne Quelle sind auf der Fläche als solche beschriftet.
 */
export type RoomMode = 'tagesfluss' | 'resonanz' | 'versorgung' | 'klarheit';

export function roomModeFor(title: string): RoomMode {
  const s = title.toLowerCase();
  if (/einkauf|r[öo]e?ster|lager/.test(s)) return 'versorgung';
  if (/finanz|buchhaltung|kasse/.test(s)) return 'klarheit';
  if (/service|catering|event|gast/.test(s)) return 'resonanz';
  return 'tagesfluss';
}

export interface DayPart { id: 'morgen' | 'mittag' | 'abend'; label: string; items: { id: string; title: string; time?: string }[] }
/** Heutige Termine auf Morgen, Mittag und Abend verteilt; ohne Uhrzeit stehen sie am Morgen. */
export function dayParts(events: { id: string; title: string; date: string; time?: string }[], today: string): DayPart[] {
  const parts: DayPart[] = [{ id: 'morgen', label: 'Morgen', items: [] }, { id: 'mittag', label: 'Mittag', items: [] }, { id: 'abend', label: 'Abend', items: [] }];
  for (const e of events.filter((x) => x.date === today).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')))
    parts[partOf(e.time ?? '')].items.push(e);
  return parts;
}
export const partOf = (time: string) => (time >= '15:00' ? 2 : time >= '11:30' ? 1 : 0);

/** Eine Freigabe wartet auf die Inhaberin oder den Inhaber. */
export const isApproval = (t: { title: string; assignee?: string | null }) =>
  /^freigabe/i.test(t.title.trim()) || /inhaber/i.test(t.assignee ?? '');

export interface TeamPulse { taskId: string; name: string; doing: boolean; title: string; department: string | null }
/** Wer woran sitzt: je Person eine Aufgabe, laufende zuerst. Nur, was in den Aufgaben steht. */
export function teamPulse(tasks: { id: string; title: string; status: string; assignee?: string | null; department?: string | null }[], me?: string | null, max = 2): TeamPulse[] {
  const seen = new Set<string>();
  const mine = (me ?? '').trim().toLowerCase();
  return [...tasks].filter((t) => t.assignee?.trim() && !/^(done|erledigt|closed|completed)$/i.test(t.status) && !isApproval(t))
    .sort((a, b) => Number(b.status === 'in_progress') - Number(a.status === 'in_progress'))
    .flatMap((t) => {
      const name = t.assignee!.trim(), first = name.split(/\s+/)[0];
      if (seen.has(name) || (mine && first.toLowerCase() === mine.split(/\s+/)[0])) return [];
      seen.add(name);
      return [{ taskId: t.id, name: first, doing: t.status === 'in_progress', title: t.title, department: t.department ?? null }];
    }).slice(0, max);
}

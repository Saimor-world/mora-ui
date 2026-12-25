import type { TodaySnapshot } from '@/lib/api/todayClient';

/** MÔRA hints: short, explainable, derived from what is (and is not) known. */
export function deriveHints(s: TodaySnapshot | null): string[] {
  if (!s) return ['Ich sehe gerade keine belegten Daten für heute. Sobald CORE erreichbar ist, fasse ich deinen Tag zusammen.'];
  const hints: string[] = [];
  const missing = (['mail', 'calendar', 'tasks', 'nightwatch'] as const).filter((k) => s[k].status === 'disconnected' || s[k].status === 'unavailable');
  if (missing.length) hints.push(`Nicht verbunden oder nicht verfügbar: ${missing.map(label).join(', ')}. Ich rechne dort nicht mit „nichts“, sondern mit „unbekannt“.`);
  if (s.calendar.next_event) hints.push(`Nächster Termin: ${s.calendar.next_event.title}${s.calendar.next_event.time ? ` um ${s.calendar.next_event.time}` : ''}.`);
  if ((s.tasks.counts.overdue ?? 0) > 0) hints.push('Einen überfälligen Eintrag zuerst klären würde den Tag spürbar entlasten.');
  if (!hints.length) hints.push('Ruhiger Tag – nichts drängt. Gute Zeit für Fokusarbeit.');
  return hints;
}

function label(k: 'mail' | 'calendar' | 'tasks' | 'nightwatch') {
  return { mail: 'Post', calendar: 'Kalender', tasks: 'Einträge', nightwatch: 'Nightwatch' }[k];
}

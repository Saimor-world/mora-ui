/** Ein Eintrag aus dem Verlauf, wie CORE ihn liefert (GET /v3/tasks/{id}/history). Neueste zuerst. */
export interface TaskEvent {
  id: string; at: string; kind: string; field?: string | null; old?: string | null; new?: string | null;
  actor: string; mine?: boolean; actor_name?: string | null; suggested_by?: string | null; mail_id?: string | null;
}
export interface TaskHistory { task_id: string; complete: boolean; events: TaskEvent[] }

const PRIORITY: Record<string, string> = { low: 'niedrig', medium: 'mittel', high: 'hoch' };

function day(value: string, now: Date): string {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return y && m && d ? `${d}.${m}.${y === now.getFullYear() ? '' : y}` : value;
}

/** „heute, 09:12“. Ohne lesbare Zeit bleibt das Feld leer. */
export function eventTime(at: string, now = new Date()): string {
  const t = new Date(at);
  if (Number.isNaN(t.getTime())) return '';
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 86_400_000);
  const date = days === 0 ? 'heute' : days === 1 ? 'gestern' : `${t.getDate()}.${t.getMonth() + 1}.${t.getFullYear() === now.getFullYear() ? '' : t.getFullYear()}`;
  return `${date}, ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

/** Ein Satz je Eintrag, nur aus dem, was CORE festgehalten hat. Unbekanntes bleibt weg, statt geraten zu werden. */
export function eventLine(e: TaskEvent, folderName: (id: string) => string = () => '', now = new Date()): string | null {
  const sync = e.actor === 'sync', who = e.mine ? 'Du hast' : `${e.actor_name || 'Jemand'} hat`;
  if (e.kind === 'created') return sync ? 'Aus einer Mail entstanden' : e.mail_id ? `${who} die Aufgabe aus einer Mail angelegt` : `${who} die Aufgabe angelegt`;
  if (e.kind === 'mail_added') return 'Neue Mail im selben Gespräch';
  if (e.kind === 'reply_sent') return `${who} geantwortet`;
  if (e.kind === 'decision') return e.new ? `${who} beschlossen: „${e.new}“` : `${who} den Beschluss aufgehoben${e.old ? `: „${e.old}“` : ''}`;
  if (e.kind === 'deleted') return `${who} die Aufgabe gelöscht`;
  if (e.kind !== 'changed') return null;
  if (e.field === 'title') return `${who} den Titel geändert, vorher „${e.old ?? ''}“`;
  if (e.field === 'due_date') {
    if (!e.new) return `${who} die Frist entfernt${e.old ? `, vorher ${day(e.old, now)}` : ''}`;
    return e.old ? `${who} die Frist von ${day(e.old, now)} auf ${day(e.new, now)} geändert` : `${who} die Frist auf ${day(e.new, now)} gesetzt`;
  }
  if (e.field === 'status') {
    if (sync) return 'Durch die neue Mail wieder offen';
    if (e.new === 'done') return `${who} die Aufgabe erledigt`;
    if (e.old === 'done') return `${who} die Aufgabe wieder geöffnet`;
    return e.new === 'in_progress' ? `${who} mit der Aufgabe begonnen` : `${who} die Aufgabe zurückgestellt`;
  }
  if (e.field === 'assignee') return e.new ? `${who} ${e.new} als zuständig eingetragen${e.old ? `, vorher ${e.old}` : ''}` : `${who} die Zuständigkeit entfernt${e.old ? `, vorher ${e.old}` : ''}`;
  if (e.field === 'priority') return e.new ? `${who} die Priorität auf ${PRIORITY[e.new] ?? e.new} gesetzt` : `${who} die Priorität entfernt`;
  if (e.field === 'folder_id') { const name = e.new ? folderName(e.new) : ''; return name ? `${who} die Aufgabe in „${name}“ gelegt` : `${who} den Ordner geändert`; }
  return null;
}

import { create } from 'zustand';
import { roomModeFor, type RoomMode } from './roomMode';

/**
 * Der durchgehende Vorgang der Demo (Idee: Head): eine Anfrage wandert durch vier Räume.
 * Der Stand kommt aus den echten Aufgaben des Vorgangs. Nur wo ein Raum keine Aufgabe dazu hat,
 * merkt sich die Sitzung, dass man weitergegangen ist.
 */
export const CASE_NAME = 'Studio Nordbahnhof';
const names = (...texts: (string | null | undefined)[]) => texts.some((x) => /nordbahnhof/i.test(x ?? ''));

type Mail = { id?: string; subject?: string; from?: string; from_addr?: string };
/** Zum Vorgang gehört nur, was ihn nennt (Titel oder Kennung) oder an seiner Anfrage hängt. Eine gleiche Gästezahl reicht nicht. */
export const mailInCase = (m: Mail) => names(m.id, m.subject, m.from, m.from_addr);
export const taskInCase = (t: Pick<Task, 'id' | 'title' | 'source'>, mails: Mail[]) => names(t.id, t.title)
  || mails.some((m) => m.id && mailInCase(m) && (t.source?.mail_id === m.id || t.source?.mail_id?.startsWith(`${m.id}-`)));

const PATH: { mode: RoomMode; label: string; place: RegExp }[] = [
  { mode: 'resonanz', label: 'Anfrage', place: /catering|event/i },
  { mode: 'tagesfluss', label: 'Vorbereiten', place: /k[üu]e?che|back/i },
  { mode: 'versorgung', label: 'Einkaufen', place: /einkauf|r[öo]e?ster|lager/i },
  { mode: 'klarheit', label: 'Entscheiden', place: /finanz|buchhaltung|kasse/i },
];

type Place = { id: string; title: string };
type Task = { id: string; title: string; status: string; department_id?: string | null; source?: { mail_id: string } | null };
export interface TrailStep { mode: RoomMode; label: string; place: Place; task: Task | null; done: boolean }

/** Leer, wenn es den Vorgang in den Daten nicht gibt oder ein Raum fehlt. */
export function caseTrail(places: Place[], tasks: Task[], mails: Mail[], carried: string[]): TrailStep[] {
  const inCase = (t: Task) => taskInCase(t, mails);
  if (!mails.some(mailInCase) && !tasks.some(inCase)) return [];
  const steps = PATH.flatMap((p): TrailStep[] => {
    const place = places.find((x) => p.place.test(x.title) && roomModeFor(x.title) === p.mode);
    if (!place) return [];
    const mine = tasks.filter((t) => t.department_id === place.id && inCase(t));
    const task = mine.find((t) => t.status !== 'done') ?? mine[0] ?? null;
    return [{ mode: p.mode, label: p.label, place, task, done: task ? task.status === 'done' : carried.includes(p.mode) }];
  });
  return steps.length === PATH.length ? steps : [];
}

/** Lebt außerhalb der Räume, damit der Stand beim Wechsel erhalten bleibt. */
export const useCarried = create<{ carried: string[]; carry: (mode: string) => void }>((set) => ({
  carried: [],
  carry: (mode) => set((s) => (s.carried.includes(mode) ? s : { carried: [...s.carried, mode] })),
}));

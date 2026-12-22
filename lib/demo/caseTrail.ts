import { create } from 'zustand';
import { roomModeFor, type RoomMode } from './roomMode';

/**
 * Der durchgehende Vorgang der Demo (Idee: Head): eine Anfrage wandert durch vier Räume.
 * Der Stand kommt aus den echten Aufgaben des Vorgangs. Nur wo ein Raum keine Aufgabe dazu hat,
 * merkt sich die Sitzung, dass man weitergegangen ist.
 */
export const CASE_NAME = 'Studio Nordbahnhof';
const CASE = /nordbahnhof|\b40[- ](personen|pers\.|portionen|leute|g[äa]ste)/i;
export const belongsToCase = (text?: string | null) => CASE.test(text ?? '');

const PATH: { mode: RoomMode; label: string; place: RegExp }[] = [
  { mode: 'resonanz', label: 'Anfrage', place: /catering|event/i },
  { mode: 'tagesfluss', label: 'Vorbereiten', place: /k[üu]e?che|back/i },
  { mode: 'versorgung', label: 'Einkaufen', place: /einkauf|r[öo]e?ster|lager/i },
  { mode: 'klarheit', label: 'Entscheiden', place: /finanz|buchhaltung|kasse/i },
];

type Place = { id: string; title: string };
type Task = { id: string; title: string; status: string; department_id?: string | null };
export interface TrailStep { mode: RoomMode; label: string; place: Place; task: Task | null; done: boolean }

/** Leer, wenn es den Vorgang in den Daten nicht gibt oder ein Raum fehlt. */
export function caseTrail(places: Place[], tasks: Task[], mails: { subject?: string }[], carried: string[]): TrailStep[] {
  if (!mails.some((m) => belongsToCase(m.subject)) && !tasks.some((t) => belongsToCase(t.title))) return [];
  const inCase = (t: Task) => belongsToCase(t.title) || /nordbahnhof/i.test(t.id);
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

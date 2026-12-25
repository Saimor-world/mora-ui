/**
 * Worauf Môra gerade schaut - und warum.
 *
 * Marius will sie "als Persona sichtbar, die im System lebt, mitdenkt und
 * vorschlaegt". Der CursorAgent dafuer ist seit Monaten fertig gebaut, stand
 * aber in MoraShell auskommentiert als "1.0 gated (future-tier)".
 *
 * Bevor er wieder laeuft, braucht er eine Regel: sie darf nur auf etwas
 * zeigen, das wirklich da ist. Eine Persona, die auf Erfundenes deutet, ist
 * schlimmer als gar keine - sie macht jede spaetere echte Warnung
 * unglaubwuerdig. Und sie schweigt, wenn nichts anliegt: Aufmerksamkeit, die
 * immer an ist, ist keine.
 */

import { attentionSignals } from './localMind';

export interface AttentionTerritory {
    id: string;
    name: string;
    documents: number;
    spaces: number;
    metricSource: 'live' | 'derived' | 'missing';
}

export interface AttentionIncident {
    id: string;
    title: string;
    /** Die Abteilung, die der Vorfall betrifft - ohne sie kein Zeigeziel. */
    targetId?: string | null;
}

export interface AttentionInput {
    territories: AttentionTerritory[];
    openIncidents: AttentionIncident[];
    mailPreview: { subject?: string }[];
    calendarPreview: { title?: string }[];
}

export type AttentionReason = 'incident' | 'missing-source';

export interface MoraAttention {
    targetId: string;
    reason: AttentionReason;
    message: string;
}

/**
 * MÔRAs Zeigefinger im Organisationsfeld. Läuft über dieselbe Engine wie Pult und Heute
 * (lib/mora/localMind attentionSignals): Vorfälle schlagen alles, dann echte Lücken im Bestand.
 * Nichts anliegend heißt nichts sagen.
 */
export function chooseMoraAttention(input: AttentionInput): MoraAttention | null {
    const visible = new Set(input.territories.map((territory) => territory.id));
    const signals = attentionSignals({
        now: new Date(), tasks: [], events: [], mails: [], docs: [],
        departments: input.territories.map((t) => ({ id: t.id, name: t.name })),
        incidents: input.openIncidents.filter((i) => i.targetId && visible.has(i.targetId)).map((i) => ({ id: i.id, title: i.title, department: i.targetId })),
        departmentGaps: input.territories.filter((t) => t.metricSource === 'missing').map((t) => ({ id: t.id, name: t.name })),
    });
    const top = signals.find((x) => (x.kind === 'incident' || x.kind === 'gap') && x.department && visible.has(x.department));
    if (!top?.department) return null;
    return top.kind === 'incident'
        ? { targetId: top.department, reason: 'incident', message: `Offener Vorfall: ${top.title}` }
        : { targetId: top.department, reason: 'missing-source', message: top.title };
}

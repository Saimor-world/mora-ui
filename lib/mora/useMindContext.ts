'use client';
import { useMemo } from 'react';
import { useWorld } from '@/lib/lea/useWorld';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { calendarConfirmed, dueDay, snapshotEvents, snapshotGaps, snapshotIncidents, snapshotMails, snapshotTasks } from './snapshotMind';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { firstName } from '@/lib/auth/displayName';
import { CANONICAL_MORGENROT_DEPARTMENTS, CANONICAL_SHIP_DEPARTMENTS } from '@/lib/universe/shipDepartments';
import type { MindContext } from './localMind';

/** Lokale MÔRA arbeitet nur in der lokalen Vorschau (localhost + Flag), nie gegen echte Daten. */
export function useLocalMindEnabled(): boolean {
  return process.env.NODE_ENV !== 'test' && isLocalPreview();
}

/**
 * Alles, was MÔRA in der Vorschau wissen darf, aus denselben Quellen, die das OS
 * gerade zeigt: Aufgaben (inkl. lokal abgehakter), Termine, Post-Schnappschuss
 * und die Dokumente der Beispiel-Abteilungen.
 */
export function useMindContext(): MindContext {
  const world = useWorld();
  const today = useScopedToday({ enabled: true });
  const user = useSessionStore((s) => s.user);
  const featureId = useOsShellStore((s) => s.activeFeatureId);
  const seeds = world.companyId === 'demo-morgenrot' ? CANONICAL_MORGENROT_DEPARTMENTS : CANONICAL_SHIP_DEPARTMENTS;

  return useMemo<MindContext>(() => {
    const deptOfTask = new Map<string, string>();
    const docs: MindContext['docs'] = [];
    for (const d of seeds) {
      for (const t of d.tasks) deptOfTask.set(t.id, d.id);
      for (const f of d.folders) for (const doc of f.docs) docs.push({ id: doc.id, title: doc.title, content: doc.content, department: d.name, folder: f.name });
    }
    // Dieselbe Mail-Lesart wie Heute (inkl. CORE-Einordnung needs_you).
    const mails = snapshotMails(today.snapshot);
    return {
      now: new Date(),
      featureId,
      userName: firstName(user as never) || null,
      // Welt zuerst; fehlt sie (noch), dieselben Daten aus dem Tages-Snapshot.
      tasks: world.tasks.length
        ? world.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, due_date: dueDay(t.due_date), assignee: t.assignee, department: deptOfTask.get(t.id) ?? null }))
        : snapshotTasks(today.snapshot),
      events: world.events.length
        ? world.events.map((e) => ({ id: e.id, title: e.title, date: e.date, time: e.time, department: (e as { department_id?: string | null }).department_id ?? null }))
        : snapshotEvents(today.snapshot),
      mails,
      docs,
      departments: seeds.map((d) => ({ id: d.id, name: d.name })),
      incidents: snapshotIncidents(today.snapshot),
      gaps: snapshotGaps(today.snapshot),
      calendarUnknown: world.enabled && world.calendarUnavailable && !calendarConfirmed(today.snapshot) && !isLocalPreview(),
    };
  }, [seeds, today.snapshot, user, featureId, world.tasks, world.events, world.enabled, world.calendarUnavailable]);
}

/** Nur in der lokalen Vorschau: Kontext für die lokale Engine. Im Live-Betrieb immer null,
 *  damit nie still auf lokale Antworten ausgewichen wird. Der Schalter ist pro Build konstant,
 *  die bedingte Hook-Nutzung daher stabil. */
export function useOptionalMindContext(): MindContext | null {
  const enabled = useLocalMindEnabled();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return enabled ? useMindContext() : null;
}


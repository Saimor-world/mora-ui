'use client';
import { useCallback } from 'react';
import { useWorld } from '@/lib/lea/useWorld';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { openOriginalMail } from '@/features/post/originalMail';
import type { MindAction } from './localMind';

export interface MindActionResult {
  ok: boolean;
  /** Kurze Rückmeldung für die Person („Erledigt“, „Entwurf kopiert“). */
  note: string;
  /** Rückgängig, wenn die Aktion umkehrbar war. */
  undo?: () => void;
}

/**
 * Führt MÔRA-Aktionen nach den drei Regeln aus:
 *  ansicht        → sofort (nur Navigation)
 *  lokal          → ein Klick, rückgängig machbar (Aufgabe abhaken/anlegen)
 *  aussenwirkung  → nur vorbereiten: Der Entwurf wird kopiert und die Mail geöffnet; gesendet wird nichts.
 */
export function useMindActions(navigate: (featureId: string) => void) {
  const world = useWorld();
  const day = useDayActions(world.companyId ?? null);

  return useCallback(async (action: MindAction): Promise<MindActionResult> => {
    switch (action.kind) {
      case 'navigate':
        navigate(action.target);
        return { ok: true, note: 'Geöffnet' };
      case 'open-doc':
        navigate('knowledge');
        return { ok: true, note: 'Wissen geöffnet' };
      case 'open-mail':
        if (useOsShellStore.getState().activeFeatureId !== 'post') openOriginalMail(action.mailId);
        else useOsShellStore.getState().setPostOpenId(action.mailId);
        return { ok: true, note: 'Mail geöffnet' };
      case 'complete-task': {
        const task = world.tasks.find((t) => t.id === action.taskId);
        if (!task) return { ok: false, note: 'Aufgabe nicht gefunden' };
        const ok = await day.setDone(task, true, 'mora');
        return ok
          ? { ok: true, note: 'Erledigt', undo: () => { void day.setDone({ ...task, status: 'done' }, false); } }
          : { ok: false, note: 'Konnte nicht abgehakt werden' };
      }
      case 'create-task': {
        const ok = await day.addTask(action.title, null, action.due, null, null, 'mora');
        return ok ? { ok: true, note: 'Aufgabe angelegt' } : { ok: false, note: 'Konnte nicht angelegt werden' };
      }
      case 'draft-reply': {
        let copied = false;
        try { await navigator.clipboard?.writeText(action.text); copied = true; } catch { /* kein Zugriff auf die Zwischenablage */ }
        if (useOsShellStore.getState().activeFeatureId !== 'post') openOriginalMail(action.mailId);
        else useOsShellStore.getState().setPostOpenId(action.mailId);
        return { ok: true, note: copied ? 'Entwurf kopiert · nichts gesendet' : 'Mail geöffnet · nichts gesendet' };
      }
      default:
        return { ok: false, note: 'Unbekannte Aktion' };
    }
  }, [navigate, world.tasks, day]);
}

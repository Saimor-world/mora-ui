'use client';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { corePost, isLocalDemoFallback } from '@/lib/api/http';
import { isDemoScopeActive } from '@/lib/demo/demoSourceGuard';
import { resolveSurfaceProfile } from '@/lib/os/surfaceProfile';
import { invalidateToday } from '@/lib/os/useScopedToday';
import { localISO, type WorldTask } from './world';
import { useWorldTaskQueryKey } from './worldTaskKey';
import { universeNavigationScope } from './universeFocus';

/**
 * Aufgaben abhaken, zurücknehmen und für morgen anlegen – über die bestehenden
 * CORE-Endpunkte POST /v3/tasks/{id} und POST /v3/tasks. Erledigt erst nach passender Bestätigung.
 * Im Demo- oder lokalen Fallback-Modus (`isLocalDemoFallback()`) bleiben Änderungen lokal im Cache bestehen.
 * Nach jeder Änderung wird auch der Heute-Schnappschuss (Dock: Heute-Zahl) neu geladen.
 */
/** Merkt den Status vor dem Abhaken, damit „wieder öffnen“ in_progress etc. zurückbringt (clientseitig). */
const priorStatus = new Map<string, string>();

export function isDemoOrLocalCompany(companyId: string | null) {
  return (
    process.env.NODE_ENV !== 'test' &&
    (isDemoScopeActive() || isLocalDemoFallback() || companyId === 'company-local-demo' ||
      // Die offizielle Demo hat einen eigenen Server: Dort arbeiten mehrere zusammen, also muss jeder Haken dort ankommen.
      (Boolean(companyId?.startsWith('demo-')) && !resolveSurfaceProfile(window.location.hostname).isPublicDemoSurface))
  );
}

export function useDayActions(companyId: string | null) {
  const qc = useQueryClient();
  const key = useWorldTaskQueryKey(companyId);
  const scope = universeNavigationScope();

  const patch = (fn: (list: WorldTask[]) => WorldTask[]) => {
    const prev = qc.getQueryData<WorldTask[]>(key);
    qc.setQueryData<WorldTask[]>(key, fn(prev ?? []));
    return prev;
  };

  const setDone = useCallback(async (task: WorldTask, done: boolean, suggestedBy?: 'mora') => {
    if (!companyId || scope !== universeNavigationScope() || (task.company_id && task.company_id !== companyId)) return false;
    if (!qc.getQueryData<WorldTask[]>(key)?.some(t => t.id === task.id)) return false;
    const historyKey = JSON.stringify([key, task.id]);
    const status = done ? 'done' : priorStatus.get(historyKey) || 'backlog';
    // CORE nimmt beim Zurückholen nur backlog und in_progress an; „todo“ aus alten Daten heißt dasselbe wie backlog.
    const previous = task.status === 'in_progress' ? 'in_progress' : 'backlog';
    const apply = () => {
      if (done) priorStatus.set(historyKey, previous);
      else priorStatus.delete(historyKey);
      patch(list => list.map(t => t.id === task.id ? { ...t, status } : t));
      invalidateToday();
      return true;
    };
    if (isDemoOrLocalCompany(companyId)) {
      if (!qc.getQueryData<WorldTask[]>(key)?.some(t => t.id === task.id)) return false;
      return apply();
    }
    try {
      const res = await corePost(`/v3/tasks/${encodeURIComponent(task.id)}`, { status, ...(suggestedBy ? { suggested_by: suggestedBy } : {}) });
      if (scope !== universeNavigationScope()) return false;
      const confirmed = (res && (res.data ?? res)) as WorldTask | null;
      if (confirmed?.id !== task.id || confirmed.status !== status ||
        (confirmed.company_id && confirmed.company_id !== companyId)) return false;
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      return apply();
    } catch {
      return false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  const addForTomorrow = useCallback(async (title: string) => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    const due = localISO(t);
    if (isDemoOrLocalCompany(companyId)) {
      const localCreated: WorldTask = {
        id: `task-local-${Date.now().toString(36)}`,
        title,
        status: 'backlog',
        due_date: due,
      };
      patch((l) => [...l, localCreated]);
      invalidateToday();
      return true;
    }
    const res = await corePost('/v3/tasks', { title, due_date: due, company_id: companyId ?? undefined }).catch(() => null);
    const created = (res && (res.data ?? res)) as WorldTask | null;
    if (!created?.id) return false;
    patch((l) => [...l, created]);
    qc.invalidateQueries({ queryKey: ['tasks'] });
    invalidateToday();
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  /** CORE v3 persists the folder; a department-only assignment is not yet supported. */
  const addTask = useCallback(async (title: string, folderId?: string | null, due?: string | null, departmentId?: string | null, assignee?: string | null, suggestedBy?: 'mora') => {
    if (!companyId || scope !== universeNavigationScope()) return false;
    if (isDemoOrLocalCompany(companyId)) {
      const localTask: WorldTask = {
        id: `task-local-${Date.now().toString(36)}`,
        title,
        status: 'backlog',
        due_date: due || undefined,
        ...(folderId ? { folder_id: folderId } : {}),
        ...(departmentId ? ({ department_id: departmentId } as Partial<WorldTask>) : {}),
        ...(assignee ? { assignee } : {}),
      };
      patch((l) => [localTask, ...l]);
      invalidateToday();
      return true;
    }
    // Do not create an orphan task when the requested placement cannot be persisted.
    if (departmentId && !folderId) return false;
    const payload: Record<string, unknown> = {
      title,
      due_date: due || undefined,
      folder_id: folderId || undefined,
      company_id: companyId ?? undefined,
      ...(assignee ? { assignee } : {}),
      ...(suggestedBy ? { suggested_by: suggestedBy } : {}),
    };
    const res = await corePost('/v3/tasks', payload).catch(() => null);
    const created = (res && (res.data ?? res)) as WorldTask | null;
    if (scope !== universeNavigationScope() || !created?.id ||
        (created.company_id && created.company_id !== companyId) ||
        (folderId && created.folder_id !== folderId) ||
        (assignee && created.assignee !== assignee)) return false;
    patch((l) => [...l, created]);
    qc.invalidateQueries({ queryKey: ['tasks'] });
    invalidateToday();
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  /** Bestehende Aufgabe einem Ordner zuordnen. Nur wahr, wenn CORE die folder_id wirklich zurückgibt –
   *  heute kennt TaskUpdate das Feld noch nicht, dann bleibt die Aufgabe ehrlich „noch nicht zugeordnet“. */
  const assignFolder = useCallback(async (task: WorldTask, folderId: string) => {
    if (!companyId || scope !== universeNavigationScope() || (task.company_id && task.company_id !== companyId) ||
        !qc.getQueryData<WorldTask[]>(key)?.some(t => t.id === task.id)) return false;
    if (isDemoOrLocalCompany(companyId)) {
      patch((l) => l.map((t) => (t.id === task.id ? { ...t, folder_id: folderId } : t)));
      invalidateToday();
      return true;
    }
    const res = await corePost(`/v3/tasks/${encodeURIComponent(task.id)}`, { folder_id: folderId }).catch(() => null);
    const upd = (res && (res.data ?? res)) as WorldTask | null;
    if (scope !== universeNavigationScope() || upd?.id !== task.id || (upd.company_id && upd.company_id !== companyId) || upd.folder_id !== folderId) return false;
    patch((l) => l.map((t) => (t.id === task.id ? { ...t, folder_id: folderId } : t)));
    qc.invalidateQueries({ queryKey: ['tasks'] });
    invalidateToday();
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  /** Titel, Fälligkeit, Stand oder Zuständigkeit – POST /v3/tasks/{id}. Quelle bleibt unverändert. */
  const update = useCallback(async (task: WorldTask, change: { title?: string; due_date?: string; status?: string; assignee?: string }) => {
    if (!companyId || scope !== universeNavigationScope() || (task.company_id && task.company_id !== companyId) ||
        !qc.getQueryData<WorldTask[]>(key)?.some(t => t.id === task.id)) return false;
    const apply = () => {
      patch(l => l.map(t => t.id === task.id ? { ...t, ...change } : t));
      invalidateToday();
      return true;
    };
    if (isDemoOrLocalCompany(companyId)) return apply();
    try {
      const res = await corePost(`/v3/tasks/${encodeURIComponent(task.id)}`, change);
      const confirmed = (res?.data ?? res) as WorldTask | null;
      if (scope !== universeNavigationScope() || confirmed?.id !== task.id ||
          (confirmed.company_id && confirmed.company_id !== companyId) ||
          Object.entries(change).some(([field, value]) => (confirmed[field as keyof WorldTask] ?? '') !== value) ||
          (task.source?.kind === 'mail' && (confirmed.source?.kind !== 'mail' || confirmed.source.mail_id !== task.source.mail_id)) ||
          (task.assignee && change.assignee === undefined && confirmed.assignee !== task.assignee)) return false;
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      return apply();
    } catch {
      return false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  /** Beschluss festhalten oder mit leerem Text aufheben – POST /v3/tasks/{id}/decision. Gilt erst, wenn CORE ihn zurückgibt. */
  const decide = useCallback(async (task: WorldTask, text: string) => {
    if (!companyId || scope !== universeNavigationScope() || (task.company_id && task.company_id !== companyId) ||
        !qc.getQueryData<WorldTask[]>(key)?.some(t => t.id === task.id)) return false;
    try {
      const res = await corePost(`/v3/tasks/${encodeURIComponent(task.id)}/decision`, { text });
      const confirmed = (res?.data ?? res) as WorldTask | null;
      if (scope !== universeNavigationScope() || confirmed?.id !== task.id || (confirmed.decision?.text ?? '') !== text.trim()) return false;
      patch(l => l.map(t => t.id === task.id ? { ...t, decision: confirmed.decision ?? null } : t));
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      return true;
    } catch {
      return false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, companyId, key, scope]);

  /** Termin anlegen – POST /v3/calendar/events. 'unsicher' heißt: CORE hat nicht bestätigt, er kann trotzdem angekommen sein. */
  const addEvent = useCallback(async (event: { title: string; date: string; time?: string; duration: number }): Promise<'ok' | 'unsicher'> => {
    if (!companyId || scope !== universeNavigationScope()) return 'unsicher';
    const saved = await corePost('/v3/calendar/events', event).catch(() => null);
    const created = (saved && (saved.data ?? saved)) as { id?: string; date?: string } | null;
    if (!created?.id || (created.date && created.date !== event.date)) return 'unsicher';
    void qc.invalidateQueries({ queryKey: ['lea-world', 'calendar-read'] });
    invalidateToday();
    return 'ok';
  }, [qc, companyId, scope]);

  return { setDone, addForTomorrow, addTask, assignFolder, update, decide, addEvent, canAddEvent: Boolean(companyId) && !isDemoOrLocalCompany(companyId) };
}

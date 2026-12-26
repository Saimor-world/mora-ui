'use client';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CoreError, coreGet } from '@/lib/api/http';
import { isDemoOrLocalCompany } from '@/lib/lea/useDayActions';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { eventLine, eventTime, type TaskEvent, type TaskHistory as History } from '@/lib/links/taskHistory';
import type { WorldTask } from '@/lib/lea/world';
import { openOriginalMail } from '@/features/post/originalMail';

const SHORT = 4;

/** null heißt: Dieser CORE kennt noch keinen Verlauf. Alles andere, was nicht lesbar ist, ist ein Fehler. */
async function load(id: string): Promise<History | null> {
  try {
    const history = await coreGet(`/v3/tasks/${encodeURIComponent(id)}/history`, { throwAuthErrors: true }) as History | null;
    if (history?.task_id !== id || !Array.isArray(history.events)) throw new Error('history unreadable');
    return history;
  } catch (e) {
    if (e instanceof CoreError && e.status === 404) return null;
    throw e;
  }
}

interface Of { task: WorldTask; companyId: string | null; version: string }
/** `version` ändert sich mit der Aufgabe: Nach jeder Änderung wird der Verlauf neu geholt. */
function useTaskHistory({ task, companyId, version }: Of) {
  return useQuery({
    queryKey: ['task-history', universeNavigationScope(), companyId, task.id, version], queryFn: () => load(task.id),
    enabled: Boolean(companyId) && !isDemoOrLocalCompany(companyId), staleTime: 30_000, retry: false,
    placeholderData: (previous) => previous?.task_id === task.id ? previous : undefined,
  });
}

/** Nur wenn der Verlauf es belegt: Die Aufgabe war erledigt, und die Post hat sie zurückgeholt. */
export function ReopenedByMail(of: Of) {
  const last = useTaskHistory(of).data?.events.find((e) => e.kind === 'changed' && e.field === 'status');
  return last?.actor === 'sync' && last.old === 'done' ? <small data-testid="thing-reopened">War erledigt, durch die neue Mail wieder offen.</small> : null;
}

/** Was mit der Aufgabe geschah, wer es war und ob der Vorschlag von MÔRA kam. */
export function TaskHistory({ folderName, ...of }: Of & { folderName: (id: string) => string }) {
  const [all, setAll] = useState(false), query = useTaskHistory(of);
  if (query.isError) return <section aria-label="Verlauf" className="thing__history" data-testid="task-history"><h4>Verlauf</h4><p>Der Verlauf lässt sich gerade nicht laden. <button type="button" onClick={() => void query.refetch()}>Noch einmal</button></p></section>;
  const lines = (query.data?.events ?? []).map((event) => ({ event, line: eventLine(event, folderName) })).filter((x): x is { event: TaskEvent; line: string } => Boolean(x.line));
  if (!lines.length) return null;
  const shown = all ? lines : lines.slice(0, SHORT);
  return (
    <section aria-label="Verlauf" className="thing__history" data-testid="task-history">
      <h4>Verlauf</h4>
      <ol>{shown.map(({ event, line }) => (
        <li key={event.id} data-actor={event.actor}>
          <time dateTime={event.at}>{eventTime(event.at)}</time>
          <span>{line}{event.suggested_by === 'mora' ? <small>Vorschlag von MÔRA, bestätigt von {event.mine ? 'dir' : event.actor_name || 'jemandem'}</small> : null}
            {event.mail_id && event.kind !== 'changed' ? <button type="button" onClick={() => openOriginalMail(event.mail_id!)}>Mail ansehen</button> : null}</span>
        </li>))}</ol>
      {lines.length > SHORT ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Weniger anzeigen' : `Alle ${lines.length} anzeigen`}</button> : null}
      {query.data?.complete || (!all && lines.length > SHORT) ? null : <p>Was davor war, wurde noch nicht festgehalten.</p>}
    </section>
  );
}

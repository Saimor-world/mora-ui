'use client';
import { useContext, useEffect, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { corePost } from '@/lib/api/http';
import { Button, Text } from '@/components/os-kit';
import { capturePersonalSourceScope } from '@/lib/demo/demoSourceGuard';
import { useNavStore } from '@/lib/store/navStore';
import { invalidateToday } from '@/lib/os/useScopedToday';
import type { TodayTask } from '@/lib/api/todayClient';
import { hasMail, type MailSource } from '@/lib/links/mailSource';

import type { FPlanet } from '@/lib/lea/finder';

export function mailTaskFolders(finder: FPlanet[]) {
  const folders = finder.filter(p => p.kind === 'department').flatMap(p =>
    p.moons.map(m => ({ id: m.id, department: p.id, label: p.name + ' · ' + m.name })));
  const seen = new Set<string>();
  const ambiguous = new Set<string>();
  for (const { id } of folders) {
    if (seen.has(id)) ambiguous.add(id);
    seen.add(id);
  }
  return folders.filter(f => f.id && !ambiguous.has(f.id));
}

function sourceOf(task: { source?: MailSource | null } | null | undefined, mailId: string): boolean {
  return task?.source?.kind === 'mail' && hasMail(task.source, mailId);
}

/** Eintrag zur geöffneten Originalmail. Zustand gilt nur für diese Firma und diese Mail. */
export function MailLinkedTask({
  mailId, company, identity, subject, linked, folders, refreshing,
}: {
  mailId: string; company: string; identity: string; subject: string; linked: TodayTask | null; folders?: ReturnType<typeof mailTaskFolders>; refreshing?: boolean;
}) {
  const [selected, setFolder] = useState('');
  const folder = folders?.length === 1 ? folders[0].id : selected;
  const [input, setTitle] = useState<string>();

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<TodayTask | null>(null);
  const task = saved ?? linked;
  // Wird die Aufgabe daneben geändert, gilt ihr neuer Titel; Angefangenes im Feld bleibt stehen.
  useEffect(() => {
    if (!linked?.title) return;
    setSaved(null);
    setTitle(current => (current === saved?.title ? undefined : current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked?.title]);
  const title = input ?? task?.title ?? subject;
  const assignee = task?.assignee;
  const queryClient = useContext(QueryClientContext);

  const destination = folders?.find(f => f.id === folder);
  const missingFolder = !task && !!folders?.length && !destination;
  const current = () => capturePersonalSourceScope(identity)() && useNavStore.getState().activeCompanyId === company;

  const save = async () => {
    const next = title.trim();
    if (!next || missingFolder || refreshing || busy || !current()) return;
    setBusy(true);
    setError('');
    try {
      const existing = saved ?? linked;
      const data = existing
        ? await corePost(`/v3/tasks/${encodeURIComponent(existing.id)}`, { title: next }, { throwAuthErrors: true })
        : await corePost('/v3/tasks', {
          title: next,
          ...(destination ? { folder_id: destination.id } : {}),
          company_id: company,
          source: { kind: 'mail', mail_id: mailId },
        }, { throwAuthErrors: true });
      if (!current()) return;
      // Der Mail-Abgleich legt Aufgaben ohne Firma an; beim Umbenennen ist das kein Widerspruch.
      const sameCompany = data?.company_id === company || Boolean(existing && !data?.company_id);
      if (!data?.id || !sameCompany || data.title !== next || (!existing && destination && (data.folder_id !== destination.id || (data.department_id && data.department_id !== destination.department))) || !sourceOf(data, mailId)) {
        throw new Error('unconfirmed');
      }
      if (existing && data.id !== existing.id) throw new Error('unconfirmed');
      if (assignee && data.assignee !== assignee) throw new Error('unconfirmed');
      setSaved({
        id: data.id,
        title: data.title ?? next,
        status: data.status ?? existing?.status ?? 'backlog',
        source: data.source,
        assignee: data.assignee ?? assignee,
        company_id: data.company_id ?? company,
      });
      setTitle(data.title ?? next);
      // Today can expose the new link before the workspace can resolve its folder.
      await queryClient?.invalidateQueries({ queryKey: ['lea-world'] });
      if (current()) invalidateToday();
    } catch {
      if (current()) setError(existingError(saved ?? linked));
    } finally {
      if (current()) setBusy(false);
    }
  };

  return (
    <section className="os-mail__task" aria-label="Eintrag zur Mail" data-testid="post-linked-task-form">
      <Text variant="meta">{task ? 'Verknüpfter Eintrag' : 'Eintrag aus dieser Mail'}</Text>
      <label className="os-mail__task-label">
        Titel
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="!rounded-full" aria-label="Titel des Eintrags"
          data-testid="post-linked-task-title"
          disabled={busy}
        />
      </label>
      {task?.assignee ? <Text variant="meta">Zuständig: {task.assignee}</Text> : null}
      {!task && !!folders?.length && <label className="os-mail__task-label">Arbeitsort
        <select className="os-input !rounded-full" disabled={busy} value={folder} onChange={event => setFolder(event.target.value)}>
          <option value="">Ordner wählen</option>
          {folders.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>}
      <Button size="sm" onClick={() => void save()} disabled={refreshing || busy || !title.trim() || missingFolder} data-testid="post-linked-task-save">
        {task ? 'Titel speichern' : 'Eintrag anlegen'}
      </Button>
      {error ? <p role="alert" data-testid="post-linked-task-error">{error}</p> : null}
    </section>
  );
}

function existingError(task: TodayTask | null): string {
  return task ? 'Der Titel konnte nicht gespeichert werden.' : 'Der Eintrag konnte nicht angelegt werden.';
}

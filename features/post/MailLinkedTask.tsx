'use client';
import { useContext, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { corePost } from '@/lib/api/http';
import { Button, Text } from '@/components/os-kit';
import { capturePersonalSourceScope } from '@/lib/demo/demoSourceGuard';
import { useNavStore } from '@/lib/store/navStore';
import { invalidateToday } from '@/lib/os/useScopedToday';
import type { TodayTask } from '@/lib/api/todayClient';

type MailSource = { kind: 'mail'; mail_id: string };

function sourceOf(task: { source?: MailSource | null } | null | undefined, mailId: string): boolean {
  return task?.source?.kind === 'mail' && task.source.mail_id === mailId;
}

/** Eintrag zur geöffneten Originalmail. Zustand gilt nur für diese Firma und diese Mail. */
export function MailLinkedTask({
  mailId, company, identity, subject, linked,
}: {
  mailId: string; company: string; identity: string; subject: string; linked: TodayTask | null;
}) {
  const [title, setTitle] = useState(linked?.title || subject || '');
  const [assignee] = useState(linked?.assignee ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<TodayTask | null>(linked);
  const queryClient = useContext(QueryClientContext);

  const current = () => capturePersonalSourceScope(identity)() && useNavStore.getState().activeCompanyId === company;

  const save = async () => {
    const next = title.trim();
    if (!next || busy || !current()) return;
    setBusy(true);
    setError('');
    try {
      const existing = saved ?? linked;
      const data = existing
        ? await corePost(`/v3/tasks/${encodeURIComponent(existing.id)}`, { title: next }, { throwAuthErrors: true })
        : await corePost('/v3/tasks', {
          title: next,
          company_id: company,
          source: { kind: 'mail', mail_id: mailId },
        }, { throwAuthErrors: true });
      if (!current()) return;
      if (!data?.id || (data.company_id && data.company_id !== company) || !sourceOf(data, mailId)) {
        throw new Error('unconfirmed');
      }
      if (existing && data.id !== existing.id) throw new Error('unconfirmed');
      if (assignee && data.assignee !== assignee) throw new Error('unconfirmed');
      setSaved({
        id: data.id,
        title: data.title ?? next,
        status: data.status ?? existing?.status ?? 'backlog',
        source: { kind: 'mail', mail_id: mailId },
        assignee: data.assignee ?? assignee,
        company_id: data.company_id ?? company,
      });
      setTitle(data.title ?? next);
      invalidateToday();
      void queryClient?.invalidateQueries({ queryKey: ['lea-world'] });
    } catch {
      if (current()) setError(existingError(saved ?? linked));
    } finally {
      if (current()) setBusy(false);
    }
  };

  const task = saved ?? linked;
  return (
    <section className="os-mail__task" aria-label="Eintrag zur Mail" data-testid="post-linked-task-form">
      <Text variant="meta">{task ? 'Verknüpfter Eintrag' : 'Eintrag aus dieser Mail'}</Text>
      <label className="os-mail__task-label">
        Titel
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Titel des Eintrags"
          data-testid="post-linked-task-title"
          disabled={busy}
        />
      </label>
      {task?.assignee ? <Text variant="meta">Zuständig: {task.assignee}</Text> : null}
      <Button size="sm" onClick={() => void save()} disabled={busy || !title.trim()} data-testid="post-linked-task-save">
        {task ? 'Titel speichern' : 'Eintrag anlegen'}
      </Button>
      {error ? <p role="alert" data-testid="post-linked-task-error">{error}</p> : null}
    </section>
  );
}

function existingError(task: TodayTask | null): string {
  return task ? 'Der Titel konnte nicht gespeichert werden.' : 'Der Eintrag konnte nicht angelegt werden.';
}

'use client';
import { localISO, shortDate } from '@/lib/lea/world';
import React, { useMemo } from 'react';
import { CalendarDays, Inbox } from 'lucide-react';
import { mailTaskFolders } from './MailLinkedTask';
import { MailClient } from './MailClient';
import { RelatedHere } from '@/features/board/RelatedHere';
import { hasMail } from '@/lib/links/mailSource';
import { linkedWork } from './data/linkedWork';
import { linkedTaskTarget } from './data/linkedTaskTarget';
import { useWorld } from '@/lib/lea/useWorld';
import { useMindContext } from '@/lib/mora/useMindContext';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import type { TodayTask } from '@/lib/api/todayClient';
import { Button, SampleTag, FailureState, Loading, Stack, StateView, Status, Surface, Text } from '@/components/os-kit';
import { classifyCoreFailure } from '@/lib/os-prototype/coreFailure';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import type { FeatureSurfaceProps } from '../types';
import { usePostCalendar, usePostInbox, type PostEvent, type PostMessage } from './data/usePost';
import { useNavStore } from '@/lib/store/navStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { CalendarContinuity } from '@/components/home/CalendarContinuity';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { useDemoScopeActive } from '@/lib/demo/demoSourceGuard';
import { isLocalDemoFallback } from '@/lib/api/http';

function Column({ icon, title, action, children }: { icon: React.ReactNode; title: string; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <Surface padding={5} style={{ minHeight: 320 }}>
      <Stack direction="row" justify="space-between" align="center" className="mb-4">
        <Stack direction="row" gap={2} align="center"><span className="os-tone-faint" aria-hidden>{icon}</span><Text variant="title" as="h2">{title}</Text></Stack>
        {action}
      </Stack>
      {children}
    </Surface>
  );
}

function QueryBody<T>({ q, empty, render, subject, allowEmpty = false }: { q: { isLoading: boolean; isError: boolean; error: unknown; data: T[] | null | undefined; refetch: () => void; fetchStatus: string }; empty: string; allowEmpty?: boolean; render: (items: T[]) => React.ReactNode; subject: string }) {
  if (q.isLoading) return <Loading lines={4} />;
  if (q.isError) return <FailureState kind={classifyCoreFailure(q.error)} compact subject={subject} onRetry={q.refetch} />;
  if (q.fetchStatus === 'idle' && q.data === undefined) return <FailureState kind="unauthenticated" compact subject={subject} />;
  if (q.data === null) return <StateView kind="not_configured" compact copy="CORE hat keine Daten geliefert – Quelle nicht verbunden oder nicht erreichbar." detail={subject} />;
  if (!q.data || (!allowEmpty && q.data.length === 0)) return <StateView kind="empty" compact title={empty} />;
  return <>{render(q.data)}</>;
}


const relatedTo = (mailId: string) => <RelatedHere key={mailId} thingKey={`mail:${mailId}`} />;

export default function PostSurface({ preview, navigate, windowed }: FeatureSurfaceProps & { windowed?: boolean }) {
  const sessionCompany = useSessionStore(s => s.user?.active_company_id);
  const navigationCompany = useNavStore(s => s.activeCompanyId);
  const hasSession = useSessionStore((s) => Boolean(s.user?.tenant_id));
  const demo = useDemoScopeActive();
  const localFallback = isLocalDemoFallback();
  const sample = Boolean(preview) && !hasSession;
  const { snapshot, loading, loadError, tenantId, userId, activeCompanyId } = useScopedToday();
  const live = hasSession && !demo && !localFallback && !sample;
  const rolePreview = useOsShellStore(s => s.rolePreview);
  const world = useWorld();
  const { links } = useMindContext();
  const isRelated = (mailId: string, taskId: string) => Boolean(links?.related(`mail:${mailId}`).some(({ thing }) => thing.key === `task:${taskId}`));
  const navigationScope = universeNavigationScope();
  const canCreate = useSessionStore(s => s.permissions?.canCreate && !s.user?.is_demo);
  const worldReady = live && rolePreview === 'owner' && !!activeCompanyId &&
    world.enabled && world.companyId === activeCompanyId && !world.loading && !world.failed && !world.tasksUnavailable;
  const taskFolders = useMemo(() => worldReady && canCreate && activeCompanyId === sessionCompany &&
    activeCompanyId === navigationCompany ? mailTaskFolders(world.finder) : undefined,
    [worldReady, canCreate, activeCompanyId, sessionCompany, navigationCompany, world.finder]);
  const relatedTasks = useMemo(() => {
    if (!live || rolePreview !== 'owner') return [];
    const today = !loading && !loadError ? linkedWork(snapshot, { tenantId, userId, companyId: activeCompanyId }) : [];
    // Today is a bounded projection. A freshly saved task can be outside today's window.
    const tasks = new Map<string, TodayTask>();
    if (worldReady) {
      for (const task of world.tasks) {
        if (task.company_id !== activeCompanyId || task.source?.kind !== 'mail' ||
            (task.status !== 'backlog' && task.status !== 'in_progress')) continue;
        tasks.set(task.id, { id: task.id, company_id: activeCompanyId, assignee: task.assignee, title: task.title, status: task.status, source: task.source });
      }
    }
    for (const task of today) if (!tasks.has(task.id)) tasks.set(task.id, task);
    return [...tasks.values()];
  }, [live, rolePreview, loading, loadError, snapshot, tenantId, userId, activeCompanyId, worldReady, world.tasks]);
  const openRelatedTask = (task: TodayTask, mailId: string): boolean => {
    if (!live || navigationScope !== universeNavigationScope() || !relatedTasks.some(t => t.id === task.id && hasMail(t.source, mailId))) return false;
    const target = linkedTaskTarget(task, mailId, activeCompanyId, world, navigationScope);
    if (!target) return false;
    useUniverseFocus.getState().show(target);
    navigate('universe');
    return true;
  };
  const liveInbox = usePostInbox();
  const liveCalendar = usePostCalendar();
  const today = localISO(new Date());

  const snapshotMessages = useMemo<PostMessage[]>(() => {
    const items = snapshot?.mail?.items ?? [];
    return items.map((m) => ({
      id: m.id,
      subject: m.subject,
      from: m.from,
      from_addr: m.from_addr || m.from,
      date: m.received_at || m.date,
      read: m.read,
      snippet: m.snippet,
      body_text: (m as { body_text?: string }).body_text,
    }));
  }, [snapshot?.mail?.items]);

  const snapshotEvents = useMemo<PostEvent[]>(() => {
    const events = snapshot?.calendar?.events ?? [];
    return events.map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      time: e.time,
    }));
  }, [snapshot?.calendar?.events]);

  const useSnapshotInbox =
    snapshotMessages.length > 0 &&
    (demo || localFallback);
  const useSnapshotCalendar =
    snapshotEvents.length > 0 &&
    (demo || localFallback);

  const inbox = useSnapshotInbox
    ? { ...liveInbox, isLoading: false, isError: false, error: null, fetchStatus: 'idle', data: snapshotMessages }
    : liveInbox;
  const calendar = useSnapshotCalendar
    ? { ...liveCalendar, isLoading: false, isError: false, error: null, fetchStatus: 'idle', data: snapshotEvents }
    : liveCalendar;

  if (live && sessionCompany && navigationCompany && sessionCompany !== navigationCompany) {
    return <p role="status">Die Firma wird gewechselt …</p>;
  }
  if (windowed) return (
    <div data-testid="feature-post" className="os-post-grid" style={{gridTemplateColumns:'minmax(0,1fr)'}}>
      <Stack direction="row" gap={3} align="center">
        <Text variant="title" as="h2">Posteingang</Text>
        {!live && <SampleTag />}
        <Button size="sm" data-calendar-open="1" onClick={() => openLegacyApp('calendar')}>Kalender öffnen</Button>
        <Button size="sm" variant="ghost" onClick={() => openLegacyApp('mail')}>Im Postfach öffnen</Button>
      </Stack>
      <QueryBody allowEmpty q={inbox} subject="/v3/mail/messages" empty="Posteingang leer" render={(items) => <MailClient related={relatedTo} isRelated={isRelated} items={items} live={live} taskFolders={taskFolders} taskReady={!!taskFolders} relatedTasks={relatedTasks} onOpenRelatedTask={openRelatedTask} />} />
    </div>
  );

  return (
    <div className="flex flex-col gap-6" data-testid="feature-post">
      <header>
        <Stack direction="row" gap={3} align="center"><Text variant="eyebrow">Post</Text>{sample ? <SampleTag /> : null}</Stack>
        <Text variant="display" className="mt-2">Nachrichten und Termine.</Text>
        <Text className="mt-2 max-w-2xl">
          {sample || localFallback || demo ? 'Beispieldaten · Kein Versand' : 'MÔRA kann eine Antwort vorbereiten. Du entscheidest über den Versand.'}
        </Text>
      </header>
      <div className="os-post-grid">
        <Column icon={<Inbox size={16} />} title="Posteingang" action={<Button size="sm" variant="ghost" onClick={() => openLegacyApp('mail')}>Im Postfach öffnen</Button>}>
          <QueryBody allowEmpty q={inbox} subject="/v3/mail/messages" empty="Posteingang leer" render={(items) => <MailClient related={relatedTo} isRelated={isRelated} items={items} live={live} taskFolders={taskFolders} taskReady={!!taskFolders} relatedTasks={relatedTasks} onOpenRelatedTask={openRelatedTask} />} />
        </Column>
        <Column icon={<CalendarDays size={16} />} title="Termine" action={<Button size="sm" data-calendar-open="1" onClick={() => openLegacyApp('calendar')}>Kalender öffnen</Button>}>
          <QueryBody q={calendar} subject="/v3/calendar/events" empty="Keine anstehenden Termine im Kalender." render={(items) => (
            items.filter((e) => !e.date || String(e.date) >= today).length === 0 ? <Text variant="meta" className="os-post-empty">Keine anstehenden Termine im Kalender.</Text> : <div className="os-list">
              {items.filter((e) => !e.date || String(e.date) >= today).slice(0, 8).map((e) => (
                <div key={e.id} className="os-list-row"><Text tone="default" className="truncate">{e.title}</Text><Text variant="meta">{postDate(String(e.date || ''), today)}{e.time ? ` · ${e.time} Uhr` : ''}</Text></div>
              ))}
            </div>
          )} />
        </Column>
      </div>
      {/* V1.5: Kalender-Fäden aus dem Legacy-Home (CalendarContinuity, /v3/continuity) – vorbereitende Aufgaben zu Terminen, nur mit deiner Freigabe. */}
      {sample || demo || localFallback ? (
        <Surface padding={5} data-testid="post-continuity">
          <Text variant="eyebrow">Kalender-Fäden</Text>
          <Text className="mt-2">Vorbereitungs-Einträge zu kommenden Terminen erscheinen hier, sobald ein Kalender verbunden ist. MÔRA schlägt vor, du bestätigst.</Text>
        </Surface>
      ) : <Surface padding={5} className="os-continuity" data-testid="post-continuity"><CalendarContinuity /></Surface>}
    </div>
  );
}

function postDate(iso: string, today: string): string {
  if (!iso) return '';
  if (iso.slice(0, 10) === today) return 'Heute';
  const t = new Date(`${today}T12:00:00`); t.setDate(t.getDate() + 1);
  if (iso.slice(0, 10) === localISO(t)) return 'Morgen';
  return shortDate(iso.slice(0, 10));
}

'use client';
import { LabReview } from './LabReview';
import { ReplyComposer } from './ReplyComposer';
import { MailLinkedTask, type mailTaskFolders } from './MailLinkedTask';
import { mailSurfaceKey } from './mailSurfaceKey';
import { hasMail } from '@/lib/links/mailSource';
import { useSessionStore } from '@/lib/store/sessionStore';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Inbox, Plug, RotateCw, Sparkles } from 'lucide-react';
import { Button, Text } from '@/components/os-kit';
import { forMail } from '@/lib/universe/caseSamples';
import { useJournal } from '@/lib/os/JournalPreview';
import type { TodayTask } from '@/lib/api/todayClient';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { openMoraWorkspace } from '@/lib/os/openMoraWorkspace';
import { currentMailDraftScope, mailDraftQuestion, replyTarget } from '@/lib/mail/mailDraft';
import { capturePersonalSourceScope, usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { useNavStore } from '@/lib/store/navStore';
import { useOriginalMail, type PostMessage } from './data/usePost';
import { ORIGINAL_PROBLEM_TEXT, originalProblem, reconnectMailbox, returnFromOriginalMail } from './originalMail';
import type { PostReturn } from '@/lib/os-prototype/shellStore';
import { mailTime, senderAddress, senderName, unreadCount, visibleMail, type MailFilter, plainText } from './mailView';

function askMora(m: PostMessage, companyId: string | null) {
  // Reuse the native mail draft handoff: the initial question takes the
  // read-only chat path, never the agentic action path or a mail send.
  const mail = { ...m, from_addr: senderAddress(m), subject: m.subject || '', snippet: m.snippet || '' };
  openMoraWorkspace({
    source: 'mail',
    sourcePaneId: 'os-post',
    companyId,
    label: `Antwort auf ${mail.subject}`,
    references: [{ type: 'mail', id: m.id, scope: 'user' }],
    draftQuestion: mailDraftQuestion(mail),
    submitQuestion: true,
    mailReply: replyTarget(mail),
  });
}

/** Inbox list + reading pane. Only fields CORE delivers (/v3/mail/messages); nothing invented. */
export function MailClient(props: Parameters<typeof Reader>[0]) {
  const scope = JSON.stringify([usePersonalSourceKey(), useScopeCompanyId(), props.live]);
  const sessionCompany = useSessionStore(s => s.user?.active_company_id);
  const navigationCompany = useNavStore(s => s.activeCompanyId);
  if (props.live && sessionCompany && navigationCompany && sessionCompany !== navigationCompany) {
    return <p role="status">Die Firma wird gewechselt …</p>;
  }
  return <Reader key={scope} {...props} />;
}

function Reader({ items, live, relatedTasks = [], taskFolders, taskReady = true, onOpenRelatedTask, related, isRelated }: { related?: (mailId: string) => React.ReactNode; /** Steht die Aufgabe schon unter „Gehört dazu“? */ isRelated?: (mailId: string, taskId: string) => boolean; items: PostMessage[]; live: boolean; taskReady?: boolean; taskFolders?: ReturnType<typeof mailTaskFolders>; relatedTasks?: TodayTask[]; onOpenRelatedTask?: (task: TodayTask, mailId: string) => boolean }) {
  const [filter, setFilter] = useState<MailFilter>('all');
  const [navigationIssue, setNavigationIssue] = useState<{ mailId: string; taskId: string } | null>(null);
  const requestedId = useOsShellStore(s => s.postOpenId);
  const requestedBack = useOsShellStore(s => s.postReturn);
  const companyId = useScopeCompanyId();
  const navCompanyId = useNavStore(s => s.activeCompanyId);
  const sourceKey = usePersonalSourceKey();
  const sourceCurrent = capturePersonalSourceScope(sourceKey);
  const draftScope = currentMailDraftScope();
  const user = useSessionStore(s => s.user);
  const scope = live && user?.tenant_id && user.id && companyId && companyId === navCompanyId
    ? JSON.stringify([user.tenant_id, user.id, companyId]) : null;
  const bookmark = 'os.post.selection';
  const [initial] = useState(() => {
    if (requestedId || !scope) return requestedId;
    try {
      const saved = JSON.parse(sessionStorage.getItem(bookmark) || 'null');
      if (saved?.scope === scope && typeof saved.id === 'string') return saved.id;
    } catch { /* Storage is optional. */ }
    return null;
  });
  const [openId, setOpenId] = useState<string | null>(initial);
  const [originalId, setOriginalId] = useState<string | null>(initial);
  const [back, setBack] = useState<PostReturn | null>(requestedBack);
  useEffect(() => {
    if (!requestedId) return;
    setOpenId(requestedId);
    setOriginalId(requestedId);
    setFilter('all');
    useOsShellStore.getState().setPostOpenId(null);
  }, [requestedId]);
  useEffect(() => {
    if (!requestedBack) return;
    setBack(requestedBack);
    useOsShellStore.getState().setPostReturn(null);
  }, [requestedBack]);
  useEffect(() => {
    try {
      if (scope && openId) {
        sessionStorage.setItem(bookmark, JSON.stringify({ scope, id: openId }));
        const feature = useOsShellStore.getState().activeFeatureId;
        if (feature === 'post' || feature === 'universe') {
          window.history.replaceState(window.history.state, '', '#post');
        }
      }
      else sessionStorage.removeItem(bookmark);
    } catch { /* Storage is optional. */ }
  }, [scope, openId]);
  const list = useMemo(() => visibleMail(items, filter), [items, filter]);
  const unread = unreadCount(items);
  const summary = items.find(m => m.id === openId);
  const original = useOriginalMail(originalId === openId ? originalId : null, live);
  const open = (live && originalId === openId && original.data?.id === openId && original.data) || summary;
  // A list summary or a stale result for a different mail is not the original.
  const item = open && forMail(open.id);
  const trial = useJournal(item);
  const loadedMail = live && originalId === openId && original.data && original.data.id === openId
    && !original.isError && plainText(original.data.body_text)
    && companyId === navCompanyId && sourceCurrent() ? original.data : null;
  const replyMail = original.isFetching ? null : loadedMail;
  const labEnabled = replyMail?.lab_draft_authorized === true && !!companyId;
  const canReply = Boolean(loadedMail?.reply_to && companyId);
  const prepareReply = () => {
    if (!replyMail || !sourceCurrent() || draftScope !== currentMailDraftScope()) return;
    askMora(replyMail, companyId);
  };
  const problem = live && originalId === openId && original.isError ? originalProblem(original.error) : null;
  const linked = live && open && !problem ? relatedTasks.filter(t => t.source?.kind === 'mail' && hasMail(t.source, open.id) && (!t.company_id || !companyId || t.company_id === companyId)) : [];
  const fromDesktop = !back?.focus && (back?.featureId === 'universe' || back?.featureId === 'home');
  const rest = linked.filter((t) => !open || !isRelated?.(open.id, t.id));
  const backToEntry = back ? (
    <button type="button" className="os-mail__back os-mail__back--entry" onClick={() => returnFromOriginalMail(back)} aria-label={fromDesktop ? 'Zurück zur Brücke' : 'Zurück zum Eintrag'} data-testid="post-back-entry"><ArrowLeft size={14} aria-hidden /> {fromDesktop ? 'Zur Brücke' : 'Eintrag'}</button>
  ) : null;
  const problemNote = problem ? (
    <div className="os-mail__problem" role="status" data-testid="post-original-problem" data-problem={problem}>
      <Text variant={open ? 'meta' : undefined}>{ORIGINAL_PROBLEM_TEXT[problem]}</Text>
      {problem === 'reauth' ? <Button size="sm" variant="ghost" onClick={reconnectMailbox}><Plug size={14} aria-hidden /> Neu verbinden</Button> : null}
      {problem === 'failed' ? <Button size="sm" variant="ghost" onClick={() => void original.refetch()} disabled={original.isFetching}><RotateCw size={14} aria-hidden /> Erneut versuchen</Button> : null}
    </div>
  ) : null;
  const select = (id: string | null) => { setOpenId(id); setOriginalId(id); };
  // Desktop: die erste ungelesene (sonst neueste) Mail gleich lesen statt leerer Fläche. Phone bleibt bei der Liste.
  useEffect(() => {
    if (openId || !list.length || typeof window === 'undefined' || !window.matchMedia?.('(min-width: 900px)').matches) return;
    const firstId = (list.find((m) => !m.read) ?? list[0]).id;
    setOpenId(firstId);
    setOriginalId(firstId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  return (
    <div className={`os-mail${openId ? ' os-mail--reading' : ''}`} data-testid="post-mail">
      <div className="os-mail__list">
        <div className="os-mail__filters" role="tablist" aria-label="Filter">
          <button type="button" role="tab" aria-selected={filter === 'all'} onClick={() => setFilter('all')}>Alle <span>{items.length}</span></button>
          <button type="button" role="tab" aria-selected={filter === 'unread'} onClick={() => setFilter('unread')}>Ungelesen <span>{unread}</span></button>
        </div>
        {list.length === 0 ? <Text variant="meta" className="p-3">{filter === 'unread' ? 'Keine ungelesenen Nachrichten.' : 'Posteingang leer.'}</Text> : null}
        <ul className="os-mail__rows">
          {list.slice(0, 30).map((m) => {
            const isUnread = m.read === false;
            return (
              <li key={m.id}>
                <button type="button" data-drop-mail={m.id} className={`os-mail__row${isUnread ? ' is-unread' : ''}${m.id === openId ? ' is-open' : ''}`} onClick={() => select(m.id)} data-testid="post-mail-row" aria-label={`${isUnread ? 'Ungelesen: ' : ''}${m.subject || '(ohne Betreff)'} von ${senderName(m)}`}>
                  <span className="os-mail__dot" aria-hidden />
                  <span className="os-mail__avatar" aria-hidden>{senderName(m).charAt(0).toUpperCase()}</span>
                  <span className="os-mail__main">
                    <span className="os-mail__top"><b className="os-mail__from">{senderName(m)}</b><time>{mailTime(m.date)}</time></span>
                    <span className="os-mail__subject">{plainText(m.subject) || '(ohne Betreff)'}</span>
                    {m.snippet ? <span className="os-mail__snippet">{plainText(m.snippet)}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <article className="os-mail__pane" aria-live="polite" data-testid="post-mail-pane">
        {open ? (
          <>
            {backToEntry ?? <button type="button" className="os-mail__back" onClick={() => select(null)}><ArrowLeft size={14} aria-hidden /> Posteingang</button>}
            <h3 className="os-mail__pane-subject">{plainText(open.subject) || '(ohne Betreff)'}</h3>
            <div className="os-mail__pane-meta">
              <span className="os-mail__avatar" aria-hidden>{senderName(open).charAt(0).toUpperCase()}</span>
              <span><b>{senderName(open)}</b><br /><small>{senderAddress(open) !== senderName(open) ? senderAddress(open) : ''}{open.date ? `${senderAddress(open) !== senderName(open) ? ' · ' : ''}${new Date(open.date).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</small></span>
            </div>
            {!open.body_text && open.snippet ? <Text variant="meta">Vorschau</Text> : null}
            <p className="os-mail__pane-body">{plainText(open.body_text) || plainText(open.snippet) || 'Kein Nachrichtentext verfügbar.'}</p>
            {problemNote}
            {canReply && loadedMail?.reply_to && companyId ? (
              <ReplyComposer key={mailSurfaceKey('reply', companyId, loadedMail.id)} mail={{ ...loadedMail, reply_to: loadedMail.reply_to }} company={companyId} identity={sourceKey} onOpenMail={select} />
            ) : null}
            {rest.length > 0 ? (
              <section className="mt-3 mb-3" aria-label="Verknüpfte offene Arbeit" data-testid="post-linked-work">
                <Text variant="meta">Verknüpfte offene Arbeit · aktueller Überblick</Text>
                <ul className="mt-2 space-y-1">
                  {rest.slice(0, 3).map(task => <li key={task.id} className="flex flex-wrap items-baseline gap-x-2">
                    {onOpenRelatedTask ? <button type="button" className="text-left underline underline-offset-2" onClick={() => { const opened = onOpenRelatedTask(task, open.id); setNavigationIssue(opened ? null : { mailId: open.id, taskId: task.id }); }}>{task.title}</button> : <Text tone="default">{task.title}</Text>}
                    <Text variant="meta">{task.status === 'in_progress' ? 'In Arbeit' : 'Offen'}</Text>
                  </li>)}
                </ul>
                {navigationIssue?.mailId === open.id && rest.some(t => t.id === navigationIssue.taskId) ? <p role="status" className="mt-2 text-sm">Der Arbeitsort ist derzeit nicht eindeutig verfügbar. Die Nachricht bleibt geöffnet.</p> : null}
                {rest.length > 3 ? <Text variant="meta">Weitere {rest.length - 3} im aktuellen Überblick.</Text> : null}
              </section>
            ) : null}
            {related?.(open.id)}
            {live && taskReady && loadedMail && companyId && (
              <MailLinkedTask folders={taskFolders} refreshing={original.isFetching}
                key={mailSurfaceKey('task', companyId, loadedMail.id)}
                mailId={loadedMail.id}
                company={companyId}
                identity={sourceKey}
                subject={plainText(loadedMail.subject) || ''}
                linked={linked.find(t => hasMail(t.source, loadedMail.id)) ?? null}
              />
            )}
            {labEnabled && replyMail && companyId && (
              <LabReview key={mailSurfaceKey('lab', companyId, replyMail.id)} mailId={replyMail.id} company={companyId} identity={sourceKey} />
            )}
            <div className="os-mail__actions">
              {!live && trial && item && <Button size="sm" onClick={trial.open}>{item.paper ? item.paper+' und Aufgabe öffnen' : 'Aufgabe öffnen'}</Button>}
              {!labEnabled && !canReply && <Button size="sm" disabled={!replyMail} onClick={prepareReply}><Sparkles size={14} aria-hidden /> Antwort mit MÔRA</Button>}
              <Button size="sm" variant="ghost" onClick={() => openLegacyApp('mail')}><ExternalLink size={14} aria-hidden /> Zum Postfach</Button>
            </div>
            {!labEnabled && !canReply && <Text variant="meta" className="mt-3">MÔRA entwirft, gesendet wird nur von dir.</Text>}
          </>
        ) : openId ? (
          <div className="os-mail__pane-empty">
            {backToEntry}
            {live && original.isFetching ? <Text>Original wird geladen …</Text> : problemNote ?? <Text>{ORIGINAL_PROBLEM_TEXT.unavailable}</Text>}
            <Button size="sm" variant="ghost" onClick={() => select(null)}>Zum Posteingang</Button>
          </div>
        ) : (
          <div className="os-mail__pane-empty"><Inbox size={22} aria-hidden className="os-mail__pane-empty-icon" /><Text tone="default">{list.length ? 'Nichts geöffnet.' : 'Hier ist gerade nichts.'}</Text><Text variant="meta">{unread ? `${unread} ungelesen` : 'Alles gelesen.'}</Text></div>
        )}
      </article>
    </div>
  );
}

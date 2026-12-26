'use client';
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Check, Plug, Reply, Send, Sparkles } from 'lucide-react';
import { corePost } from '@/lib/api/http';
import { Button, Text } from '@/components/os-kit';
import { capturePersonalSourceScope } from '@/lib/demo/demoSourceGuard';
import { invalidateToday } from '@/lib/os/useScopedToday';
import { useNavStore } from '@/lib/store/navStore';
import { mora } from '@/lib/mora/core';
import { mailDraftQuestion } from '@/lib/mail/mailDraft';
import { EMPTY_REPLY, openPlaceholders, replyProblem, useReplyDrafts, type ReplyDraft } from '@/lib/mail/replyDraft';
import { reconnectMailbox } from './originalMail';
import type { PostMessage } from './data/usePost';
import { mailSurfaceKey } from './mailSurfaceKey';
import { plainText, senderAddress, senderName } from './mailView';

/**
 * Antwort im selben Gespräch. MÔRA schreibt höchstens einen Vorschlag ins Feld; raus geht nur,
 * was hier steht, an die Adresse, die hier steht, und erst auf den Klick des Inhabers.
 */
export function ReplyComposer({ mail, company, identity, onOpenMail }: { mail: PostMessage & { reply_to: string }; company: string; identity: string; onOpenMail?: (id: string) => void }) {
  const key = mailSurfaceKey('reply', company, mail.id);
  const draft = useReplyDrafts((s) => s.drafts[key] ?? EMPTY_REPLY);
  const patch = (change: Partial<ReplyDraft>) => useReplyDrafts.getState().patch(key, change);
  const [asked, setAsked] = useState<string[]>([]);
  const field = useRef<HTMLTextAreaElement>(null), id = useId();
  const queryClient = useContext(QueryClientContext);
  const current = () => capturePersonalSourceScope(identity)() && useNavStore.getState().activeCompanyId === company;
  const name = senderName(mail), elsewhere = !senderAddress(mail).toLowerCase().includes(mail.reply_to.toLowerCase());
  const { body, busy, problem } = draft, missing = openPlaceholders(body);
  const confirm = Boolean(problem?.lastId);

  useEffect(() => { if (draft.open) field.current?.focus({ preventScroll: true }); }, [draft.open]);

  const suggest = async () => {
    if (busy || !current()) return;
    const before = body;
    patch({ busy: 'drafting', problem: undefined });
    try {
      const { reply } = await mora.ask(mailDraftQuestion({ from_addr: senderAddress(mail), subject: mail.subject ?? '', body_text: plainText(mail.body_text), snippet: mail.snippet ?? '' }), { surface: 'post' });
      // Mehr als einen Vorschlag darf MÔRA hier nicht: Aktionen aus der Antwort bleiben liegen.
      if (useReplyDrafts.getState().drafts[key]?.body === before) patch({ body: reply.trim() });
    } catch {
      patch({ problem: { code: 'no_draft', text: 'MÔRA konnte gerade keinen Entwurf schreiben. Du kannst selbst schreiben.' } });
    } finally { patch({ busy: null }); }
  };

  const send = async () => {
    const text = body.trim();
    if (!text || busy || !current()) return;
    if (missing.some((m) => !asked.includes(m))) { setAsked(missing); return; }
    patch({ busy: 'sending', problem: undefined });
    const lastId = problem?.lastId ?? draft.lastId;
    try {
      const sent = await corePost(`/v3/mail/messages/${encodeURIComponent(mail.id)}/reply`, { company_id: company, to: mail.reply_to, body: text, ...(lastId ? { last_id: lastId } : {}) }, { throwAuthErrors: true });
      if (sent?.mail_id !== mail.id || typeof sent.sent_at !== 'string') throw new Error('unconfirmed');
      patch({ ...EMPTY_REPLY, sentAt: sent.sent_at, lastId: typeof sent.sent_id === 'string' ? sent.sent_id : undefined });
      void queryClient?.invalidateQueries({ queryKey: ['lea-world'] });
      invalidateToday();
    } catch (error) {
      patch({ busy: null, problem: replyProblem(error) });
    }
  };

  if (!draft.open) return (
    <div className="os-mail__reply" data-testid="post-reply">
      {draft.sentAt ? <p className="os-mail__sent" role="status" data-testid="post-reply-sent"><Check size={15} aria-hidden /> Gesendet an {mail.reply_to}.</p> : null}
      <Button size="sm" variant={draft.sentAt ? 'ghost' : 'primary'} onClick={() => patch({ open: true })} data-testid="post-reply-open"><Reply size={14} aria-hidden /> {body ? 'Entwurf weiterschreiben' : draft.sentAt ? 'Noch etwas schreiben' : 'Antworten'}</Button>
    </div>
  );

  return (
    <form className="os-mail__reply" aria-label={`Antwort an ${name}`} data-testid="post-reply" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <p className="os-mail__reply-to">An <b>{name}</b> <span data-testid="post-reply-to">{mail.reply_to}</span></p>
      {elsewhere ? <Text variant="meta">Der Absender möchte Antworten an diese Adresse, nicht an {senderAddress(mail)}.</Text> : null}
      <label className="sr-only" htmlFor={id}>Deine Antwort</label>
      <textarea id={id} ref={field} rows={8} maxLength={50000} value={body} disabled={Boolean(busy)} placeholder={busy === 'drafting' ? 'MÔRA schreibt einen Vorschlag …' : 'Deine Antwort'}
        onChange={(e) => { setAsked([]); patch({ body: e.target.value, ...(problem?.lastId ? {} : { problem: undefined }) }); }} />
      {problem ? <div className="os-mail__problem" role="alert" data-testid="post-reply-problem" data-code={problem.code}>
        <span>{problem.text}</span>
        {problem.code === 'newer_mail' && problem.lastId && onOpenMail ? <Button size="sm" variant="ghost" onClick={() => onOpenMail(problem.lastId!)}>Neuere Mail lesen</Button> : null}
        {problem.code === 'mail_reauth_required' ? <Button size="sm" variant="ghost" onClick={reconnectMailbox}><Plug size={14} aria-hidden /> Neu verbinden</Button> : null}
      </div> : asked.length && missing.length ? <p role="alert" data-testid="post-reply-missing">Hier fehlt noch etwas: {missing.join(', ')}</p> : null}
      <div className="os-mail__actions">
        <Button size="sm" variant="primary" type="submit" disabled={Boolean(busy) || !body.trim()} data-testid="post-reply-send"><Send size={14} aria-hidden /> {busy === 'sending' ? 'Wird gesendet …' : confirm || asked.length ? 'Trotzdem senden' : 'Freigeben und senden'}</Button>
        {/* Eigener Text wird nie ersetzt: Den Vorschlag gibt es nur für ein leeres Feld. */}
        {body.trim() ? null : <Button size="sm" disabled={Boolean(busy)} onClick={() => void suggest()} data-testid="post-reply-suggest"><Sparkles size={14} aria-hidden /> {busy === 'drafting' ? 'MÔRA schreibt …' : 'Vorschlag von MÔRA'}</Button>}
        <Button size="sm" variant="ghost" disabled={busy === 'sending'} onClick={() => patch({ open: false })}>Schließen</Button>
      </div>
      <Text variant="meta">Geht erst raus, wenn du freigibst, und genau so, wie es hier steht.</Text>
    </form>
  );
}

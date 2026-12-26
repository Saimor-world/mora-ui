'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Check, FileText, Mail, MessageCircle, RotateCcw, Siren, SquareCheck, X } from 'lucide-react';
import { fetchNodeDetails } from '@/lib/api/orgClient';
import { readable } from '@/lib/demo/readable';
import { openOriginalMail } from '@/features/post/originalMail';
import { isoDay } from '@/lib/mora/localMind';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useDayStore, type EventPhase } from '@/lib/lea/dayStore';
import type { Links, Thing, ThingKind } from '@/lib/links/links';
import type { WorldTask } from '@/lib/lea/world';
import { Decision } from './Decision';
import { ReopenedByMail, TaskHistory } from './TaskHistory';
import { repliedLine } from '@/lib/links/mailSource';
import { eventTime } from '@/lib/links/taskHistory';
import { freshText, type News } from './groups';
import './board.css';

export const KIND: Record<ThingKind, { label: string; icon: typeof Mail }> = {
  task: { label: 'Aufgabe', icon: SquareCheck }, mail: { label: 'Post', icon: Mail }, event: { label: 'Termin', icon: CalendarDays },
  doc: { label: 'Dokument', icon: FileText }, incident: { label: 'Meldung', icon: Siren },
};
export const whenOf = (t: Thing): string => {
  if (!t.date) return '';
  const now = new Date(), near = (n: number) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)), [, m, d] = t.date.split('-').map(Number);
  const day = t.date === near(0) ? 'heute' : t.date === near(1) ? 'morgen' : t.date === near(-1) ? 'gestern' : `${d}.${m}.`;
  return [day, t.time ? `${t.time} Uhr` : ''].filter(Boolean).join(', ');
};
export function KindIcon({ kind, size = 16 }: { kind: ThingKind; size?: number }) { const I = KIND[kind].icon; return <I size={size} strokeWidth={1.7} aria-hidden />; }

/** Wer schon Aufgaben hat, wird beim Zuweisen vorgeschlagen; jeder andere Name geht auch. */
export function People({ tasks }: { tasks: WorldTask[] }) {
  const names = [...new Set(tasks.map((x) => x.assignee?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'de'));
  return <datalist id="board-people">{names.map((n) => <option key={n} value={n} />)}</datalist>;
}

/** Eine Sache ganz: was sie ist, was man tun kann und was nachweislich dazugehört. */
export function ThingDetail({ thingKey, news, links, tasks, companyId, onSelect, onOpenPlace, navigate, onDoc, onClose, onBack }: {
  thingKey: string; /** Neue Mail im Gespräch dieser Aufgabe. */ news?: News; links: Links; tasks: WorldTask[]; companyId: string | null; onSelect: (key: string) => void;
  onOpenPlace: (id: string) => void; navigate: (id: string) => void; onDoc?: (folder: string, id: string) => void; onClose?: () => void; onBack?: () => void;
}) {
  const t = links.get(thingKey), related = links.related(thingKey);
  const { setDone, update } = useDayActions(companyId);
  const phases = useDayStore((s) => s.phases), phaseBusy = useDayStore((s) => s.pending);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [draft, setDraft] = useState<{ title: string; due: string; who: string } | null>(null);
  const head = useRef<HTMLHeadingElement>(null), shownKey = useRef(thingKey);
  useEffect(() => { setNote(''); setDraft(null); if (shownKey.current !== thingKey) { shownKey.current = thingKey; head.current?.closest('.board__detail, .thing-sheet')?.scrollTo?.({ top: 0 }); } }, [thingKey]);
  const doc = useQuery({ queryKey: ['work-node', universeNavigationScope(), t?.kind === 'doc' ? t.id : null], queryFn: () => fetchNodeDetails(t!.id), enabled: t?.kind === 'doc', staleTime: 30_000, retry: false });
  if (!t) return <p className="board__calm">Diese Sache ist nicht mehr da.</p>;

  const raw = (doc.data as { content?: unknown } | undefined)?.content;
  const text = t.kind === 'doc' ? (doc.isLoading ? 'Wird geladen …' : (typeof raw === 'string' && readable(raw)) || 'Keine Textvorschau.') : t.body ?? '';
  const task = t.kind === 'task' ? tasks.find((x) => x.id === t.id) : undefined;
  const place = t.places[0] ?? null;
  const version = task ? [task.title, task.status, task.due_date, task.assignee, task.folder_id, task.decision?.at, t.repliedAt, t.mailIds?.length].join('|') : '';
  const toggle = async () => {
    if (!task || busy) return;
    setBusy(true); const ok = await setDone(task, !t.done); setBusy(false);
    setNote(ok ? '' : 'Konnte nicht gespeichert werden. Bitte noch einmal.');
  };
  const phase = phases[t.id] ?? 'geplant';
  const move = async (to: EventPhase) => { const r = await useDayStore.getState().setPhase(t.id, to); setNote(r.saved ? '' : r.conflict ? 'Schon auf einem anderen Gerät geändert.' : 'Konnte nicht gespeichert werden. Bitte noch einmal.'); };
  const openDoc = () => {
    if (onDoc && t.folder) return onDoc(t.folder, t.id);
    if (!place) return;
    useUniverseFocus.getState().show({ planetId: place, moonId: t.folder, docId: t.id, from: 'today', scopeKey: universeNavigationScope() }); navigate('universe');
  };
  const due = task?.due_date?.slice(0, 10) ?? '', who = task?.assignee ?? '';
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); if (!task || !draft || busy || !draft.title.trim()) return;
    // Nur schicken, was sich geändert hat: Uhrzeit und Herkunft der Aufgabe bleiben unberührt.
    const change = { ...(draft.title.trim() !== t.title ? { title: draft.title.trim() } : {}), ...(draft.due && draft.due !== due ? { due_date: draft.due } : {}), ...(draft.who.trim() !== who ? { assignee: draft.who.trim() } : {}) };
    if (!Object.keys(change).length) return setDraft(null);
    setBusy(true); const ok = await update(task, change); setBusy(false);
    setNote(ok ? '' : 'Nicht gespeichert. Deine Änderung steht noch hier.'); if (ok) setDraft(null);
  };
  const ask = () => {
    const st = useOsShellStore.getState();
    st.setMoraDraft(`${KIND[t.kind].label} „${t.title}“${related.length ? `, dazu gehören: ${related.slice(0, 4).map((r) => r.thing.title).join('; ')}` : ''}. Was ist hier der nächste Schritt?`); st.setMoraOpen(true);
  };
  return (
    <article className="thing" data-kind={t.kind} data-testid="thing-detail" aria-label={`${KIND[t.kind].label}: ${t.title}`}>
      <header>
        {onBack ? <button type="button" className="board__icon" onClick={onBack} aria-label="Zurück"><ArrowLeft size={17} aria-hidden /></button> : null}
        <span className="thing__kind"><KindIcon kind={t.kind} />{KIND[t.kind].label}</span>
        {onClose ? <button type="button" className="board__icon" onClick={onClose} aria-label="Schließen"><X size={17} aria-hidden /></button> : null}
      </header>
      {task && draft ? <form className="thing__edit" onSubmit={(e) => void save(e)} aria-label="Aufgabe bearbeiten">
        <label>Aufgabe<input autoFocus required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        <label>Fällig<input type="date" required={Boolean(due)} value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} /></label>
        <label>Zuständig<input list="board-people" value={draft.who} placeholder="Niemand" onChange={(e) => setDraft({ ...draft, who: e.target.value })} /></label>
        <People tasks={tasks} />
        <div><button className="board__go" disabled={busy || !draft.title.trim()}>{busy ? 'Speichert …' : 'Speichern'}</button><button type="button" onClick={() => { setDraft(null); setNote(''); }}>Abbrechen</button></div>
      </form> : <h3 ref={head}>{t.title}</h3>}
      {news && !draft ? <section className="thing__news" aria-label="Neu dazu" data-testid="thing-news">
        <h4>{news.person ? `Neu von ${news.person}` : 'Neue Mail'}{news.at && eventTime(news.at) ? <time>{eventTime(news.at)}</time> : null}</h4>
        <p>{freshText(news.body) || news.title}</p>
        {task ? <ReopenedByMail task={task} companyId={companyId} version={version} /> : null}
        {t.date && (t.mailIds?.length ?? 0) > 1 ? <small>Die Frist bleibt {whenOf(t)}, bis du sie änderst.</small> : null}
        <button type="button" className="board__go" onClick={() => openOriginalMail(news.id, place ? { planetId: place, scopeKey: universeNavigationScope() } : null)}><Mail size={15} aria-hidden /> {news.asks ? 'Öffnen und antworten' : 'Mail öffnen'}</button>
      </section> : null}
      {draft ? null : <dl>
        {t.places.length ? <div><dt>Abteilung</dt><dd>{t.places.map((p) => <button key={p} type="button" className="thing__place" onClick={() => onOpenPlace(p)}>{links.placeName(p)}</button>)}</dd></div> : null}
        {t.person ? <div><dt>{t.kind === 'mail' ? 'Von' : 'Zuständig'}</dt><dd>{t.person}</dd></div> : null}
        {t.date ? <div><dt>{t.kind === 'task' ? 'Fällig' : 'Wann'}</dt><dd data-late={t.kind === 'task' && !t.done && t.date < isoDay(new Date()) ? 'true' : undefined}>{whenOf(t)}{t.duration ? `, ${t.duration} Min.` : ''}</dd></div> : null}
        {t.folder ? <div><dt>Ordner</dt><dd>{links.folderName(t.folder)}</dd></div> : null}
      </dl>}
      {t.repliedAt && !draft ? <p className="thing__replied" data-testid="thing-replied"><Check size={15} aria-hidden /> {repliedLine(t.repliedAt)}</p> : null}
      {task && !draft && task.decision !== undefined ? <Decision key={`beschluss-${task.id}`} task={task} companyId={companyId} /> : null}
      {text ? <p className="thing__text">{text}</p> : null}
      {draft ? null : <div className="thing__acts">
        {task ? <button type="button" className={news ? undefined : 'board__go'} disabled={busy} onClick={() => void toggle()}>{t.done ? <><RotateCcw size={15} aria-hidden /> Wieder öffnen</> : <><Check size={15} aria-hidden /> Erledigt</>}</button> : null}
        {task ? <button type="button" onClick={() => setDraft({ title: task.title, due, who })}>Bearbeiten</button> : null}
        {t.kind === 'mail' ? <button type="button" className="board__go" onClick={() => openOriginalMail(t.id, place ? { planetId: place, scopeKey: universeNavigationScope() } : null)}><Mail size={15} aria-hidden /> {t.repliedAt ? 'Öffnen' : 'Öffnen und antworten'}</button> : null}
        {t.kind === 'doc' && t.folder ? <button type="button" className="board__go" onClick={openDoc}><FileText size={15} aria-hidden /> Öffnen</button> : null}
        {t.kind === 'event' && t.date === isoDay(new Date()) ? phase === 'erledigt'
          ? <button type="button" disabled={Boolean(phaseBusy[t.id])} onClick={() => void move('geplant')}>Wieder öffnen</button>
          : <button type="button" className="board__go" disabled={Boolean(phaseBusy[t.id])} onClick={() => void move(phase === 'laeuft' ? 'erledigt' : 'laeuft')}>{phase === 'laeuft' ? 'Termin abschließen' : 'Termin beginnt'}</button> : null}
        {t.kind === 'incident' ? <button type="button" className="board__go" onClick={() => navigate('labs')}>Ansehen</button> : null}
        <button type="button" onClick={ask}><MessageCircle size={15} aria-hidden /> MÔRA fragen</button>
      </div>}
      {note ? <p role="alert" className="thing__note">{note}</p> : null}
      <section aria-label="Gehört dazu" data-testid="thing-related">
        <h4>Gehört dazu{related.length ? <small>{related.length}</small> : null}</h4>
        {related.length ? <ul>{related.slice(0, 12).map(({ thing: r, reason }) => (
          <li key={r.key}><button type="button" onClick={() => onSelect(r.key)} data-kind={r.kind} data-done={r.done ? 'true' : undefined}>
            <KindIcon kind={r.kind} /><span><b>{r.title}</b><small>{reason}{r.places[0] && r.places[0] !== place ? ` · ${links.placeName(r.places[0])}` : ''}</small></span><time>{r.done ? 'erledigt' : whenOf(r)}</time>
          </button></li>))}</ul> : <p>In den Daten ist nichts anderes damit verknüpft.</p>}
      </section>
      {task ? <TaskHistory key={task.id} task={task} companyId={companyId} folderName={links.folderName} version={version} /> : null}
    </article>
  );
}

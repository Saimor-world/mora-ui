'use client';
import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, Plus, Search } from 'lucide-react';
import { byUrgency, toWorkTask } from '@/lib/universe/deptWork';
import { localISO, type WorldTask } from '@/lib/lea/world';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { useDayActions } from '@/lib/lea/useDayActions';
import { dueText } from '@/features/universe/ui/DueDate';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import './task-agenda.css';

const filters = ['Offen', 'Heute fällig', 'Überfällig', 'In Arbeit', 'Erledigt'] as const;
type Filter = typeof filters[number];
type Folder = { id: string; name: string };
type Return = { scope: string; filter: Filter; search: string; id: string; limit: number; title: string; due: string; folder: string; creating: boolean };
// Only held during the return trip. Never write search terms or drafts to browser storage.
let back: Return | null = null;

export function TaskAgenda({ tasks, folders, companyId, onOpen, date }: {
  tasks: WorldTask[]; folders: Folder[]; companyId: string; onOpen: (task: WorldTask) => void; date?: string;
}) {
  const scope = universeNavigationScope();
  const [origin] = useState(() => back?.scope === scope ? back : null);
  const [filter, setFilter] = useState<Filter>(origin?.filter ?? 'Offen');
  const [search, setSearch] = useState(origin?.search ?? '');
  const [limit, setLimit] = useState(origin?.limit ?? 12);
  const [creating, setCreating] = useState(origin?.creating ?? false);
  const [folder, setFolder] = useState(origin?.folder ?? '');
  const [title, setTitle] = useState(origin?.title ?? '');
  const [due, setDue] = useState(origin?.due ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const panel = useRef<HTMLElement>(null);
  const { addTask } = useDayActions(companyId);
  const day = date ?? localISO(new Date());
  const names = new Map(folders.map(f => [f.id, f.name]));
  const rows = tasks.map(t => toWorkTask(t, day)).sort(byUrgency);
  const sets = [rows.filter(t => !t.done), rows.filter(t => !t.done && t.dueToday), rows.filter(t => t.overdue),
    rows.filter(t => t.status === 'in_progress'), rows.filter(t => t.done)];
  const query = search.trim().toLocaleLowerCase('de');
  const result = sets[filters.indexOf(filter)].filter(t => !query ||
    [t.title, t.assignee, names.get(t.folderId ?? '')].some(v => v?.toLocaleLowerCase('de').includes(query)));
  useEffect(() => {
    back = null;
    if (!origin) return;
    const frame = requestAnimationFrame(() => {
      const row = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[data-agenda-id]') ?? []).find(el => el.dataset.agendaId === origin.id);
      (row ?? panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]'))?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [origin]);
  return <section ref={panel} className="task-agenda" aria-label="Aufgaben">
    <header>
      <h2>Aufgaben</h2>
      <button type="button" onClick={() => openLegacyApp('calendar')} data-agenda-calendar><CalendarDays size={18}/>Kalender</button>
      {folders.length > 0 && <button className="ta-primary" type="button" aria-expanded={creating} onClick={() => setCreating(!creating)}><Plus size={18}/>Neue Aufgabe</button>}
    </header>
    {creating && <form onSubmit={async e => {
      e.preventDefault();
      if (busy || !title.trim() || !names.has(folder)) return;
      setBusy(true);
      const ok = await addTask(title.trim(), folder, due || null);
      setBusy(false);
      if (!ok) { setError('Aufgabe nicht gespeichert. Dein Entwurf ist noch hier.'); return; }
      setTitle(''); setDue(''); setError(''); setCreating(false); setFilter('Offen'); setSearch(''); setLimit(12);
    }}>
      <input required disabled={busy} placeholder="Was ist zu tun?" value={title} aria-label="Neue Aufgabe" onChange={e => setTitle(e.target.value)}/>
      <select required disabled={busy} value={folder} aria-label="Zielordner" onChange={e => setFolder(e.target.value)}>
        <option value="">Ordner wählen</option>{folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <input aria-label="Fällig am" disabled={busy} type="date" value={due} onChange={e => setDue(e.target.value)}/>
      <button className="ta-primary" disabled={busy || !title.trim() || !names.has(folder)}>{busy ? 'Speichert …' : 'Anlegen'}</button>
      {error && <p role="alert">{error}</p>}
    </form>}
    <div className="ta-tools">
      {filters.map((name,i) => <button key={name} type="button" aria-pressed={name === filter}
        onClick={() => {setFilter(name); setLimit(12);}}>{name} <span>{sets[i].length}</span></button>)}
      <label><Search size={16}/><input aria-label="Aufgaben durchsuchen" type="search" placeholder="Aufgabe, Person, Ordner" value={search}
        onChange={e => {setSearch(e.target.value); setLimit(12);}}/></label>
    </div>
    <div className="ta-list">
      {result.slice(0,limit).map(t => <button key={t.id} type="button" data-agenda-id={t.id} onClick={() => {
        back = { scope, filter, search, limit, id: t.id, title, due, folder, creating };
        onOpen(t.raw);
      }}>
        <i data-status={t.status} aria-hidden />
        <span><b>{t.title}</b><small>{[names.get(t.folderId ?? ''), t.assignee].filter(Boolean).join(' · ')}</small></span>
        <span>{t.done ? 'Erledigt' : t.status === 'in_progress' ? 'In Arbeit' : 'Offen'}</span>
        <time data-late={t.overdue}>{t.due ? dueText(t.due,day) : 'Ohne Datum'}</time><ChevronRight size={17} />
      </button>)}
      {!result.length && <p role="status">{query ? 'Kein Treffer für diese Suche.' : 'Keine Aufgaben in dieser Auswahl.'}</p>}
      {result.length > limit && <button type="button" onClick={() => setLimit(limit + 12)}>Weitere Aufgaben</button>}
    </div>
  </section>;
}

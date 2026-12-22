'use client';
import React from 'react';
import { dayParts, isApproval, partOf, roomModeFor } from '@/lib/demo/roomMode';
import { isoDay } from '@/lib/mora/localMind';
import type { WorkTask } from '@/lib/universe/deptWork';
import type { TodayCalendarEvent, TodaySnapshot } from '@/lib/api/todayClient';
import './room-mode.css';

type Mail = NonNullable<TodaySnapshot['mail']>['items'][number];
/** Bestand gibt es in CORE noch nicht: feste Beispielwerte, auf der Fläche so beschriftet. */
const STOCK = [['Espresso', 32], ['Hafermilch', 44], ['Mehl', 78], ['Becher', 86]] as const;

/** Was diese Abteilung im Kern zeigt: Tageslauf, Gespräche, Vorräte oder Entscheidungen. */
export function RoomModePanel({ title, tasks, events, mails, calendarKnown, mailKnown, onTask, onMail, onAsk }: {
  title: string; tasks: WorkTask[]; events: TodayCalendarEvent[]; mails: Mail[]; calendarKnown: boolean; mailKnown: boolean;
  onTask: (id: string, el: Element) => void; onMail: (id: string) => void; onAsk: (text: string) => void;
}) {
  const mode = roomModeFor(title);
  const now = new Date();
  if (mode === 'tagesfluss') {
    const current = partOf(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    return (
      <section className="rmode" data-mode={mode} data-testid="room-mode" aria-label="Tageslauf">
        <ol className="rmode__day">
          {dayParts(events, isoDay(now)).map((p, i) => (
            <li key={p.id} data-now={i === current ? 'true' : undefined}>
              <b>{p.label}</b>
              <span title={p.items.map((e) => e.title).join(', ') || undefined}>{!calendarKnown ? 'nicht lesbar' : p.items.length ? `${p.items[0].time ? `${p.items[0].time} ` : ''}${p.items[0].title}` : 'ruhig'}</span>
              {p.items.length > 1 ? <small>+{p.items.length - 1}</small> : null}
            </li>
          ))}
        </ol>
      </section>
    );
  }
  if (mode === 'resonanz') {
    const mail = mails.find((m) => !m.read) ?? mails[0];
    return (
      <section className="rmode" data-mode={mode} data-testid="room-mode" aria-label="Gespräche">
        {mail ? <>
          <button type="button" className="rmode__talk" onClick={() => mail.id && onMail(mail.id)}><b>{mail.from || mail.from_addr || 'Nachricht'}</b><span>{mail.subject || 'Ohne Betreff'}</span></button>
          <button type="button" className="rmode__act" onClick={() => onAsk(`Schreib mir einen kurzen, freundlichen Antwortentwurf auf „${mail.subject || 'die letzte Nachricht'}“.`)}>Entwurf</button>
        </> : <p>{mailKnown ? 'Gerade wartet kein Gespräch.' : 'Post gerade nicht lesbar.'}</p>}
      </section>
    );
  }
  if (mode === 'versorgung') return (
    <section className="rmode" data-mode={mode} data-testid="room-mode" aria-label="Vorräte, Beispielwerte">
      <ul className="rmode__stock">
        {STOCK.map(([name, level]) => <li key={name} data-low={level < 50 ? 'true' : undefined}><i aria-hidden style={{ ['--level' as string]: `${level}%` } as React.CSSProperties} /><b>{name}</b><span>{level} %</span></li>)}
      </ul>
      <small className="rmode__note">Beispielwerte</small>
    </section>
  );
  const waiting = tasks.filter(isApproval);
  return (
    <section className="rmode" data-mode={mode} data-testid="room-mode" aria-label="Entscheidungen">
      {waiting.length ? <>
        <button type="button" className="rmode__talk" onClick={(e) => onTask(waiting[0].id, e.currentTarget)}><b>{waiting.length === 1 ? 'Eine Freigabe wartet' : `${waiting.length} Freigaben warten`}</b><span>{waiting[0].title}</span></button>
        <button type="button" className="rmode__act" onClick={(e) => onTask(waiting[0].id, e.currentTarget)}>Ansehen</button>
      </> : <p>Keine Entscheidung offen.</p>}
    </section>
  );
}

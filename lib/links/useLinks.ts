'use client';
import { useMemo } from 'react';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import { stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { useWorld } from '@/lib/lea/useWorld';
import { buildLinks, type LinkInput, type Links } from './links';

type World = Pick<ReturnType<typeof useWorld>, 'finder' | 'tasks' | 'events'>;
const readable = (status?: string) => status === 'ok' || status === 'empty';
const tidy = (s: string) => stripFiktiv(s) || s;

/** Dieselben Daten, die das OS gerade zeigt, als ein Netz. Nicht lesbare Quellen fehlen darin, sie gelten nie als leer. */
export function linksFrom(world: World, snapshot?: TodaySnapshot | null): Links {
  const things = world.tasks ?? [];
  const depts = (world.finder ?? []).filter((p) => p.kind === 'department');
  const stars = depts.flatMap((p) => p.moons.flatMap((m) => m.stars.map((s) => ({ s, folder: m.id }))));
  const taskIds = new Set(things.map((t) => t.id)), seen = new Set<string>();
  const booked = readable(snapshot?.calendar?.status) ? snapshot!.calendar.events : [];
  const extra = new Map(booked.map((e) => [e.id, e as { department_id?: string | null; attendees?: string[] }]));
  const events: LinkInput['events'] = (world.events ?? []).map((e) => ({ ...e, title: tidy(e.title), department_id: extra.get(e.id)?.department_id, attendees: extra.get(e.id)?.attendees }));
  for (const e of booked) if (e.date && !events.some((x) => x.id === e.id)) events.push({ ...(e as LinkInput['events'][number]), title: tidy(e.title ?? '') });
  // Manche Termine liegen nur als Eintrag in einem Kalender-Ordner und tragen ihre Angaben dort.
  for (const { s } of stars) if (s.kind === 'event') {
    const meta = (s.raw as { metadata?: Record<string, unknown> } | undefined)?.metadata ?? {}, start = String(meta.start ?? meta.start_time ?? '');
    const date = String(meta.date ?? start).slice(0, 10), time = String(meta.time ?? start.slice(11, 16)).slice(0, 5), title = tidy(s.name);
    if (date && !events.some((x) => x.id === s.id || (x.title === title && x.date === date))) events.push({ id: s.id, title, date, time: /^\d\d:\d\d$/.test(time) ? time : null, department_id: (meta.department_id as string | undefined) ?? null });
  }
  return buildLinks({
    places: depts.map((p) => ({ id: p.id, name: tidy(p.name), folders: p.moons.map((m) => ({ id: m.id, name: tidy(m.name) })) })),
    tasks: things.map((t) => ({ ...t, title: tidy(t.title) })),
    mails: readable(snapshot?.mail?.status) ? (snapshot!.mail.items.filter((m) => m.id) as LinkInput['mails']) : [],
    events,
    // Im selben Ordner liegt jeder Name nur einmal; Aufgaben, Termine und Meldungen sind keine Dokumente.
    docs: stars.filter(({ s, folder }) => {
      const key = `${folder}|${s.name}`, type = String((s.raw as { type?: string } | undefined)?.type ?? '');
      return !['task', 'event'].includes(s.kind) && !/^(nightwatch|mail)/.test(type) && !taskIds.has(s.id) && !seen.has(key) && Boolean(seen.add(key));
    }).map(({ s, folder }) => ({ id: s.id, title: tidy(s.name), folder })),
    incidents: readable(snapshot?.nightwatch?.status) ? snapshot!.nightwatch.incidents.filter((i) => !i.acked).map((i) => ({ id: i.id, title: tidy(i.title), department_id: (i as { department_id?: string | null }).department_id })) : [],
  });
}

export function useLinks(world: World, snapshot?: TodaySnapshot | null): Links {
  const { finder, tasks, events } = world;
  return useMemo(() => linksFrom({ finder, tasks, events }, snapshot), [finder, tasks, events, snapshot]);
}

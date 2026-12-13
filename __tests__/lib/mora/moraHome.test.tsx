import { __resetDesk, deskItems } from '@/lib/mora/desk';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { buildShipTodaySnapshot } from '@/lib/universe/shipDepartments';
import { busiest, docRows, eventRows, excerptOf, mailRows, moraFetch, moraIntent, releases, requestMoraFetch, taskRows, traces } from '@/lib/mora/moraHome';
import { MoraHome, moraGeometry } from '@/components/os-shell/MoraHome';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

const snap = buildShipTodaySnapshot('company-local-demo', 'user-demo-local', 'tenant-demo', new Date('2026-12-13T10:00:00+01:00'));

describe('MÔRA holt, was du sehen willst – nur echte Objekte', () => {
  it('Satz → echtes Objekt, höchstens drei', () => {
    const offer = moraFetch('ich möchte das Angebot sehen', snap);
    expect(offer.kind === 'items' && offer.items.map(i => i.id)).toEqual(['ship-doc-journal']);
    const lea = moraFetch('zeig mir die Mail von Lea', snap);
    expect(lea.kind === 'items' && lea.items[0].kind).toBe('mail');
    const ev = moraFetch('zeig mir die Termine heute', snap);
    expect(ev.kind === 'items' && ev.items.length).toBe(3);
    expect(moraFetch('was hast du gemacht?', snap).kind).toBe('spuren');
    expect(moraFetch('was wartet auf mich?', snap).kind).toBe('freigabe');
    expect(moraFetch('Öffne Unbekannt', snap).kind).toBe('none');
  });
  it('Auszüge stammen aus dem echten Text', () => {
    expect(excerptOf('# Sommerjournal\n\nHaus am See · Angebot A-026', 'Sommerjournal')).toBe('Haus am See · Angebot A-026');
  });
  it('Zeilen, Lage, Spuren, Freigaben haben Belege aus echten Mails', () => {
    expect(mailRows(snap)[0].title).toBe('Sommerjournal · Acht Seiten mehr?');
    expect(eventRows(snap).map(e => e.title)).toContain('Teamrunde');
    expect(taskRows(snap).length).toBeGreaterThan(0);
    expect(docRows(snap).length).toBeGreaterThan(0);
    expect(busiest(snap)?.name).toBeTruthy();
    for (const t of traces(snap)) if (t.evidence) expect(snap.mail.items.some(m => m.id === t.evidence!.id)).toBe(true);
    for (const x of releases(snap)) expect(snap.mail.items.some(m => m.id === x.evidence.id)).toBe(true);
    expect(moraIntent('Wo ist am meisten los?')).toBe('los');
  });
  it('genau ein Ort: Universe über dem Wasser, Brücke als Projektion, neben Planet/Arbeitsfläche', () => {
    expect(moraGeometry(700, 900, { left: 0, top: 600, width: 300 })).toBeNull();
    const sky = moraGeometry(1180, 820, { left: 432, top: 590, width: 315 })!;
    const bridge = moraGeometry(1180, 820, { left: 432, top: 590, width: 315 }, 'universe', null, true)!;
    expect(sky.holo).toBeFalsy(); expect(bridge.holo).toBe(true);
    expect(sky.cy).toBeLessThan(bridge.cy);
    const deck = moraGeometry(1180, 820, null, 'deck', { left: 250, top: 70, width: 680, height: 680 })!;
    expect(deck.cx - deck.r).toBeGreaterThan(930);
    const work = moraGeometry(1180, 820, null, 'work', { left: 60, top: 82, width: 1060, height: 300 })!;
    expect(work.cy - work.r).toBeGreaterThan(382);
  });
});

describe('MoraHome: Gesten', () => {
  beforeEach(() => { window.matchMedia = jest.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: jest.fn(), removeEventListener: jest.fn() })); });
  const geo = { cx: 590, cy: 420, r: 34, portrait: false, zone: 'universe' as const, side: 1 as const };
  it('Anfrage → Objekt neben ihr; Tippen öffnet die echte Mail in der Post', () => {
    render(<MoraHome geo={geo} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    let handled = false;
    act(() => { handled = requestMoraFetch('zeig mir die Mail von Lea'); });
    expect(handled).toBe(true);
    const card = screen.getByTestId('mora-card-ship-mail-journal');
    fireEvent.pointerDown(card, { clientX: 700, clientY: 400 });
    fireEvent.pointerUp(card, { clientX: 700, clientY: 400 });
    expect(useOsShellStore.getState().activeFeatureId).toBe('post');
    expect(screen.queryByTestId('mora-hand')).toBeNull();
  });
  it('Unbekanntes bleibt beim Funk (kein Objekt), Freigabe nur lokal', () => {
    render(<MoraHome geo={geo} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    let handled = true;
    act(() => { handled = requestMoraFetch('Öffne Unbekannt'); });
    expect(handled).toBe(false);
    act(() => { requestMoraFetch('was wartet auf mich?'); });
    fireEvent.click(screen.getAllByRole('button', { name: 'Freigeben' })[0]);
    expect(screen.getByText(/freigegeben · lokal/)).toBeInTheDocument();
  });
  it('Escape legt alles weg', () => {
    jest.useFakeTimers();
    render(<MoraHome geo={geo} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    act(() => { requestMoraFetch('ich möchte das Angebot sehen'); });
    expect(screen.getByTestId('mora-card-ship-doc-journal')).toBeInTheDocument();
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); jest.runAllTimers(); });
    expect(screen.queryByTestId('mora-hand')).toBeNull();
    jest.useRealTimers();
  });
  it('Ziehen in den freien Raum legt das Objekt dort ab; Tippen öffnet es als Fenster mit echtem Inhalt', () => {
    localStorage.clear(); __resetDesk();
    render(<MoraHome geo={geo} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    act(() => { requestMoraFetch('ich möchte das Angebot sehen'); });
    const card = screen.getByTestId('mora-card-ship-doc-journal');
    fireEvent.pointerDown(card, { clientX: 700, clientY: 400 });
    fireEvent.pointerMove(card, { clientX: 760, clientY: 300 });
    fireEvent.pointerMove(card, { clientX: 300, clientY: 200 });
    fireEvent.pointerUp(card, { clientX: 300, clientY: 200 });
    const sheet = screen.getByTestId('desk-ship-doc-journal');
    expect(deskItems()).toHaveLength(1);
    fireEvent.pointerDown(sheet, { clientX: 320, clientY: 210 });
    fireEvent.pointerUp(sheet, { clientX: 320, clientY: 210 });
    expect(screen.getByTestId('desk-win-ship-doc-journal')).toHaveTextContent(/Angebot A-026/);
  });
});

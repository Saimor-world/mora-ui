import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { buildShipTodaySnapshot } from '@/lib/universe/shipDepartments';
import { busiest, docRows, eventRows, mailRows, moraIntent, releases, taskRows, traces, MORA_INTENT_EVENT } from '@/lib/mora/moraHome';
import { MoraHome, moraGeometry } from '@/components/os-shell/MoraHome';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

const snap = buildShipTodaySnapshot('company-local-demo', 'user-demo-local', 'tenant-demo', new Date('2026-12-13T10:00:00+01:00'));

describe('MÔRAs Zuhause: Daten aus dem echten Snapshot', () => {
  it('versteht freie Sätze als Werkzeug', () => {
    expect(moraIntent('MÔRA, wie sieht es mit den Mails aus?')).toBe('mails');
    expect(moraIntent('Was steht heute an? Termine')).toBe('termine');
    expect(moraIntent('Wo ist am meisten los?')).toBe('los');
    expect(moraIntent('Zeig mir die Finanzen')).toBe('finanzen');
    expect(moraIntent('Öffne Unbekannt')).toBeNull();
  });
  it('liest Post, Termine, Aufgaben, Dokumente ohne zu erfinden', () => {
    const mails = mailRows(snap);
    expect(mails[0].title).toBe('Sommerjournal · Acht Seiten mehr?');
    expect(mails.every(m => snap.mail.items.some(i => i.id === m.id))).toBe(true);
    expect(eventRows(snap).map(e => e.title)).toContain('Teamrunde');
    expect(taskRows(snap).length).toBeGreaterThan(0);
    expect(docRows(snap).length).toBeGreaterThan(0);
  });
  it('Lage, Spuren und Freigaben haben Belege aus echten Mails', () => {
    expect(busiest(snap)?.name).toBeTruthy();
    for (const t of traces(snap)) if (t.evidence) expect(snap.mail.items.some(m => m.id === t.evidence!.id)).toBe(true);
    const r = releases(snap);
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) expect(snap.mail.items.some(m => m.id === x.evidence.id)).toBe(true);
  });
  it('wohnt nur ab Tablet-Breite und nie über dem Eingabefeld', () => {
    expect(moraGeometry(700, 900, { left: 0, top: 600, width: 300 })).toBeNull();
    const g = moraGeometry(1180, 820, { left: 432, top: 590, width: 315 })!;
    expect(g.cy + g.r).toBeLessThan(590);
    const p = moraGeometry(820, 1180, { left: 606, top: 850, width: 198 })!;
    expect(p.portrait).toBe(true);
  });
});

describe('MoraHome', () => {
  beforeEach(() => { window.matchMedia = jest.fn().mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: jest.fn(), removeEventListener: jest.fn() })); });
  it('Werkzeug Post: Fenster wächst aus ihr, echte Mail öffnet die Post', () => {
    jest.useFakeTimers();
    render(<MoraHome geo={{ cx: 590, cy: 500, r: 80, portrait: false }} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    fireEvent.click(screen.getByTestId('mora-tool-mails'));
    act(() => { jest.runAllTimers(); });
    expect(screen.getByTestId('mora-projection')).toHaveAttribute('data-show', 'true');
    fireEvent.click(screen.getByTestId('mora-row-' + snap.mail.items[0].id));
    expect(useOsShellStore.getState().activeFeatureId).toBe('post');
    jest.useRealTimers();
  });
  it('Freigabe nur lokal vermerkt, Satz aus dem Funk kommt an', () => {
    jest.useFakeTimers();
    render(<MoraHome geo={{ cx: 590, cy: 500, r: 80, portrait: false }} snapshot={snap} onNavigate={jest.fn()} place="universe" />);
    fireEvent.click(screen.getByTestId('mora-freigabe'));
    act(() => { jest.runAllTimers(); });
    fireEvent.click(screen.getAllByRole('button', { name: 'Freigeben' })[0]);
    expect(screen.getByText(/lokal vermerkt/)).toBeInTheDocument();
    act(() => { window.dispatchEvent(new CustomEvent(MORA_INTENT_EVENT, { detail: 'termine' })); jest.runAllTimers(); });
    expect(screen.getByRole('dialog', { name: /Termine/ })).toBeInTheDocument();
    jest.useRealTimers();
  });
});

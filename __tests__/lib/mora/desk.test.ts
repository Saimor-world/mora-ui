import { __resetDesk, deskItems, deskMove, deskPin, deskPlace, deskRemove, deskWin, DESK_KEY } from '@/lib/mora/desk';
import { objectText } from '@/lib/mora/moraHome';

const base = { id: 'ship-doc-journal', kind: 'doc' as const, title: 'Angebot A-026', meta: 'Haus am See' };
beforeEach(() => { localStorage.clear(); __resetDesk(); });

describe('Arbeitsuniversum › Ablage im Raum', () => {
  it('legt ab, bleibt nach Neuladen liegen und verschiebt statt zu verdoppeln', () => {
    deskPlace({ ...base, x: 0.2, y: 0.3 });
    deskPlace({ ...base, x: 0.4, y: 0.5 });
    expect(deskItems()).toHaveLength(1);
    __resetDesk();
    const [o] = deskItems();
    expect(o).toMatchObject({ id: base.id, x: 0.4, y: 0.5 });
    expect(JSON.parse(localStorage.getItem(DESK_KEY)!)).toHaveLength(1);
  });
  it('hält Objekte im sichtbaren Arbeitsbereich (nicht im Dock)', () => {
    deskPlace({ ...base, x: 2, y: 2 });
    expect(deskItems()[0].x).toBeLessThanOrEqual(0.9);
    expect(deskItems()[0].y).toBeLessThanOrEqual(0.72);
    deskMove(base.id, -1, -1);
    expect(deskItems()[0]).toMatchObject({ x: 0.075, y: 0.06 });
  });
  it('pinnen, als Fenster öffnen, zum Horizont legen, schließen, weglegen', () => {
    deskPlace({ ...base, x: 0.2, y: 0.3 });
    deskPin(base.id);
    expect(deskItems()[0].pinned).toBe(true);
    deskWin(base.id, { min: false });
    expect(deskItems()[0].win).toMatchObject({ min: false });
    deskWin(base.id, { w: 5, h: 5 });
    expect(deskItems()[0].win!.w).toBeLessThanOrEqual(0.7);
    deskWin(base.id, { min: true });
    expect(deskItems()[0].win!.min).toBe(true);
    deskWin(base.id, null);
    expect(deskItems()[0].win).toBeNull();
    deskRemove(base.id);
    expect(deskItems()).toHaveLength(0);
  });
  it('kaputter Speicher führt zu leerem Raum, nicht zu einem Absturz', () => {
    localStorage.setItem(DESK_KEY, '{kaputt');
    __resetDesk();
    expect(deskItems()).toEqual([]);
  });
});

describe('Arbeitsuniversum › Fensterinhalt nur aus echten Daten', () => {
  it('Dokument: echter Text aus der Ablage, Titelzeile nicht doppelt', () => {
    const t = objectText({ id: 'ship-doc-journal', kind: 'doc' }, null);
    expect(t?.head).toBeTruthy();
    expect(t!.body.join(' ')).toMatch(/Angebot A-026/);
  });
  it('Unbekanntes bleibt leer statt erfunden', () => {
    expect(objectText({ id: 'gibt-es-nicht', kind: 'doc' }, null)).toBeNull();
    expect(objectText({ id: 'x', kind: 'mail' }, null)).toBeNull();
  });
});

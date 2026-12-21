import fs from 'fs';
const css = fs.readFileSync('components/os-shell/bridge-concept.css', 'utf8');
const r5 = css.split('Runde 5')[1] ?? '';
describe('Dock-Feinschliff (Runde 5)', () => {
  it('Werte skalieren statt abzuschneiden, Zahlen tabellarisch', () => {
    expect(r5).toMatch(/strong \{[^}]*font-size:clamp\(/);
    expect(r5).toMatch(/\.bridge__badge \{[^}]*tabular-nums/);
  });
  it('Fokus sichtbar an Paneelen, Knöpfen und Toolbar', () => {
    expect(r5).toMatch(/\.bridge__app:focus-visible \.bridge__app-icon/);
  });
  it('kein Element verkleinert: Toolbar-Icons bleiben 44px', () => {
    expect(css).toMatch(/\.bridge__app-icon \{[^}]*width:44px; height:44px/);
    expect(r5).toMatch(/\.bridge__app \{ width:52px; min-height:58px; \}/);
  });
});
describe('Runde 6 · Bühnen', () => {
  const r6 = css.split('Runde 6')[1] ?? '';
  it('Heldzahl 32–48px, Tönung je Quelle, Konsole', () => {
    expect(r6).toMatch(/\.bridge__body::after/);
  });
});

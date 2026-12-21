/**
 * Phase 0 · ein Kern: Nur lib/mora/core.ts (und die API-Schicht selbst) darf MÔRAs
 * CORE-Endpunkte ansprechen. Neue Oberflächen sprechen über `mora.*`.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../../..');
const DIRS = ['app', 'apps', 'components', 'features', 'lib'];
const FORBIDDEN = [/corePost\(\s*['"]\/v3\/(chat|mora\/field)/, /moraAgentClient\.chat\(/, /executeAgenticLoop\(/];
const ALLOWED = new Set(['lib/mora/core.ts', 'lib/api/moraAgentClient.ts', 'lib/api/cognitionClient.ts']);

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === '_archive') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

test('MÔRA hat genau eine Tür (lib/mora/core.ts)', () => {
  const offenders = DIRS.flatMap((d) => (fs.existsSync(path.join(ROOT, d)) ? walk(path.join(ROOT, d)) : []))
    .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'))
    .filter((rel) => !ALLOWED.has(rel))
    .filter((rel) => FORBIDDEN.some((rx) => rx.test(fs.readFileSync(path.join(ROOT, rel), 'utf8'))));
  expect(offenders).toEqual([]);
});

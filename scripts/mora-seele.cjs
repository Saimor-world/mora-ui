#!/usr/bin/env node
/**
 * MÔRAs Seele (Phase 1, docs/MORA-GEBURT.md)
 *   node scripts/mora-seele.cjs uebungen                 Übungen erzeugen → mora-seele/uebungen.jsonl
 *   node scripts/mora-seele.cjs pruefung                 150 Prüffälle bauen → mora-seele/pruefung.jsonl
 *   node scripts/mora-seele.cjs messen                   Lehrerin (localMind) prüfen → mora-seele/basislinie.json
 *   node scripts/mora-seele.cjs messen --ollama <modell> [--max N]   ein lokales Ollama-Modell prüfen
 *   node scripts/mora-seele.cjs paket [--ziel <zip>]      Trainingspaket für RunPod (Übungen + train.py + Modelfile)
 * Nur synthetische Demo-Daten. Nichts verlässt den Rechner (Ollama läuft lokal).
 */
require('./lib/ts-run.cjs');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'mora-seele');
const { demoWelten, weltById, kontextText } = require('../lib/mora/seele/kontext.ts');
const { bauePruefung, bewerte } = require('../lib/mora/seele/pruefung.ts');
const { baueUebungen } = require('../lib/mora/seele/uebungen.ts');
const { answerLocally, toChatEnvelope } = require('../lib/mora/localMind.ts');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const charakter = fs.readFileSync(path.join(DIR, 'charakter.md'), 'utf8');
const lesePruefung = () => fs.readFileSync(path.join(DIR, 'pruefung.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));

async function ollama(model, system, user) {
  const r = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, stream: false, format: 'json', options: { temperature: 0 }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  if (!r.ok) throw new Error(`Ollama ${r.status}`);
  const j = await r.json();
  try { return JSON.parse(j.message?.content ?? ''); } catch { return { kaputt: j.message?.content }; }
}

(async () => {
  const cmd = args[0];
  if (cmd === 'uebungen') {
    const { uebungen, verworfen } = baueUebungen(demoWelten(), charakter);
    fs.writeFileSync(path.join(DIR, 'uebungen.jsonl'), uebungen.map((u) => JSON.stringify(u)).join('\n') + '\n');
    const proKat = {}; for (const u of uebungen) proKat[u.meta.kategorie] = (proKat[u.meta.kategorie] ?? 0) + 1;
    console.log(`${uebungen.length} Übungen geschrieben, ${verworfen} Antworten der Lehrerin verworfen (bestanden eigene Kriterien nicht).`);
    console.log(proKat);
  } else if (cmd === 'pruefung') {
    // Prüfwelten: andere Zeitpunkte als die Übungswelten.
    const welten = demoWelten([22, 23, 26], [[7, 45], [11, 15], [15, 30], [19, 0]]);
    const faelle = bauePruefung(welten);
    fs.writeFileSync(path.join(DIR, 'pruefung.jsonl'), faelle.map((f) => JSON.stringify(f)).join('\n') + '\n');
    console.log(`${faelle.length} Prüffälle geschrieben.`);
  } else if (cmd === 'messen') {
    const model = flag('ollama'); const max = Number(flag('max')) || Infinity;
    const alle = lesePruefung();
    // --max N: gleichmäßige Stichprobe über alle Kategorien (jeder k-te Fall)
    const faelle = Number.isFinite(max) ? alle.filter((_, i) => i % Math.ceil(alle.length / max) === 0) : alle;
    const cache = new Map();
    const ctxOf = (id) => { if (!cache.has(id)) cache.set(id, weltById(id)); return cache.get(id); };
    const proKat = {}; let ok = 0; const fehler = [];
    for (const [i, f] of faelle.entries()) {
      const ctx = ctxOf(f.welt);
      const antwort = model ? await ollama(model, charakter, `${kontextText(ctx)}\n\nFrage: ${f.frage}`).catch((e) => ({ fehler: String(e) })) : toChatEnvelope(answerLocally(f.frage, ctx), ctx);
      const b = bewerte(antwort, f);
      proKat[f.kategorie] ??= { ok: 0, n: 0 }; proKat[f.kategorie].n++; if (b.ok) { proKat[f.kategorie].ok++; ok++; } else fehler.push({ id: f.id, frage: f.frage, gruende: b.gruende });
      if (model) process.stdout.write(`\r${i + 1}/${faelle.length}`);
    }
    const ergebnis = { gehirn: model ? `ollama:${model}` : 'localMind (Lehrerin)', datum: new Date().toISOString().slice(0, 10), bestanden: ok, gesamt: faelle.length, quote: Math.round((ok / faelle.length) * 1000) / 10, proKategorie: proKat, fehler };
    const ziel = model ? path.join(DIR, `messung-${model.replace(/[^a-z0-9.-]/gi, '_')}.json`) : path.join(DIR, 'basislinie.json');
    fs.writeFileSync(ziel, JSON.stringify(ergebnis, null, 1) + '\n');
    console.log(`\n${ergebnis.gehirn}: ${ok}/${faelle.length} bestanden (${ergebnis.quote} %) → ${path.relative(ROOT, ziel)}`);
    for (const [k, v] of Object.entries(proKat)) console.log(`  ${k.padEnd(11)} ${v.ok}/${v.n}`);
  } else if (cmd === 'paket') {
    const quelle = path.join(DIR, 'uebungen.jsonl');
    if (!fs.existsSync(quelle)) throw new Error('Erst: node scripts/mora-seele.cjs uebungen');
    const out = path.join(DIR, 'training', 'paket');
    fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    // Nur die Gespräche – Metadaten bleiben zu Hause. Jede Zeile wird geprüft.
    const pruefFragen = new Set(lesePruefung().map((f) => f.frage));
    const zeilen = fs.readFileSync(quelle, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)).map((u) => {
      const [s, n, m] = u.messages;
      if (s.role !== 'system' || n.role !== 'user' || m.role !== 'assistant') throw new Error('Rollenfolge kaputt');
      JSON.parse(m.content);
      const frage = n.content.split('Frage: ')[1];
      if (pruefFragen.has(frage)) throw new Error('Prüffrage im Training: ' + frage);
      return JSON.stringify({ messages: u.messages });
    });
    fs.writeFileSync(path.join(out, 'uebungen.jsonl'), zeilen.join('\n') + '\n');
    fs.copyFileSync(path.join(DIR, 'training', 'train.py'), path.join(out, 'train.py'));
    const vorlage = fs.readFileSync(path.join(DIR, 'training', 'Modelfile.vorlage'), 'utf8');
    fs.writeFileSync(path.join(out, 'Modelfile'), vorlage.replace('{{CHARAKTER}}', charakter.trim().split('"""').join("'''")));
    const ziel = flag('ziel') ?? path.join(DIR, 'training', 'mora-training-paket.zip');
    fs.rmSync(ziel, { force: true });
    require('child_process').execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${out}\\*' -DestinationPath '${ziel}'`]);
    console.log(`${zeilen.length} Übungen geprüft und verpackt → ${ziel} (${(fs.statSync(ziel).size / 1e6).toFixed(1)} MB)`);
  } else {
    console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
  }
})();

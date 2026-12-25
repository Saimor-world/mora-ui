# MÔRAs Seele · Trainingsdaten und Prüfung (Phase 1)

Aus diesem Ordner wird MÔRA aufgezogen (Plan: `docs/MORA-GEBURT.md`).

| Datei | Was | Herkunft |
|---|---|---|
| `charakter.md` | Wer sie ist (Systemtext jedes Beispiels) | MÔRA-Philosophie (CLAUDE.md), Regeln von Marius & Gok |
| `regeln.json` | Harte Regeln, maschinenlesbar | Marius & Gok |
| `stimme.jsonl` | „So lieber / so nicht“-Paare – Marius' Geschmack | Entscheidungen von Marius & Gok, von der Crew ausformuliert |
| `crew.md` | Wie die Crew arbeitet | Crew |
| `uebungen.jsonl` | Übungsgespräche (erzeugt, nicht im Git) | `localMind` als Lehrerin auf synthetischen Demo-Daten |
| `pruefung.jsonl` | 150 Prüffälle mit eigenen Formulierungen | erzeugt, im Git (fest) |
| `basislinie.json` | Wie gut die Lehrerin die Prüfung schafft | gemessen |

```bash
node scripts/mora-seele.cjs uebungen     # Übungen erzeugen → mora-seele/uebungen.jsonl
node scripts/mora-seele.cjs pruefung     # Prüffälle neu bauen → mora-seele/pruefung.jsonl
node scripts/mora-seele.cjs messen       # Lehrerin (localMind) prüfen → mora-seele/basislinie.json
node scripts/mora-seele.cjs messen --ollama llama3.2:3b   # ein Ollama-Modell prüfen (lokal)
```

**Regeln für diesen Ordner:** nur synthetische Demo-Daten und eigene Texte. Keine echten Kundendaten,
keine Passwörter, keine Rohantworten anderer KI-Dienste. Prüf- und Übungssätze sind getrennt formuliert
(ein Test stellt sicher, dass keine Prüffrage im Training vorkommt).

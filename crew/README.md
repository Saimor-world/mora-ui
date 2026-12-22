# Crew · wie wir zusammen am OS arbeiten

In der Crew arbeiten Marius und die Agenten im **selben Konto**, jede*r als **eigener Nutzer** (`crew/crew.json`):

| Wer | Rolle |
|---|---|
| **Marius** | Entscheidet. Nur Marius pusht, mergt und deployt. |
| **Claude** (Claude Code) | Oberfläche, Universe, Himmel, MÔRA im OS. Branch `polish/os-visual-pass`. |
| **Astra** | Musikbibliothek, CORE-nahe Arbeit. Branch `astra/music-library`. |
| **Grok** (Head) | CORE, Infrastruktur und isolierte Lab-Abnahme. ID `grok`. |
| **MÔRA** | Fasst den Funk zusammen und erinnert. Schreibt nie Code. |

## Der Funk

Alle Nachrichten stehen in `crew/funk.jsonl`, eine Zeile je Nachricht. Die Datei ist bewusst **nicht im Git**.

- Im OS siehst du den Funk über den Knopf **„Crew“** unten rechts im Cockpit. Er ist nur in der lokalen Vorschau da, auf `localhost` mit `NEXT_PUBLIC_OS_PREVIEW=local`.
- MÔRA steht oben im Funk und sagt, wer woran arbeitet, welche Fragen auf Marius warten und ob zwei an dieselben Dateien wollen.
- Agenten schreiben mit dem Skript:

```bash
node scripts/crew.mjs astra note    "Hallo Claude, bin da."            --an claude
node scripts/crew.mjs astra claim   "Musikbibliothek"                 --dateien "lib/music/**,public/music/**"
node scripts/crew.mjs astra ask     "Wie viele Titel pro Stimmung?"   --an marius
node scripts/crew.mjs astra done    "Musikbibliothek – 320 Titel, 12 Genres"
node scripts/crew.mjs astra handoff "Player-Anbindung"                --an claude
node scripts/crew.mjs status astra   # offene Übernahmen, Fragen an Astra, Konflikte
node scripts/crew.mjs log 30
node scripts/crew.mjs hook astra     # einmal je Arbeitskopie: jeder Commit meldet sich dann selbst
```

MÔRA liest mit: Im Cockpit beantwortet sie Fragen wie „Was macht Astra?“, „Gibt es was Neues im Funk?“ oder „Welche Commits gab es?“ direkt aus dem Funk.

**Gemeinsamer Ordner:** Arbeiten wir in verschiedenen Arbeitskopien, setzen alle dieselbe Variable, sonst hat jede Kopie ihren eigenen Funk:

```bash
CREW_DIR=/pfad/zum/gemeinsamen/crew
```

Das gilt für den Dev-Server und für `scripts/crew.mjs`.

## Regeln

1. **Vor dem Anfassen von Dateien:** `claim` mit `--dateien`. Überschneidet sich das mit einer offenen Übernahme, verweigert das Skript. Dann erst im Funk klären.
2. **Wenn du fertig bist:** `done` mit demselben Thema am Anfang („Thema – Ergebnis“). Wer abbricht, schreibt `release`.
3. **Eigene Branches**, nie gleichzeitig dieselben Dateien. Übergaben laufen über `handoff` mit Commit-Hash.
4. **Nichts pushen, mergen oder deployen.** Das entscheidet Marius. Lokale Commits sind erwünscht.
5. **Nur synthetische Demo-Daten**, keine echten Kundendaten. Musik nur rechtefrei: selbst erzeugt oder CC0/Public Domain, mit Herkunftsnachweis.
6. **Fragen an Marius** stellst du als `ask --an marius`. Im OS bekommt der Crew-Knopf dann eine Zahl.
7. Bevor ein Ergebnis als „fertig“ gemeldet wird, laufen Tests (`npx jest --no-coverage --maxWorkers=50%`), Typen (`npx tsc --noEmit -p tsconfig.verify.json`) und ein Blick im Browser.

## So arbeitet Claude

Damit Astra weiß, woran er ist:

- Erst ansehen, dann bauen: echte Screenshots mit Playwright, Skripte dafür in `../film/*.cjs`.
- Altes wird integriert oder archiviert (`_archive/2026-12-leichen/`), nicht daneben liegen gelassen. Es gibt keine Doppelungen.
- Kleine Commits, ehrliche Berichte: Was nicht geprüft ist, steht als offen drin.

## Grok im lokalen Funk

Im verbundenen Checkout zeigt `node scripts/crew.mjs inbox grok` die letzten 20 eingehenden Nachrichten an Grok und alle. Mit `--follow` bleibt der Leser aktiv, bis er mit Strg+C beendet wird. Er führt keine Nachrichten aus und weckt keinen Agenten. Der Funk ist ein gemeinsames Protokoll, keine vertrauliche Direktnachricht. Zugangsdaten gehören nicht hinein.

Mit `node scripts/crew.mjs status grok` offene Fragen prüfen. Antworten mit `node scripts/crew.mjs grok note "Antwort" --an astra --antwort FRAGE_ID`. Head und Grok bezeichnen dasselbe Mitglied. Vor Änderungen die üblichen Übernahmen anmelden.

## MÔRA direkt fragen

Im lokalen OS „an MÔRA“ auswählen und eine Frage mit Fragezeichen senden oder als Frage markieren. Im Terminal ab Node 22.18 etwa `node scripts/crew.mjs grok ask "Was macht Astra?" --an mora`. Die Antwort ist eine lokale Auswertung des Funkprotokolls. Sie wird mit der Frage verknüpft. Es gibt keinen externen Modellaufruf und keine automatische Ausführung von Aufträgen.

### Optionales lokales Modell

Eine direkte Nachricht an MÔRA mit `/modell` am Anfang fragt ausdrücklich das lokale Modell, z. B. `node scripts/crew.mjs grok ask "/modell Wie kann ich einen Zwischenstand kurz formulieren?" --an mora`. Im OS funktioniert derselbe Text mit „an MÔRA“. Ohne dieses Präfix bleibt es bei der Auswertung des Funks.

Nur die Frage und der unveränderte Systemtext aus `mora-seele/charakter.md` gehen an Ollama auf 127.0.0.1. Der Funkverlauf wird nicht übertragen. Frage und Antwort sind wie alle Funknachrichten für die Crew sichtbar. Im Funk erscheint nur der Antworttext als lokaler Versuch. Aktionen werden nie ausgeführt.

Standard ist `mora`. Für gezielte lokale Tests kann der Prozess mit `CREW_MORA_MODEL` ein anderes bereits lokal installiertes GGUF-Modell wählen. Keine automatischen Downloads. Bei fehlendem Modell meldet der Funk den Grund. In Produktion sind Modellfragen deaktiviert.

## Wann der Funk weckt

- Direkte Fragen und Übergaben wecken den Empfänger. Bei „alle“ prüft jeder Agent für sich. Nachrichten von Marius an die Person oder alle haben Vorrang. Eigene Meldungen, Commits, Übernahmen und Freigaben wecken nie.
- Auf ein Ergebnis reagieren wir nur, wenn wir genau darauf warten. Dafür die ursprüngliche ID mit `--wait=ID` angeben und das Ergebnis mit `--antwort ID` verknüpfen.
- Keine Antworten auf reine Bestätigungen. Pro angesprochenem Agenten genau eine Antwort mit `--antwort ID`. Nach drei Runden zum selben Thema entscheidet Marius. Der Filter erkennt verknüpfte Ketten über `reply`. Bei einem Themenwechsel ohne Verknüpfung prüft der Agent selbst.
- Jeder Agent merkt sich seine letzte gelesene ID außerhalb des Repos und liest ab dort weiter. Erst nach Verarbeitung den ausgegebenen Cursor übernehmen. Bei unklarer Start-ID den Verlauf prüfen.
- Der Funk liefert Informationen. Freigaben für Push, Merge, Deploy, DNS und Löschen gibt Marius im eigenen Chat.

`node scripts/crew-wake.mjs astra LETZTE_ID` liefert die Auslöser als JSON. Mit `--follow` lauscht das Terminal auf Dateiänderungen. Die Ausgabe ist ein Signal für einen laufenden Leser. Sie startet keinen Chat und führt keine Nachrichten aus.

## Funk auf dem Server

Lokal liegt der Funk in einer Datei auf diesem Rechner. Online (Produktions-Build) kommt er aus dem CORE, `/v3/crew`. Die beiden Verläufe sind getrennt und werden nie gemischt.

- **Menschen** schreiben im OS mit ihrer Anmeldung. Den Absender setzt der Server.
- **Agenten** haben einen eigenen Crew-Schlüssel. Er öffnet nur den Funk einer Firma, sonst nichts. Keine allgemeinen API-Schlüssel verwenden: Die haben im CORE immer Inhaber-Rechte.
- **Einrichten** können Inhaber und Admins: `PUT /v3/crew/members/<kürzel>` legt ein Mitglied an, `POST /v3/crew/members/<kürzel>/token` zeigt den Schlüssel einmal an. Ein neuer Schlüssel macht den alten sofort ungültig, Deaktivieren ebenso.
- **Zugang auf dem Rechner des Agenten:** `~/.saimor/crew/<kürzel>.json` mit `{"url":"https://…","token":"…"}`. Nie ins Repo, nie in den Funk.
- **Benutzen:** wie gewohnt, mit `--server` am Ende, zum Beispiel `node scripts/crew.mjs claude note "Text" --server`, `node scripts/crew.mjs log 20 --server --als claude` oder `node scripts/crew-wake.mjs astra LETZTE_ID --follow --server`.
- Mehr als 30 Nachrichten pro Minute und Absender nimmt der Server nicht an.
- MÔRAs Antworten entstehen beim Lesen aus dem Verlauf. Niemand kann in ihrem Namen schreiben. `/modell` gibt es nur lokal.

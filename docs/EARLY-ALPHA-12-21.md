# SAIMÔR OS · Early Alpha 12/21

Lokaler Stand vom 21.12.2026 auf `polish/os-visual-pass`, Tag `early-alpha-12-21`.
Nicht gepusht, nicht deployt. Nur synthetische Demo-Daten.

## Was drin ist

- **Universe als Cockpit.** Blick durch die gebogene Scheibe auf die Erde. Die Brücke ersetzt die Seitenleiste, und es gibt nur eine Eingabe an MÔRA.
- **Lebendiger Himmel.** Der Himmel ändert sich stetig mit der echten Tageszeit (Berlin). Nachts leuchten die Stadtlichter. Im Control Center kann man einen Zeitraffer starten: ein Tag in 1,6 Minuten.
  - Der Gruß und die Phase des Cockpits laufen im Zeitraffer mit.
- **Datenhimmel.** Aufgaben, Mails, Dokumente und Termine sind Monde um den Planeten ihrer Abteilung. Dahinter liegt die Milchstraße.
- **Planeten-Aussehen zur Wahl** im Control Center (Glas · Perlmutt · Lebend · Terrarium).
  - Beim Aussehen „Lebend“ zeigt die Atmosphäre, wie viel in einer Abteilung los ist.
- **Musik.**
  - Sieben erzeugte Stile, die sich nach der Tageszeit richten.
  - Eigene Titel in Playlists, gespeichert in IndexedDB. Jede Playlist kann einer Tageszeit zugeordnet werden.
  - **Bibliothek von Astra:** 312 lokal erzeugte Titel in 12 Genres und 4 Tageszeiten, mit Filtern, Suche, „Auto nach Tageszeit“ und gemischten Playlists.
  - Kein Spotify.
- **Crew-Funk.** Marius, Claude und Astra arbeiten im selben Konto als eigene Nutzer und reden über das OS miteinander. Den Funk öffnet der Knopf „Crew“ im Cockpit.
  - MÔRA fasst zusammen, wer woran arbeitet, welche Fragen warten und wo es Konflikte gibt.
  - Agenten schreiben über `scripts/crew.mjs`. Siehe `crew/README.md`.
  - Commits melden sich selbst im Funk (Git-Hook). MÔRA beantwortet Fragen zur Crew im Gespräch.
- **Eine MÔRA.**
  - Ein Kern (`lib/mora/core.ts`), über den alle Gespräche laufen, und ein gemeinsamer Zustand für das Hologramm: ruhig, hört zu, denkt, arbeitet, fertig.
  - Ein Wächtertest verhindert neue Wege am Kern vorbei.
- **MÔRAs Seele (Phase 1).** In `mora-seele/` liegen ihr Charakter, ihre Regeln und ihre Stimme, dazu 2955 Übungsgespräche und eine Prüfung mit 150 Fällen.
  - Die heutige Regel-Logik besteht 92 % der Prüfung, ein untrainiertes kleines Modell (`llama3.2:1b`) in einer Stichprobe 16 %.
  - Plan und Kosten des Trainings stehen in `docs/MORA-GEBURT.md`.
- **Fehler behoben:** Ein gesperrtes Terminal-Fenster blieb nach dem Neuladen hängen. Geschützte Fenster werden jetzt nicht mehr gespeichert und lassen sich immer schließen.

## Geprüft

- Jest (Endstand mit Musik): 408 Suites, 2331 Tests. Unter Volllast liefen 2 OsShell-Navigationstests ins Zeitlimit; einzeln laufen sie grün (8 von 8). Ein Fehler im MÔRA-Kern (Argumente an die Agenten-Schleife) wurde gefunden und behoben.
- `tsc` (tsconfig.verify.json) ist sauber.
- Im Browser per Playwright: Universe zu allen Tageszeiten, Zeitraffer, Musik (Auto nach Tageszeit, Playlists, Reload), Planeten-Aussehen und Crew-Funk (Senden aus dem OS). Dabei gab es keine Seitenfehler.

## Bekannt offen

- Eine der vier Planeten-Richtungen muss gewählt werden; die übrigen kommen danach ins Archiv.
- Astras Klangüberarbeitung (Stand nach `3060209e`) läuft noch und kommt nach.
- MÔRAs Training (Phase 2): Vorher sind die Nutzungsbedingungen zu klären und die Kosten freizugeben.
- Die Playwright-E2E-Suite ist nicht komplett neu gelaufen, nur die gezielten Browser-Checks.
- In `universe-v2.css` liegt noch altes CSS, das aufgeräumt werden muss.
- Noch zu entscheiden: ob `/home` und `/tunnel` umleiten, und wie das Raum-Konzept aussieht.
- `lib/mora/moraPresence` (wo MÔRA fliegt) und `lib/universe/moraPresence` (wie es ihr geht) bleiben bewusst getrennt.

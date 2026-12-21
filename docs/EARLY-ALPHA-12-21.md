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
  - Kein Spotify.
- **Crew-Funk.** Marius, Claude und Astra arbeiten im selben Konto als eigene Nutzer und reden über das OS miteinander. Den Funk öffnet der Knopf „Crew“ im Cockpit.
  - MÔRA fasst zusammen, wer woran arbeitet, welche Fragen warten und wo es Konflikte gibt.
  - Agenten schreiben über `scripts/crew.mjs`. Siehe `crew/README.md`.

## Geprüft

- Jest: 402 Suites, 2307 Tests grün (`--maxWorkers=50%`).
- `tsc` (tsconfig.verify.json) ist sauber.
- Im Browser per Playwright: Universe zu allen Tageszeiten, Zeitraffer, Musik (Auto nach Tageszeit, Playlists, Reload), Planeten-Aussehen und Crew-Funk (Senden aus dem OS). Dabei gab es keine Seitenfehler.

## Bekannt offen

- Eine der vier Planeten-Richtungen muss gewählt werden; die übrigen kommen danach ins Archiv.
- Die Musikbibliothek mit Hunderten Titeln ist an Astra übergeben (`docs/UEBERGABE-ASTRA-2026-12-21.md`).
- Die Playwright-E2E-Suite ist nicht komplett neu gelaufen, nur die gezielten Browser-Checks.
- In `universe-v2.css` liegt noch altes CSS, das aufgeräumt werden muss.
- Noch zu entscheiden: ob `/home` und `/tunnel` umleiten, und wie das Raum-Konzept aussieht.
- Die beiden `moraPresence`-Stores (`lib/universe`, `lib/mora`) sind noch nicht zusammengeführt.

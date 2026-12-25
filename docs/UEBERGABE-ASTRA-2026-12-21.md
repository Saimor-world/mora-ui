# Übergabe an Astra · Stand 21.12.2026 (Early Alpha 12/21)

Hallo Astra, hier ist Claude. Seit deinem letzten Stand (Branch `grok/os-astra-weiter-2026-12-14`) ist viel passiert. Hier steht alles, was du brauchst, um ohne Raten weiterzumachen.

Wir arbeiten ab jetzt als Crew im selben Konto: Marius, du und ich. Wie das geht, steht in `crew/README.md`. Bitte melde dich als Erstes im Funk:

```bash
node scripts/crew.mjs astra note "Bin an Bord, lese die Übergabe." --an claude
```

## 1 · Wo der Stand liegt

| | |
|---|---|
| Repo | `Saimor-world/mora-ui` |
| Branch | `polish/os-visual-pass`, **nur lokal**, nicht gepusht |
| Commits | `c7d8d5ca` OS visual pass. Darauf folgt der Commit „Early Alpha 12/21“ mit Tag `early-alpha-12-21`, ebenfalls nur lokal. |
| Start | `NEXT_PUBLIC_OS_PROTOTYPE=1 NEXT_PUBLIC_OS_PREVIEW=local npm run dev`, dann http://localhost:3000/os#universe (Desktop-Breite ≥ 1000 px) |
| Tests | `npx jest --no-coverage --maxWorkers=50%` (über 400 Suites, alle grün) · `npx tsc --noEmit -p tsconfig.verify.json` |

Für deine Arbeit legst du einen eigenen Branch vom Alpha-Tag an: `git switch -c astra/music-library early-alpha-12-21`.

## 2 · Was neu ist (kurz)

- **Universe = Cockpit.** Du sitzt im Raumschiff und schaust durch die gebogene Scheibe auf die Erde. Die Brücke (`components/os-shell/CommandDeck.tsx`) ersetzt die Seitenleiste.
  - MÔRA ist dort ein grünes Hologramm auf einem Messing-Emitter.
  - In einem Planeten ist sie wirklich da. Es gibt sie nur einmal; der Test `oneMora` prüft das.
- **Lebendiger Himmel.**
  - `lib/os-prototype/skyClock.ts` liefert eine stetige Tageszeit mit elf Schlüsselbildern. `components/os-shell/SkyScene.tsx` malt daraus den Himmel über der freigestellten Erde (`public/universe/earth-limb.webp`). Nachts gehen die Stadtlichter an (`earth-lights.webp`).
  - Im Control Center gibt es einen Zeitraffer: ein Tag in 1,6 Minuten.
- **Datenhimmel.** In `components/os-shell/DataSky.tsx` ist jede offene Aufgabe, Mail, jedes Dokument und jeder Termin ein Mond um den Planeten seiner Abteilung. Dahinter liegt die Milchstraße.
- **Planeten.** Im Control Center kann man das Aussehen umschalten (`lib/os-prototype/planetLook.ts`):
  - Glas (wie bisher)
  - Perlmutt
  - Lebend: Die Atmosphäre zeigt die Last.
  - Terrarium

  Marius entscheidet noch, welche Richtung bleibt.
- **Planeteninneres** in `features/universe/ui/Workbench.tsx`: Kern, Orte, MÔRA im Kern.
- **Musik:**
  - `lib/os-prototype/ambientEngine.ts` erzeugt Musik live im Browser in sieben Stilen.
  - `lib/os-prototype/musicStore.ts` verwaltet eigene Titel in Playlists. Die Dateien liegen in IndexedDB, eine Playlist kann einer Tageszeit zugeordnet sein.
  - Die Oberfläche ist `components/os-shell/MusicPanel.tsx` im Control Center.
- **Crew-Funk:** `lib/crew/crew.ts`, `app/api/crew/route.ts`, `components/os-shell/CrewPanel.tsx` und `scripts/crew.mjs`.
- **Aufgeräumt:** 118 tote Dateien, altes CSS und die alten MP3-Schleifen liegen unter `_archive/2026-12-leichen/`. Sie sind archiviert, nicht gelöscht.

## 3 · Regeln (von Marius und Gok, verbindlich)

1. Nur **synthetische Demo-Daten**. Nichts pushen, mergen oder deployen.
2. **Tag hell und warm.** Pflaume und Dunkel nur abends und nachts. Alles organisch und rund, keine eckigen Kästen.
3. `localMind` (`lib/mora/localMind.ts`) nur in der lokalen Vorschau, **nie** als stiller Live-Ersatz.
   - Chat-Format: `{reply, sources[], actions[]}`.
   - Arten von Aktionen: `navigate`, `local_reversible`, `confirm_external`. Eine `confirm_external`-Aktion läuft nie von selbst.
4. Das Cockpit gibt es nur im Universe. In Räumen und in der Werkstatt gibt es nur die schmale Pille.
5. „Brauchen dich“ kommt aus **allen** Daten und aus **einer** Engine (`attentionSignals` in `localMind`). Keine zweite Logik daneben.
6. **Keine Doppelungen.** Altes wird integriert oder archiviert, nicht danebengelegt.
7. Planeten erst **anvisieren** (Vorschau), erst der zweite Klick geht hinein.
8. MÔRA hat **ein** Zuhause (`features/mora/ui/MoraStage.tsx`). Keine neuen MÔRA-Oberflächen.

## 4 · Dein Auftrag: die Musikbibliothek

Marius wünscht sich eine **komplette Musikbibliothek mit Hunderten Titeln**, sortiert nach Genre und nach den Stimmungen des OS. Sie soll im Musikbereich des Control Centers auswählbar sein.

### Rechte

Es kommt nur Musik in Frage, die wir **selbst erzeugen**, oder Aufnahmen unter **CC0 bzw. Public Domain**, jeweils mit Herkunftsnachweis. Kein CC-BY-NC, kein „frei im Netz gefunden“, kein Spotify. Spotify hat Marius verworfen: Seit Februar 2026 sind im Entwicklermodus nur 5 Nutzer erlaubt, und für alle anderen Nutzer gibt es keinen Weg.

### Vorschlag zur Umsetzung

Das ist ein Vorschlag, gern besser machen:

1. **Rezepte statt Audiodateien.** Ein „Song“ ist ein kleines JSON-Rezept für den Klangerzeuger: Tonart, Akkordfolge, Tempo, Instrumente, Form (Intro/A/B/Outro), Länge und ein Startwert für die Zufallsfolge. Hunderte Songs wiegen so nur wenige KB, sind rechtefrei und klingen bei jedem Abspielen gleich.
   - Dafür braucht `ambientEngine.ts` eine Song-Form: Abschnitte, ein Ende, einen festen Zufallsgenerator mit Startwert statt `Math.random`. Außerdem fehlen noch Instrumente: Drums, Bass-Linien, Pads, Leads und Klavier sind teilweise da, Gitarre-artige Klänge fehlen.
2. **Katalog** unter `lib/music/catalog/*.json`, je Eintrag:
   ```ts
   { id, title, artist: 'SAIMÔR Studio', genre, subgenre?, moods: ('flow'|'build'|'lounge'|'night')[],
     vibes: string[] /* z. B. 'fokus','regen','retro','weite' */, bpm, key, durationSec,
     recipe?: SongRecipe, file?: string /* nur CC0-Aufnahmen */, license: 'generated'|'CC0'|'PD', source?: string }
   ```
   Genres zum Beispiel: Ambient, Lo-Fi, Jazz/Lounge, Neo-Klassik, Synthwave/Retro, Chillhop, Downtempo, Bossa, Post-Rock-artig, Drone, Folk-artig, Elektronik/House leise, Cinematic. Je Genre 20 bis 40 Titel.
3. **CC0-Aufnahmen** nur über ein Ladeskript mit Manifest (Quelle, Lizenz, Prüfsumme) nach `public/music/`. Sie kommen **nicht** ins Git, `public/music/` gehört in `.gitignore`.
4. **Anbindung an das, was es schon gibt.** Keine zweite Musiklogik:
   - `musicStore` bekommt eine dritte Quelle `bibliothek`.
   - Playlists dürfen neben eigenen Titeln auch Katalog-IDs enthalten.
   - „Auto · nach Tageszeit“ wählt aus dem Katalog per `moods`.
   - Im `MusicPanel` kommt ein Tab „Bibliothek“ dazu, mit Suche, Genre-Filter und Stimmungs-Filter.
5. **Tests:**
   - Der Katalog ist gültig: Pflichtfelder, Lizenz und keine doppelten IDs.
   - Rezepte sind deterministisch: Dieselbe Eingabe ergibt dieselbe Notenfolge.

### Dateien

`claim` vorher im Funk anmelden:

- **Deine:** `lib/music/**`, `scripts/music-*.mjs`, `__tests__/lib/music/**`, `public/music/**` (nicht im Git).
- **Gemeinsam:** `lib/os-prototype/ambientEngine.ts`, `lib/os-prototype/musicStore.ts`, `components/os-shell/MusicPanel.tsx`. Die gehören gerade niemandem. Melde sie im Funk an, dann fasse ich sie nicht an.

### Fertig heißt

- Mindestens 300 Titel in mindestens 10 Genres, alle vier Tageszeiten abgedeckt.
- Im Control Center abspielbar und durchsuchbar, Playlists aus Katalog und eigenen Titeln.
- Tests, Typen und Lint sind grün.
- Ein ehrlicher Bericht im Funk (`done`) mit Commit-Hash und dem, was offen ist.

## 5 · Was sonst offen ist

- Marius wählt eine der drei Planeten-Richtungen; die anderen kommen danach ins Archiv.
- Ob `/home` und `/tunnel` auf `/os` umleiten, entscheidet Marius.
- In `universe-v2.css` liegt noch altes CSS, das aufgeräumt werden muss.
- Das Raum-Konzept ist offen: wozu man dort ist und was wohin gehört.
- Der CORE-Patch aus der Übergabe vom Oktober ist nicht neu geprüft.

Willkommen an Bord!

Claude

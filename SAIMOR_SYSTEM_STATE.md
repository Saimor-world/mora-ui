# SAIMÔR HQ · Wiederherstellung und Abgleich · 13. Dezember 2026

Ausgangsstand ist der wiederhergestellte Originalcommit 59b36c4104e1c1f1980e620c0855388b79ca199d. Das Bundle aus der Übergabe enthält 13 lokale Commits ab dem beim Abruf unveränderten PR #234 (0d21bd81b914c0a905cf13ed227686842f45f3bd). Alle 28 Prüfsummen stimmen. PR234.patch ab 0d21bd8 und SAIMOR-Arbeitsraum.patch ab ceec5a8 ergeben separat denselben Quellbaum c20149e4c88266379e17c6cc7fa180a8d8dce0e1. Die einzeln hochgeladene Patchdatei ist bytegleich. Das private Archiv backup/os-original-20261213-59b36c4 in Saimor-world/saimor-workspace ist mit Commit cf073f4967dfe87ccef22bea01bce2efb035d64a gesichert. Rücklesen des Bundles und erneute Wiederherstellung ab der PR-Basis bestanden.

Die unabhängige Rekonstruktion 27731c6a7edde269d4ba393c72b515d570bf1d62 bleibt archiviert. Beim Vergleich unterschieden sich 51 Dateien. Fensterliste, Kalenderentwürfe, Aufgabenagenda, Dateiorbit, Prüfungen beim Ordnerwechsel, JournalDesk und MÔRAs Weg zur Quelle bleiben aus dem Original erhalten. Keine zweite Falloberfläche. Aus der Rekonstruktion übernommen wurden die blätterbaren Listen auf der Brücke und die Prüfung des Navigationskontexts. Die Brücke stellt höchstens drei Zeilen gleichzeitig dar. Weitere geladene Einträge sind per Scrollen, Tastatur und Touch erreichbar. Bei Touch muss jeweils Platz für 44 Pixel und eine Trennlinie bleiben.

Lokaler Build mit Beispieldaten. Keine Änderungen an CORE oder der produktiven Berechtigungslogik, kein Versand, keine Buchung, kein Merge oder Deploy. Die Tests im Chromium-Browser ersetzen keinen Test auf einem physischen iPad. Rückbau durch Wechsel zum Originalcommit in einer separaten Arbeitskopie.

Prüfung im lokalen Chromium-Browser. Das wiederhergestellte Original bestand Sommerjournal und Reklamation bei 1920 × 1080, 1440 × 900 und 1180 × 820. Der Brückentest umfasste bei 1440 und 1180 Post, Kalender, Aufgabe, Dokument, Orbit, Suche und den Rückweg zur neu erstellten Aufgabe. Auf der separaten Fortsetzung bestanden 85 gezielte Tests, 53 Smoke-Tests, der Critical-Flow-Check auf dem gespeicherten Bericht, Typprüfung und Build. Lint lief mit 16 Warnungen durch. Der neue Test scripts/qa/bridge-queues.cjs prüft die Zeilenhöhe, Zugriff auf weitere Einträge, unabhängiges Scrollen und Fokusrückgabe auf Desktop und Tablet. Die lokale Vorschau bestand diesen Test sowie den Telefon- und Orbit-Einstieg und die Reklamation mit Touch. Keine vollständige Wiederholung der historischen Testsuite.

# SAIMÔR HQ · Arbeitsraum · 12. Dezember 2026

Lokale Prüfung auf work/arbeitsraum. PR #234 beim Abruf 0d21bd81b914c0a905cf13ed227686842f45f3bd. Gesicherter Ausgangspunkt ceec5a85d6e87e9586506d416a6aceff965de852 aus dem Git-Bundle des ersten Versuchs. Die Quellübergabe und der Folgepatch sind darin bereits enthalten. Der ausgelieferte Browser-Build qIphXGc9xD3DpHYgMgQM- stammt aus fdb5960e5dd50b19077b892f8a00a4d90d36204a mit NEXT_PUBLIC_OS_PREVIEW=local. Danach folgten nur das Prüfszenario und dieses Protokoll. Kein Push, Merge oder Deploy. Live-HQ und CORE wurden dabei weder verändert noch abgenommen.

Die Living-Bridge-HTML wurde lokal geöffnet und ihre Navigation und Bewegung geprüft. Die Werkzeugleiste steht links. Die Eule bleibt rechts. Im lokalen Beispiel verbinden auswählbare Wege den zuständigen Planeten mit Nachricht, Aufgabe und gegebenenfalls Dokument. MÔRA richtet sich am Mailknopf aus. Post und Heute sind direkt benutzbar. Die rechts liegende Aktion richtet sich nach dem ausgewählten Vorgang. Die Brücke nutzt in den gemessenen Browsergrößen rund 33 bis 35 Prozent der Bildschirmhöhe an der höchsten Stelle.

CaseDesk in der vorhandenen WorkSurface verarbeitet Sommerjournal, Reklamation und Rückruf. caseSamples enthält ausdrücklich vorgegebene Beziehungen und synthetische Nachrichten für den lokalen Test. Reale persönliche Entwürfe bleiben im vorhandenen Arbeitsspeicher. Nur die Beispielzustände verwenden sessionStorage im aktuellen Tab und im lokalen Benutzer-, Firmen- und Rollenkontext. Keine dauerhafte Wiederaufnahme über Geräte hinweg. Die Prüfung alter Uhrzeiten und Preise erkennt die entsprechenden Vorlagenformulierungen. Beliebige Freitexte, zeitliche Konflikte mit echten Quellen und eine autorisierte CORE-Projektion sind offen.

## Lokale Prüfung

- Finaler Produktcode mit erfolgreichem Build, Typprüfung, Critical Flow, 53 Smoke-Tests und 2450 Jest-Tests in 427 Suiten. Lint erfolgreich mit 16 Warnungen. Der separate Vergleich mit 36614d0 reproduzierte den früheren falschen Speichererfolg. Alle acht korrigierten Aufgabenfälle bestanden.
- Erster Build dieser Runde auf 65f5c83 mit journal-roundtrip, journal-entry und bridge-roundtrip. Sommerjournal, Budgetänderung, Textmarkierung, Rückwege, Fenster, Mail, Kalenderentwurf, Aufgaben, Filter und Orbit. 390 px Companion und 1024 px Orbit-Einstieg. Anschließend wurden zugängliche Namen, Bewegungsregeln, MÔRA am Beleg und der Rückweg nach Sichtung korrigiert.
- Finales Paket mit case-roundtrip. Reklamation bei 1920 × 1080 und 1440 × 900 nach Unterbrechung, bei 1180 × 820 mit Touch und reduzierter Bewegung während der Bearbeitung. Zeitwechsel von 14:30 auf 16:00, unveränderter Entwurf, manuelle Anpassung. Zusätzliche Kontrollen auf Desktop und Tablet für fehlendes Dokument, unverbundene Mail und simulierten Wechsel zu Café Morgenrot. Firmenwechsel im Browser über Sitzungswert und erneuten Seitenaufruf, zusätzlich Komponentenprüfung im laufenden Zustand. Keine externen Schreibaktionen.
- Chromium-Emulation. Physisches iPad, Safari, reale Konten, Versand, Buchung, produktive Modellantworten und produktive Speicherung sind damit nicht geprüft. Rückbau durch Wechsel auf den gesicherten Stand im separaten Worktree.

## Historische Übergabe · Sommerjournal

# SAIMÔR HQ · Ankommen, arbeiten, wiederaufnehmen · 12. Dezember 2026

## Aktueller lokaler Produktversuch

VERIFIED für diesen Ablauf mit Beispieldaten. PREPARED für die unabhängige Gegenprüfung, Risiko B. Produktionsfreigabe offen. Weder Rollenverteilung noch gemeinsame Schnittstellen sind damit beschlossen. Kein Push, Merge, Deploy, Mailversand oder Kalendereintrag.

OS #234 stand beim Abruf auf 0d21bd81b914c0a905cf13ed227686842f45f3bd. Die lokale Arbeit setzt auf dem gesicherten Stand 4f08324b065e39b57d7cf84d7b4e54abf2da7612 inklusive rekonstruierter Übergabe auf. Der Browser-Build Q_IZtLMX7kLrGnxa3o-c5 stammt aus 6980f94c2afe866c5bf1d6cea154e5a8740e1089 auf work/wiederaufnahme mit NEXT_PUBLIC_OS_PREVIEW=local. Danach folgten nur Testdateien und diese Dokumentation. Rückbau durch Wechsel auf den gesicherten Stand in einem sauberen Worktree. Die Living-Bridge-HTML lag bei diesem Versuch nicht vor. Der frühere Abschnitt unten beschreibt den Vorgänger und ist keine Aussage zum aktuellen Live-HQ oder CORE.

Bisher musste der Bearbeiter beim Wechsel aus der Mail den Bezug zum Dokument und seinen Entwurf selbst wiederfinden. Im lokalen Beispiel öffnet die Brücke die Anfrage von Lea Winter. Erst beim Lesen werden die zugehörige Aufgabe und Design & Studio hervorgehoben. Die vorhandene WorkSurface verbindet die Mail und die Aufgabe mit dem Angebot im Ordner Haus am See. Es gibt keine zusätzlichen fachlichen Objekte in CORE. Die Beziehung zwischen den Beispielobjekten ist ausdrücklich vorgegeben. Die Arbeitsfläche lässt sich verschieben und teilen. Das Angebot lässt sich im Fenster maximieren oder minimieren. Der Textvorschlag ist eine Vorlage, keine Modellantwort.

Der Abnahmelauf wählt 24 Seiten, ändert den Leistungsumfang und ergänzt die Antwort. Er unterbricht, sucht eine andere Aufgabe in Heute und simuliert bewusst eine zweite Mail. Nach dem Wiederöffnen bleiben im selben Tab Antwort, Markierung, Fokus, Dokumentänderungen, gewählte Variante, Spaltenbreite und Fensterposition erhalten. 3.040 € liegen 240 € über dem neuen Budget. Bei 20 Seiten liegt das Angebot 80 € darunter. Die Antwort wird erst auf ausdrückliche Anforderung angepasst und nur bei passendem Vorlagensatz. Die beiden Absenderlinks führen zu unterschiedlichen Originalen.

## Nachweise für diesen Build

- 427 Jest-Suiten mit 2.448 bestandenen Tests einschließlich drei neuer Prüfungen für den lokalen Anwendungsbereich, das Wiederherstellen und die Verknüpfungen. Der separate Vergleich mit 36614d0 reproduzierte den alten Speicherfehler und bestand alle acht Fälle. LiveCockpit.tsx und originalMail.ts sind gegenüber 4f08324 unverändert.
- Build, Typprüfung, Lint mit 16 Warnungen, 53 OS-Smoke-Tests und verify:critical-flow bestanden. Das letzte Gate wertet die bestehende Baseline aus.
- Die drei Skripte in scripts/qa laufen mit Playwright gegen die auf 127.0.0.1:3011 gestartete Vorschau. journal-roundtrip.cjs prüft den Vorgang in Chromium bei 1920 × 1080, 1440 × 900 und 1180 × 820 mit Touch-Emulation und reduzierter Bewegung beim Tablet. Die Aufnahme mit RECORD umfasst den 1440er Durchlauf ohne Neuladen. Der zusätzliche Lauf ohne RECORD prüft auch das Neuladen und die Rückwege zu beiden Mails.
- journal-entry.cjs prüft bei 1024 × 768 den Weg über Planet, Ordner, Suche und Orbit zum selben Angebot und über die Aufgabe zurück sowie bei 390 × 844 den Companion-Einstieg. bridge-roundtrip.cjs prüft unter anderem die bestehende Mail, das Kalenderfenster, den Aufgabenstatus, die Dateisuche samt Filter, Entwurf und Fokus. Die Brücke misst 356, 297 und 284 Pixel Höhe.
- Die lokale Simulation ist auf die Vorschau des lokalen Beispielkontos beschränkt. Keine Abnahme von Berechtigungen, Firmenwechsel während einer Bearbeitung, echter Post, MÔRA-Modell, allgemeiner Wiederaufnahme beliebiger Fenster oder dauerhafter Speicherung über Sitzungen und Geräte hinweg. Das lokale Aufgabenmodell bleibt im Arbeitsspeicher. Safari und physisches iPad stehen aus.

---

# SAIMÔR HQ · 12. Dezember 2026

Lokaler Abnahmekandidat für das bestehende OS, Risikoeinschätzung B. Kein Push, Merge, Deployment oder Versand. Die unabhängige Gegenprüfung und die Freigabe durch Marius stehen aus.

## Stand und Rückbau

| Grundlage | Git-Stand |
|---|---|
| OS [#234](https://github.com/Saimor-world/mora-ui/pull/234) und gesicherter Ausgangspunkt | 0d21bd81b914c0a905cf13ed227686842f45f3bd |
| Unveränderter Ordner Quellstand aus dem ZIP auf diesem Head | c58d6751b189743325408470b5cd0815e07c7f1b |
| Folgepatch auf Quellstand, sechs Dateien | 81e8f1e8d72d23fd6dd6128230f1afcc662001dd |
| Lokal gebautes OS, Branch work/living-bridge | 322a9be225c3669bd07e4b898bbc45fcfe59a731 |
| CORE [#180](https://github.com/Saimor-world/saimor-core/pull/180), nur überprüft | 715d7b9f8927801a760899cce95f755c680ef6f1 |

Die im ZIP enthaltene Aufgabenänderung in LiveCockpit.tsx ist bytegleich erhalten. Das ZIP hat SHA-256 e2cbadf69b0da01031717d6e9dae393dea0a74f9295232095e55bfccb2c41a37. Die separate Living-Bridge-HTML lag hier nicht vor. Die beiden Screenshots und die Quellübergabe dienten als Referenz.

Der ausgelieferte Browser-Build tYEMVoN4ZUleT-Da0Xhj- entstand mit NEXT_PUBLIC_OS_PREVIEW=local aus 322a9be. Danach kamen ausschließlich Tests, Aufzeichnungsoption und dieser Stand hinzu. Die PR-Prüfungen betreffen die jeweiligen GitHub-Heads. Die öffentliche HQ-Anmeldung zeigte keine Build-Kennung. CORE #100 und die Freigabe des Firmenkontexts bleiben getrennt.

Rückbau auf einer sauberen Arbeitskopie mit dem rückwärts angewandten Delta gegen 81e8f1e. Bei Verwendung des Gesamtpatches dessen Umkehrung für die Rückkehr zum PR verwenden. Keine Datenmigration.

## Bedienung

Ohne explizites Ziel öffnet /os im Desktopformat das Universe. Über die Überschriften Post und Heute erreicht man die vollständigen Arbeitsbereiche. Einzelne Zeilen führen direkt zur Mail oder Aufgabe. Die Brücke nutzt den originalen Erdaufgang, Jade-MÔRA und die Eule. Die Rückkehr aus einem Dokument führt zur aufrufenden Aufgabe oder zum selben Ordner.

Heute bietet eine durchsuchbare Aufgabenliste. Die Filter zeigen unter anderem die heute fälligen, überfälligen und erledigten Aufgaben. Neue Aufgaben brauchen einen Zielordner. Der Status wird über die bestehenden Aktionen geändert. Verschieben prüft die Antwort von CORE auf die richtige Aufgabe und den Zielordner. Der Kalender hält Entwürfe je Tag im Fenster. Ein minimiertes Dokument bleibt in seiner Arbeitsfläche, der Kalender in der Fensterliste.

Die Dokumente im Ordner belegen eine gemeinsame Ablage. Verweise zur Originalmail nutzen eine konkrete mail_id. Es wird keine Kante zu einem Termin aus ähnlichen Titeln abgeleitet. Die lokale Vorschau nutzt Beispieldaten. Ein neuer CORE-Graph gehört nicht zu diesem Stand.

## Nachweise

- 426 Jest-Suiten mit 2.445 bestandenen Tests. Zusätzlich acht Fälle des Aufgaben-Speicherfixes gegen den früheren Fehler aus 36614d0 geprüft.
- Typprüfung, Build, 53 OS-Smoke-Tests und verify:critical-flow bestanden. Das letzte Gate liest die bestehende Baseline. Lint beendet sich erfolgreich mit 18 Warnungen.
- Chromium mit 1920 × 1080, 1440 × 900 und 1180 × 820. Der Rumpf misst rund 356, 297 und 284 Pixel. Zusätzliche Klickflächenprüfung bei 1024 × 768 und 1366 × 768.
- Durchläufe bei 1440 und 1180 Pixel Breite mit Maus und Tastatur bzw. Touch-Emulation und reduzierter Bewegung. Konkrete Mail, Kalenderentwurf, Fensterliste, Wiederherstellen, Maximieren und Rückkehr. Aufgabe starten, Dokument öffnen, minimieren, wiederherstellen, maximieren, schließen. Erledigen und Wiederöffnen. Suche, Dateityp, Liste, Orbit, Fokus und Entwurf. Neue Aufgabe mit langem Titel sowie Suche ohne Treffer. Dokumenttests mit 100 bzw. 1.000 Dateien.
- Browserlauf über scripts/qa/bridge-roundtrip.cjs mit Playwright gegen die laufende lokale Vorschau. Die Aufnahme läuft mit 1,25-facher Geschwindigkeit. Separater Start ohne umgeleitete Browseranfragen bis ins Dokument geprüft.

## Vor einer Freigabe

Physisches iPad und Safari, kleine Fenster, Wechsel der Firma während laufender Änderungen sowie Rechte und Speicherung mit echtem Test-CORE prüfen. Die lokale Vorschau speichert Änderungen nur temporär. Sie enthält keinen Live-Nachtbericht, keine Live-Modellantworten und keine echten Buchungen. Die Fensterleiste für minimierte Dokumente gilt im jeweiligen Arbeitskontext. Die PDF-Ansicht erfordert einen bereitgestellten PDF-Inhalt. Die Übergangsanimation beim Verlassen der Abteilung und die optische Abstimmung von Post, Kalender und Aufgaben verdienen noch eine Abnahme. Für einen Release niemals den lokalen Vorschau-Build einsetzen.

## 13.12.2026 · Funkbrücke auf 7f57aec

Im Universe bleibt die Werkzeugleiste links. Post, nächster Schritt, Heute und der Funkplatz liegen im unteren Cockpit. „MÔRA, öffne Design und Studio“ wählt in der lokalen Vorschau einen sichtbaren Planeten. Der bestehende Öffnungsweg wird erst bei der Landung ausgelöst. Escape bricht den Flug ab. Reduzierte Bewegung überspringt die Animation.

Lokaler Test mit Beispieldaten über scripts/qa/planet-flight.cjs, bridge-roundtrip.cjs, bridge-queues.cjs und case-roundtrip.cjs. Der Sprachtest simuliert das Erkennungsergebnis. Das Mikrofon setzt vom Gerät unterstützte lokale Erkennung voraus. Die vorhandene Spotlight-Anbindung kann eine einzelne navigate_department-Aktion an den Flug übergeben. Live-CORE, echtes Mikrofon, dauerhafte Serveraufträge und physisches iPad sind offen. Keine Änderung an CORE, Freigaben oder produktiver Entwurfsspeicherung.

## 14.12.2026 · Abteilung und freie Fenster ab Funkbrücke 0f68b4f

Arbeitsbranch `astra/atelier-20261214`, Risiko B. Groks e79d363f dient als Vergleich. Der Einstieg über den Glasplaneten soll zu bearbeitbaren Objekten der Abteilung führen. Der Arbeitsraum bleibt erreichbar. Der Funk filtert am Arbeitsplatz dieselbe Liste wie die Suche. Persönliche Post und Termine erscheinen dort nur mit passender Abteilungskennung im verfügbaren Tagesstand. Ohne Beleg bleibt die Liste leer. Das ist kein vollständiger Abteilungs-Posteingang.

Ab 1000 × 640 öffnen Post und Kalender als Fenster im Universe. Termine springen zum Datum. Für die Dokumentübergabe eine Datei ziehen oder mit Umschalt + Eingabe auswählen. Die Antwort mit Dokumentverweis liegt im Arbeitsspeicher. Kein binärer Anhang, kein Versand und kein Verschieben oder Verknüpfen in CORE. Ein lokaler Befehl ist kein Nachweis einer laufenden Agentin auf dem Server.

Lokale Abnahme mit Beispieldaten und NEXT_PUBLIC_OS_PREVIEW=local auf Loopback. In scripts/qa prüfen department-day.cjs und bridge-roundtrip.cjs die Rückkehr zur Auswahl sowie Post und Kalender, planet-flight.cjs prüft Funk samt Abbruch und simulierter Sprache. Kein Live-Test. Bei Problemen zurück zum Funkbrücken-Commit. Kein Merge oder Deployment ohne Marius.

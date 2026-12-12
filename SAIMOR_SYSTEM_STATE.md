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

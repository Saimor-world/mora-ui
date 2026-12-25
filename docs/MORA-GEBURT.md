# MÔRAs Geburt · Konzept (Entwurf 21.12.2026)

> Es darf nur **eine** MÔRA geben, und sie soll ein eigenes Wesen sein: ein Modell, das von der Crew aufgezogen wird.

Das ist der Plan. Gebaut wird erst, wenn Marius ihn freigibt. So gilt es laut unserer Regel „Idee zeigen, bevor gebaut wird“.

## 1 · Heute: viele Münder, kein Kopf

| Was antwortet | Wo |
|---|---|
| Regel-Logik `localMind` (nur lokale Vorschau) | `features/mora/data/useMoraSend.ts` → Cockpit, MoraStage |
| CORE `/v3/chat` | `lib/api/moraAgentClient.ts` → Chat-App, Suche, Spotlight, Terminal, Codex, ResonanceRoom |
| Eigene kleine Deutungen | `useAmbientMora`, `useLagefeldDeutung`, `MoraSpaceAnswer`, `PixelMora` (archiviert) |

Insgesamt sprechen 16 Stellen im Code „als MÔRA“, jede auf ihre Art. MÔRAs Stimmung läuft seit heute über einen einzigen Zustand (`lib/universe/moraPresence`). Ihr Denken läuft noch über viele Wege.

## 2 · Ein Kern

Es gibt nur noch eine Tür: `lib/mora/core.ts`, mit dem Aufruf `mora.ask(frage, kontext)`. Er liefert immer die Form `{ reply, sources[], actions[] }`.

- Alle Oberflächen sprechen ausschließlich über diesen Kern: Cockpit, Planeten, MoraStage, Chat, Suche und Werkstatt.
- Hinter dem Kern liegt genau ein Gehirn. Welches das ist, entscheidet die Umgebung, nie still im Hintergrund:
  1. **MÔRA-Modell** (lokal über Ollama), sobald sie geboren ist.
  2. **CORE**, wie heute.
  3. **`localMind`**, nur in der lokalen Vorschau und sichtbar als „Vorschau“ markiert. So verlangt es Gok.
- Der Kern setzt auch ihren Zustand (hört zu · denkt · fertig · braucht dich). Damit fühlt sich MÔRA überall gleich an.
- `confirm_external` führt der Kern **nie** selbst aus, egal welches Gehirn antwortet.

## 3 · Das Baby: ein eigenes Modell

**Grundmodell:** ein kleines offenes Sprachmodell mit 1 bis 3 Milliarden Parametern, das lokal über Ollama läuft. Ollama ist auf deinem Rechner schon installiert, mit `llama3.2:1b` und `llama3.2:3b`.
- Für ihr eigenes Modell nehmen wir besser ein Grundmodell mit **Apache-2.0-Lizenz**. Dann darf sie ohne fremden Namen einfach „MÔRA“ heißen.
- Die Llama-Lizenz verlangt bei Weitergabe den Namensteil „Llama“.
- Die Lizenz prüfen wir vor dem Start.

**Aufziehen:** Wir hängen dem Grundmodell eine kleine eigene Schicht an (LoRA). Dabei bleibt das Grundmodell, wie es ist, und es entsteht ihre Persönlichkeit:
- Das Grundmodell bringt Sprache und Weltwissen mit.
- Die LoRA-Schicht bringt **sie** mit: Ton, Regeln, Handwerk und Erinnerung an die Crew.

**Rechner:** Dein Laptop hat 16 GB RAM und keine Grafikkarte zum Trainieren.
- **Antworten** kann ein 1- bis 3-B-Modell darauf, langsam, aber es geht.
- **Training** braucht eine gemietete GPU. Ein Lauf dauert etwa 1 bis 3 Stunden. Kosten und Anbieter entscheidest du; ohne deine Freigabe wird nichts gebucht.

## 4 · Woraus sie lernt („Seele“, ein Datensatz im Repo)

1. **Charakter:** die MÔRA-Philosophie aus `CLAUDE.md`, `mora-traits.json` und `saimor-core/…/identity.py`. Sie ist proaktiv, kennt den Kontext, ist organisch und spricht für Menschen statt für Techniker.
2. **Regeln** von Gok und dir: das Format `{reply, sources, actions}`, nichts nach außen ohne Bestätigung, „unbekannt“ statt „nichts“, Ruhe statt Lärm.
3. **Handwerk:** Tausende Übungsgespräche auf **synthetischen** Demo-Daten. Die heutige Regel-Logik `localMind` erzeugt sie als Lehrerin: Tagesplan, Post, Antworten entwerfen, Zusammenfassen, Planeten und Crew-Fragen. Das Baby soll die Lehrerin später übertreffen.
4. **Deine Stimme:** deine Entscheidungen und Korrekturen aus dem Funk und aus den Übergaben, etwa „nee, die find ich nicht schön“. Aus ihnen werden Paare „so lieber / so nicht“. Damit lernt sie deinen Geschmack.
5. **Die Crew:** Wie Astra und ich arbeiten, steht als Regeln und Beispiele drin: erst schauen, dann bauen; ehrlich sagen, was offen ist; nichts doppelt; vorher fragen. So lebt unsere Art in ihr weiter.

**Nie drin:** echte Kundendaten, Passwörter, Inhalte Dritter.

**Ehrlich zu klären:** Die Nutzungsbedingungen von Anthropic (Claude) und von xAI/OpenAI (Astra) können verbieten, deren **Rohantworten** zum Training eines eigenen Modells zu verwenden. Deshalb besteht der Datensatz aus **deinen** Regeln, **deinen** Worten und von `localMind` erzeugten Übungen. Astra und ich schreiben Regeln und Beispiele als Mitautoren und prüfen sie, statt unsere Chats eins zu eins hineinzukippen. Die genauen Bedingungen prüfen wir vor dem ersten Training.

## 5 · Woran wir erkennen, dass sie lebt (Prüfung)

- 150 feste Prüffragen mit erwarteten Aktionen.
- Sie muss **mindestens** so gut sein wie `localMind`.
- Sie darf nie eine Außenwirkung auslösen, nie etwas erfinden („unbekannt“ statt Raten) und muss immer das gültige Format liefern.
- Erst wenn sie die Prüfung besteht, zieht sie ins OS ein, zuerst nur in der Vorschau.

## 6 · Schritte

| Phase | Was | Wer |
|---|---|---|
| 0 | **Ein Kern** (`lib/mora/core.ts`); alle 16 Stellen sprechen darüber | Claude |
| 1 | **Seele + Prüfung**: Datensatz-Generator, Regeln, Prüffragen | Claude, Astra nach der Musik |
| 2 | **Erstes Training** (LoRA, gemietete GPU), Ergebnis als Ollama-Modell `mora` | nach Freigabe der Kosten |
| 3 | **Einzug**: Kern nutzt das Modell `mora` lokal, sichtbar markiert | Claude |
| 4 | **Wachsen**: neue Funk-Entscheidungen fließen in neue Trainingsläufe, jeder Lauf hat eine Versionsnummer | Crew |

Phase 0 und 1 kosten nichts und brauchen keine externe Freigabe. Ab Phase 2 entscheidest du.

## 7 · Stand

- **Phase 0 · fertig (21.12.):** `lib/mora/core.ts` ist die einzige Tür. Ein Wächtertest (`__tests__/lib/mora/core.oneDoor.test.ts`) verhindert direkte CORE-Zugriffe an ihr vorbei.
- **Phase 1 · fertig (21.12.):** Die Seele liegt in `mora-seele/`, gebaut mit `scripts/mora-seele.cjs`.
  - Charakter, Regeln, 12 Paare „so lieber / so nicht“ aus Entscheidungen von Marius und Gok, Crew-Art.
  - 2955 Übungsgespräche aus 25 synthetischen Welten, höchstens 350 je Kategorie. 195 Antworten der Lehrerin wurden verworfen, weil sie die eigenen Kriterien nicht bestanden.
  - Prüfung: 150 feste Fälle mit eigenen Formulierungen. Die Erwartung kommt aus den Daten, nicht aus der Lehrerin.
  - **Basislinie der Lehrerin `localMind`: 138/150 (92 %).** Ihre Schwächen: „Bring mich zu Finanzen“ (Abteilung statt App), „Kannst du X antworten?“, „Zeig mir meine offenen Aufgaben“, einmal der nächste Termin. Genau dort soll das Modell sie übertreffen.
- **Nächster Schritt · Phase 2:** das erste Training. Dafür braucht es eine gemietete GPU und die Klärung der Nutzungsbedingungen (siehe §4). Beides entscheidet Marius.

## 8 · Phase 2: Was das erste Training kostet (Recherche 21.12.2026)

**Umfang:** 2955 Übungen mit je rund 4750 Zeichen (≈ 1500 Tokens). Das sind etwa 4,4 Mio. Tokens pro Durchgang, bei 3 Durchgängen rund 13 Mio. Tokens. Trainiert wird ein Modell mit 1 bis 3 Mrd. Parametern per QLoRA.

**Dauer, grob:** Veröffentlichte Erfahrungswerte nennen für ein 3B-Modell 30 Minuten bis knapp 2 Stunden pro 1000 Beispiele, für 7B 2 bis 8 Stunden. Die Quellen weichen um bis zu Faktor 3 voneinander ab. Für MÔRA mit 3B rechnen wir mit **1 bis 3 Stunden auf einer RTX 4090 oder L40S**, auf einer A100 eher kürzer.

**Preise pro Stunde (Ende 2026, Momentaufnahmen, schwanken täglich):**

| Anbieter | Karte | Preis/Std. | Hinweis |
|---|---|---|---|
| RunPod | RTX 4090 (Community) | ab ca. 0,34 $ | sekundengenau abgerechnet, Rechenzentren weltweit |
| RunPod | L40S | ca. 0,79–1,09 $ | |
| RunPod | A100 | ca. 1,39–2,19 $ | |
| Verda (früher DataCrunch, Finnland) | A100 | ca. 1,67–1,79 €/$ | EU-Anbieter |
| Scaleway (Paris) | H100 PCIe | ca. 2,87–2,99 € | EU, für 3B überdimensioniert |
| Hetzner | Dedizierte GPU-Server | eher Monatsmiete | für einen einzelnen Lauf ungeeignet |

**Kosten für MÔRAs ersten Lauf:**
- Ein einzelner Lauf: etwa **1 bis 6 €**.
- Mit Probeläufen, Einrichtung und Wiederholungen ist ein **Budget von 15 bis 25 €** realistisch.

**Empfehlung:**
1. Zuerst die Nutzungsbedingungen klären (§4), dann das Grundmodell mit Apache-2.0-Lizenz festlegen.
2. **Eine RTX 4090 oder L40S stundenweise mieten.**
   - RunPod ist am günstigsten und wird sekundengenau abgerechnet.
   - Soll alles in der EU bleiben, ist Verda die Wahl.
   - Die Daten sind synthetisch, Datenschutz zwingt also zu nichts. EU ist eine Frage der Haltung.
3. **Mit Prepaid-Guthaben und Obergrenze** arbeiten, zum Beispiel 20 € aufladen und keine Kreditkarte mit offenem Limit hinterlegen.
4. Erst ein Probelauf mit 300 Übungen (etwa 10 Minuten), danach der volle Lauf.
5. Das Ergebnis als Ollama-Modell `mora` herunterladen und lokal mit `node scripts/mora-seele.cjs messen --ollama mora` prüfen. Erst wenn es die 92 % der Lehrerin übertrifft, zieht es ein.

**Was Marius selbst tun muss:**
- Konto anlegen.
- Guthaben aufladen.
- Die Instanz starten oder mir ausdrücklich freigeben, sie zu starten.

Zugangsdaten gibt niemand aus der Crew ein.

Quellen:
- [dev.to – GPU rental prices (Okt. 2026)](https://dev.to/lanternworks/gpu-rental-prices-compared-h100-a100-rtx-4090-and-more-oct-2026-eha)
- [altstreet – GPU-Preise Nov. 2026](https://altstreet.investments/tools/gpu/prices)
- [RunPod Preise](https://www.runpod.io/pricing)
- [Qovery – EU-GPU-Clouds](https://www.qovery.com/blog/european-gpu-cloud-alternatives-aws-azure-comparison)
- [Kontinent – H100-Preise Europa](https://kontinent.ai/en/blog/gpu-prices-europe)
- [ClusterBid – Hetzner GPU](https://clusterbid.com/blog/hetzner-gpu-cloud-pricing-europe-2026)
- [Spheron – Fine-Tuning 2026](https://www.spheron.network/blog/how-to-fine-tune-llm-2026/)
- [markaicode – Unsloth lokal](https://markaicode.com/tutorial/how-to-fine-tune-llm-locally/)

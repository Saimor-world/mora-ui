# MÔRAs erstes Training auf RunPod

Grundmodell: **Qwen3-1.7B** (Apache 2.0). Das fertige Modell ist etwa 1,1 GB groß und läuft lokal in Ollama, auch ohne Grafikkarte.
Daten: 2955 Übungsgespräche, nur synthetische Demo-Daten.
Kosten: Probelauf etwa 0,10 $, voller Lauf etwa 1–3 $ (RTX 4090).

## Vorbereitung (nur Marius)

1. Ein Konto auf runpod.io anlegen. **Billing → Guthaben aufladen**, zum Beispiel 10–20 $. RunPod arbeitet mit Prepaid-Guthaben; ist es leer, stoppt alles von selbst.
2. Das Paket liegt bereit: `C:\Users\mf4hr\mora-training-paket.zip`. Neu bauen kannst du es mit `node scripts/mora-seele.cjs paket`.

## Training

3. **Pods → Deploy**:
   - Grafikkarte **RTX 4090**, alternativ L40S.
   - Vorlage „RunPod PyTorch“ (2.x).
   - Container Disk 40 GB.
   - On-Demand.
4. Wenn der Pod läuft: **Connect → Jupyter Lab**. Die Zip-Datei per Drag & Drop links in die Dateiliste ziehen.
5. Im Jupyter-Menü **File → New → Terminal** öffnen und dort eingeben:
   ```
   unzip -o mora-training-paket.zip -d mora && cd mora
   pip install -q unsloth
   python train.py --probe
   ```
   Der Probelauf dauert etwa 10 Minuten. Am Ende steht „Training fertig … Verlust …“. Sinkt der Verlust unter etwa 0,5, lernt sie.
6. Ist der Probelauf gut, folgt der volle Lauf (1–3 Stunden):
   ```
   python train.py
   ```
7. Herunterladen (Rechtsklick → Download):
   - die `.gguf`-Datei aus `mora/ausgabe/gguf/`
   - `mora/Modelfile`
   - `mora/ausgabe/lauf.json`
8. **Pod beenden: Stop und danach Terminate.** Ein gestoppter Pod kostet weiter Speicher.

## Nach Hause holen

9. Die `.gguf`-Datei in `mora-q4_k_m.gguf` umbenennen und neben das `Modelfile` legen, dann:
   ```
   ollama create mora -f Modelfile
   ```
10. Claude misst sie gegen die Prüfung: `node scripts/mora-seele.cjs messen --ollama mora`. Sie zieht erst ins OS ein, wenn sie die Lehrerin mit 92 % übertrifft. Bis dahin bleibt sie eine Vorschau, und es gibt keinen stillen Ersatz-Modus.

## Regeln

- Zugangsdaten und Zahlungsdaten gibt nur Marius ein.
- Es werden keine echten Kundendaten verwendet.
- Die Übungen kommen aus der Regel-Logik im Repo (`localMind`), nicht aus Chat-Verläufen mit Claude oder Grok. Die Texte in `charakter.md` und `stimme.jsonl` hat Claude mit Marius entworfen. Marius prüft sie und macht sie sich zu eigen, bevor trainiert wird. Bei Unsicherheit: die Nutzungsbedingungen lesen (§4 im Konzept).

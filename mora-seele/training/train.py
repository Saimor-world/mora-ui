#!/usr/bin/env python3
"""
MÔRAs erstes Training (Phase 2) – läuft auf einer gemieteten Grafikkarte (RunPod, RTX 4090 / L40S).

  pip install -q unsloth
  python train.py --probe          # Probelauf: 300 Übungen, ~10 Minuten
  python train.py                  # voller Lauf: alle Übungen, 2 Durchgänge

Ergebnis: ausgabe/mora-q4_k_m.gguf + ausgabe/Modelfile → lokal mit Ollama:
  ollama create mora -f Modelfile
  node scripts/mora-seele.cjs messen --ollama mora

Nur synthetische Demo-Daten. Grundmodell: Qwen3 (Apache 2.0).
"""
import argparse, json, os, random, time

p = argparse.ArgumentParser()
p.add_argument("--modell", default="unsloth/Qwen3-1.7B")
p.add_argument("--daten", default="uebungen.jsonl")
p.add_argument("--ausgabe", default="ausgabe")
p.add_argument("--epochen", type=float, default=2)
p.add_argument("--probe", action="store_true", help="nur 300 Übungen, 1 Durchgang")
p.add_argument("--max-len", type=int, default=3072)
p.add_argument("--seed", type=int, default=1221)
a = p.parse_args()

from unsloth import FastLanguageModel
from unsloth.chat_templates import train_on_responses_only
from datasets import Dataset
from trl import SFTTrainer, SFTConfig

zeilen = [json.loads(l) for l in open(a.daten, encoding="utf-8") if l.strip()]
random.Random(a.seed).shuffle(zeilen)
if a.probe:
    zeilen, a.epochen = zeilen[:300], 1
print(f"{len(zeilen)} Übungen, {a.epochen} Durchgang/Durchgänge, Grundmodell {a.modell}")

model, tok = FastLanguageModel.from_pretrained(a.modell, max_seq_length=a.max_len, load_in_4bit=True)
model = FastLanguageModel.get_peft_model(
    model, r=16, lora_alpha=16, lora_dropout=0, bias="none",
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    use_gradient_checkpointing="unsloth", random_state=a.seed,
)

def text(z):
    # Kein „Nachdenken“-Block: MÔRA antwortet direkt im Format {reply, sources, actions}.
    return tok.apply_chat_template(z["messages"], tokenize=False, enable_thinking=False)

ds = Dataset.from_list([{"text": text(z)} for z in zeilen])
trainer = SFTTrainer(
    model=model, tokenizer=tok, train_dataset=ds,
    args=SFTConfig(
        dataset_text_field="text", max_seq_length=a.max_len,
        per_device_train_batch_size=4, gradient_accumulation_steps=4,
        num_train_epochs=a.epochen, learning_rate=2e-4, lr_scheduler_type="cosine", warmup_ratio=0.05,
        logging_steps=10, optim="adamw_8bit", weight_decay=0.01, seed=a.seed,
        output_dir=os.path.join(a.ausgabe, "lauf"), report_to="none", save_strategy="no",
    ),
)
# Gelernt wird nur MÔRAs Antwort, nicht der Kontext und nicht die Frage.
trainer = train_on_responses_only(trainer, instruction_part="<|im_start|>user\n", response_part="<|im_start|>assistant\n")

t0 = time.time()
stats = trainer.train()
print(f"Training fertig in {(time.time() - t0) / 60:.1f} Minuten, Verlust {stats.training_loss:.3f}")

os.makedirs(a.ausgabe, exist_ok=True)
model.save_pretrained(os.path.join(a.ausgabe, "lora"))          # klein: nur MÔRAs „Prägung“
tok.save_pretrained(os.path.join(a.ausgabe, "lora"))
model.save_pretrained_gguf(os.path.join(a.ausgabe, "gguf"), tok, quantization_method="q4_k_m")
gguf = [f for f in os.listdir(os.path.join(a.ausgabe, "gguf")) if f.endswith(".gguf")]
print("GGUF:", gguf)
json.dump({"grundmodell": a.modell, "uebungen": len(zeilen), "epochen": a.epochen, "verlust": stats.training_loss,
           "minuten": round((time.time() - t0) / 60, 1), "gguf": gguf}, open(os.path.join(a.ausgabe, "lauf.json"), "w"), indent=1)

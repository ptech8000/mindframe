# $0 Budget Model Training Guide (Mindframe)

You do **not** need funding or a local GPU to train your first Creator-Branded Business AI Coach.
This pipeline runs 100% on free tools:

| Stage | $0 Tool | Why |
| :--- | :--- | :--- |
| **1. Video -> Transcript** | `faster-whisper` (free on Colab T4 or CPU) | Open-source, accurate timestamped transcription |
| **2. Transcript -> Training JSONL** | `training/build_dataset.py` (Offline or Gemini Free Tier) | Generates ChatML `(system, user, assistant)` pairs |
| **3. QLoRA Fine-Tuning** | Google Colab Free T4 (16GB) + **Unsloth** + **Qwen2.5-3B-Instruct** | Trains 500–2,000 examples in ~10–25 mins for $0 |
| **4. Free Local Hosting** | Export `Q4_K_M` GGUF -> **Ollama** (runs on CPU!) | Zero monthly API or GPU server bills |

---

## Step 1: Add Your Creator's Transcripts

Drop `.txt` files into `training/raw_transcripts/` using this simple format:

```text
Title: How I Close $5k Retainers
[00:00] Most people pitch too early...
[00:45] Instead, use this 3-step framework...
```

Edit `training/seed_playbooks.json` to customize the creator's name, tone, system prompt, and core playbooks.

## Step 2: Generate the Training Dataset (`train.jsonl`)

Offline ($0, zero API keys):

```bash
python training/build_dataset.py
```

Or with **Google AI Studio's free Gemini API tier** (generates 5 diverse synthetic coaching pairs per transcript):

```powershell
$env:GOOGLE_GENERATIVE_AI_API_KEY="your-free-ai-studio-key"
python training/build_dataset.py --use-gemini
```

Target **300–1,000 high-signal examples** for a noticeably authentic creator voice.

## Step 3: Fine-Tune for $0 on Google Colab

1. Open [colab.research.google.com](https://colab.research.google.com) and upload `training/colab_train_qlora.ipynb`.
2. Set `Runtime -> Change runtime type -> T4 GPU`.
3. Run all cells and upload `training/data/train.jsonl` when prompted.
4. Cell 7 exports a quantized `unsloth.Q4_K_M.gguf` file (~2 GB) that runs smoothly on a standard laptop CPU.

## Step 4: Run Your Trained Coach Locally for $0 (Ollama)

1. Install [Ollama](https://ollama.com) (free).
2. Download the `.gguf` file from Colab into `training/`.
3. Copy `training/Modelfile.example` to `training/Modelfile` and run:

```bash
ollama create mindframe-coach -f training/Modelfile
ollama run mindframe-coach
```

Once your local Ollama model is running, we can point Mindframe's Next.js `/api/chat` route directly at `http://localhost:11434` so your entire web app + RAG + custom-trained model runs for **$0/month**!

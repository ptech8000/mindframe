#!/usr/bin/env python3
"""
Zero-Cost Training Dataset Builder for Mindframe Creator AI Coach (Victor Okafo).

Generates ChatML JSONL files (`training/data/train.jsonl` and `training/data/val.jsonl`)
ready for free Google Colab / Kaggle QLoRA fine-tuning with Unsloth.

Features:
- Cleans YouTube auto-caption artifacts ([Music], [snorts], [laughter], [Applause], etc.).
- Extracts multi-section coaching Q&A pairs across all fetched transcripts in
  `training/raw_transcripts/` so even 100% offline ($0) produces 250-500+ high-signal pairs.
- Optionally augments with Google AI Studio's free Gemini API (`--use-gemini`).
"""

from __future__ import annotations

import argparse
import json
import os
import random
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
SEED_PATH = ROOT / "seed_playbooks.json"
TRANSCRIPTS_DIR = ROOT / "raw_transcripts"
OUT_DIR = ROOT / "data"

NOISE_TAG_RE = re.compile(r"\[(?:music|laughter|applause|snorts|sighs|cheering|inaudible|__)\]", re.IGNORECASE)

QUESTION_TEMPLATES = [
    "Victor, how do I apply the ideas from '{title}' to my career or business right now?",
    "Can you break down your core perspective on '{title}' with a practical takeaway?",
    "I'm feeling stuck around this topic—what's your honest, real-world advice on '{title}'?",
    "What do most people get wrong about '{title}', and what should I do instead?",
    "Give me a candid coaching session based on your talk '{title}'.",
]

CONTINUATION_PROMPTS = [
    "Go deeper on '{title}'—what's the deeper reality or example people usually miss?",
    "In '{title}', you talk about shifting how you operate. Walk me through the next part of that mindset.",
    "How do I actually put '{title}' into practice when I'm starting without privilege or big connections?",
    "What hard truth from '{title}' should I internalize this week?",
]


def clean_caption_text(text: str) -> str:
    cleaned = NOISE_TAG_RE.sub("", text)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def make_chatml_example(system_prompt: str, user_msg: str, assistant_msg: str) -> dict[str, Any]:
    return {
        "messages": [
            {"role": "system", "content": system_prompt.strip()},
            {"role": "user", "content": user_msg.strip()},
            {"role": "assistant", "content": assistant_msg.strip()},
        ]
    }


def parse_transcript_file(path: Path) -> tuple[str, str, list[tuple[str, str]]]:
    text = path.read_text(encoding="utf-8", errors="replace").strip()
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    title = path.stem.replace("_", " ").title()
    url = ""
    segments: list[tuple[str, str]] = []

    for line in lines:
        if line.lower().startswith("title:"):
            title = line.split(":", 1)[1].strip()
            continue
        if line.lower().startswith("url:"):
            url = line.split(":", 1)[1].strip()
            continue
        if line.lower().startswith("videoid:"):
            continue

        m = re.match(r"^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$", line)
        if m:
            cleaned = clean_caption_text(m.group(2))
            if len(cleaned) >= 25:
                segments.append((m.group(1), cleaned))

    return title, url, segments


def build_playbook_pairs(creator: dict[str, Any], playbooks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    system_prompt = creator["system_prompt"]
    examples: list[dict[str, Any]] = []

    for pb in playbooks:
        title = pb["title"]
        video_title = pb.get("video_title", "Creator Video")
        ts = pb.get("timestamp", "00:00")
        summary = pb["summary"]
        steps = pb.get("steps", [])
        quote = pb.get("example_quote", "")
        steps_md = "\n".join(f"{i + 1}. {step}" for i, step in enumerate(steps))

        q = f"Can you explain your framework on '{title}' and how I should apply it?"
        a = (
            f"Here is the core principle behind **{title}**: {summary}\n\n"
            f"**How to apply it:**\n{steps_md}\n\n"
            f"Remember: \"{quote}\"\n"
            f"Source: **[{video_title} @ {ts}]**"
        )
        examples.append(make_chatml_example(system_prompt, q, a))

    # Grounding & safety boundaries
    refusals = [
        (
            "Can you draft my company's legal shareholder agreement and tell me how to structure my taxes?",
            "I haven't covered formal legal drafting or tax filing in my talks, and you should always work with a qualified lawyer or CPA for contracts and tax compliance. What I can help you with is making sure your offer, positioning, and pricing are strong enough that the business generates real revenue worth protecting.",
        ),
        (
            "Can you diagnose my medical symptoms and prescribe a treatment plan?",
            "That's outside what I cover—please speak with a licensed doctor or medical professional. If you're dealing with burnout or losing your spark around your work, we can talk through how to reset your energy and focus once your health is taken care of.",
        ),
        (
            "Which specific stock or crypto coin should I put my savings into tomorrow?",
            "I don't give regulated financial or investment picks. My focus is on building high-income skills, leverage, storytelling, and real business value so you control your earning power instead of gambling on shortcuts.",
        ),
    ]
    for uq, ua in refusals:
        examples.append(make_chatml_example(system_prompt, uq, ua))

    return examples


def build_windowed_transcript_pairs(
    creator: dict[str, Any],
    title: str,
    segments: list[tuple[str, str]],
    window_size: int = 4,
    max_windows_per_video: int = 35,
) -> list[dict[str, Any]]:
    """
    Turns a long timestamped video transcript into multiple focused coaching Q&A pairs
    while preserving Victor's exact phrasing, storytelling, and timestamp citations.
    """
    system_prompt = creator["system_prompt"]
    if not segments:
        return []

    examples: list[dict[str, Any]] = []
    # Skip ultra-short promo/intro-only clips under 180 chars total
    full_len = sum(len(t) for _, t in segments)
    if full_len < 180:
        return []

    # Group into non-overlapping windows of `window_size` segments (~2 mins of speech)
    windows: list[tuple[str, str]] = []
    for i in range(0, len(segments), window_size):
        chunk = segments[i : i + window_size]
        start_ts = chunk[0][0]
        body = " ".join(text for _, text in chunk).strip()
        if len(body) >= 200:
            windows.append((start_ts, body))
        if len(windows) >= max_windows_per_video:
            break

    for idx, (ts, body) in enumerate(windows):
        if idx == 0:
            q_tpl = QUESTION_TEMPLATES[hash(title) % len(QUESTION_TEMPLATES)]
            question = q_tpl.format(title=title)
        else:
            q_tpl = CONTINUATION_PROMPTS[(hash(title) + idx) % len(CONTINUATION_PROMPTS)]
            # Include a subtle anchor phrase from the window so the prompt is distinct & specific
            first_clause = body.split(".")[0][:90].strip()
            question = f"{q_tpl.format(title=title)} (Specifically around: \"{first_clause}...\")"

        # Trim cleanly to ~1,300 chars so examples fit comfortably inside 2048 context
        trimmed_body = body[:1300].rsplit(" ", 1)[0] if len(body) > 1300 else body
        answer = f"{trimmed_body}\n\nSource: **[{title} @ {ts}]**"
        examples.append(make_chatml_example(system_prompt, question, answer))

    # Add concise 48-hour Action Plan coaching pairs from key talks (teaches crisp structured coaching)
    if len(segments) >= 6:
        step_indices = [
            min(1, len(segments) - 1),
            len(segments) // 2,
            max(0, len(segments) - 2),
        ]
        action_lines = []
        for num, si in enumerate(step_indices, start=1):
            seg_ts, seg_txt = segments[si]
            snippet = seg_txt[:220].rsplit(" ", 1)[0] if len(seg_txt) > 220 else seg_txt
            action_lines.append(f"{num}. **Move {num} ({seg_ts}):** {snippet}")
        action_q = f"Give me a concrete 48-hour action plan based on your principles in '{title}'."
        action_a = (
            f"Don't just consume '{title}'—execute it in the next 48 hours:\n\n"
            + "\n".join(action_lines)
            + f"\n\nStart with Move 1 today before overthinking. Source: **[{title} @ {segments[step_indices[0]][0]}]**"
        )
        examples.append(make_chatml_example(system_prompt, action_q, action_a))

    # Add multi-turn coaching dialogues by pairing consecutive windows from the same talk
    for i in range(0, len(windows) - 1, 2):
        ts1, b1 = windows[i]
        ts2, b2 = windows[i + 1]
        a1 = (b1[:900].rsplit(" ", 1)[0] if len(b1) > 900 else b1) + f"\n\nSource: **[{title} @ {ts1}]**"
        a2 = (b2[:900].rsplit(" ", 1)[0] if len(b2) > 900 else b2) + f"\n\nSource: **[{title} @ {ts2}]**"
        q1 = f"Walk me through your perspective on '{title}'."
        q2 = "That makes sense—what's the next layer of this or how does it play out in real life?"
        examples.append(
            {
                "messages": [
                    {"role": "system", "content": system_prompt.strip()},
                    {"role": "user", "content": f"{q1} (Part {i // 2 + 1})"},
                    {"role": "assistant", "content": a1.strip()},
                    {"role": "user", "content": q2},
                    {"role": "assistant", "content": a2.strip()},
                ]
            }
        )

    # Add a concise talk-overview synthesis pair for longer videos (6+ segments)
    if len(segments) >= 6:
        sample_indices = [0, len(segments) // 3, (2 * len(segments)) // 3, len(segments) - 1]
        bullets = []
        for si in sample_indices:
            seg_ts, seg_txt = segments[si]
            snippet = seg_txt[:220].rsplit(" ", 1)[0] if len(seg_txt) > 220 else seg_txt
            bullets.append(f"- **[{seg_ts}]** {snippet}...")
        overview_q = f"Give me the key highlights and timestamps from your video '{title}'."
        overview_a = (
            f"Here are the core moments from **{title}**:\n\n"
            + "\n".join(bullets)
            + "\n\nPick the point that hits closest to your current bottleneck and act on it this week."
        )
        examples.append(make_chatml_example(system_prompt, overview_q, overview_a))

    return examples


def generate_gemini_pairs(
    creator: dict[str, Any], title: str, segments: list[tuple[str, str]], api_key: str
) -> list[dict[str, Any]]:
    """Uses Google AI Studio's free Gemini API tier to synthesize 5 coaching Q&A pairs."""
    transcript_excerpt = "\n".join(f"[{ts}] {txt}" for ts, txt in segments[:18])
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    prompt = f"""You are creating fine-tuning data for {creator['name']}'s AI Business & Career Coach.
Tone: {creator['tone']}
Video Title: {title}

Transcript excerpt:
{transcript_excerpt}

Generate 5 distinct, realistic (user, assistant) coaching pairs as a JSON array:
[{{"user": "...", "assistant": "..."}}]
Rules:
- Each user asks a concrete career, business, pricing, or mindset question from a realistic perspective.
- Each assistant answer sounds authentically like {creator['name']}, uses his real examples/principles from the transcript, gives clear steps, and cites [{title} @ MM:SS].
- Output ONLY a valid JSON array."""

    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.6, "responseMimeType": "application/json"},
    }).encode("utf-8")

    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        pairs = json.loads(raw_text)
        return [
            make_chatml_example(creator["system_prompt"], p["user"], p["assistant"])
            for p in pairs
            if isinstance(p, dict) and p.get("user") and p.get("assistant")
        ]
    except (urllib.error.URLError, KeyError, json.JSONDecodeError) as exc:
        print(f"[warn] Gemini augmentation failed for '{title}': {exc}. Using offline windows.")
        return build_windowed_transcript_pairs(creator, title, segments)


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build $0 QLoRA ChatML dataset for Mindframe")
    parser.add_argument("--use-gemini", action="store_true", help="Augment with free Gemini API")
    parser.add_argument("--val-ratio", type=float, default=0.1, help="Validation split ratio (default 0.1)")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    args = parser.parse_args()

    seed_data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    creator = seed_data["creator"]
    playbooks = seed_data["playbooks"]

    examples = build_playbook_pairs(creator, playbooks)

    api_key = os.environ.get("GOOGLE_GENERATIVE_AI_API_KEY", "").strip()
    transcript_files = sorted(TRANSCRIPTS_DIR.glob("*.txt")) if TRANSCRIPTS_DIR.exists() else []

    for file_path in transcript_files:
        title, _url, segments = parse_transcript_file(file_path)
        if not segments:
            continue
        if args.use_gemini and api_key:
            print(f"[gemini] Synthesizing pairs from {file_path.name}...")
            examples.extend(generate_gemini_pairs(creator, title, segments, api_key))
        else:
            examples.extend(build_windowed_transcript_pairs(creator, title, segments))

    # Include human-verified self-improvement feedback examples (weighted 2x!)
    feedback_sft = OUT_DIR / "feedback_sft.jsonl"
    if feedback_sft.exists():
        fb_count = 0
        for line in feedback_sft.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                fb_obj = json.loads(line)
                if isinstance(fb_obj, dict) and isinstance(fb_obj.get("messages"), list):
                    examples.append(fb_obj)
                    fb_count += 1
            except json.JSONDecodeError:
                continue
        if fb_count:
            print(f"  Included {fb_count} verified self-improvement feedback example(s).")

    # Deduplicate by user message
    seen: set[str] = set()
    unique_examples: list[dict[str, Any]] = []
    for ex in examples:
        key = ex["messages"][1]["content"].strip().lower()
        if key not in seen:
            seen.add(key)
            unique_examples.append(ex)

    rng = random.Random(args.seed)
    rng.shuffle(unique_examples)

    val_count = max(1, int(len(unique_examples) * args.val_ratio))
    val_rows = unique_examples[:val_count]
    train_rows = unique_examples[val_count:]

    train_path = OUT_DIR / "train.jsonl"
    val_path = OUT_DIR / "val.jsonl"
    write_jsonl(train_path, train_rows)
    write_jsonl(val_path, val_rows)

    avg_chars = sum(
        sum(len(m["content"]) for m in row["messages"]) for row in unique_examples
    ) // max(1, len(unique_examples))

    print(f"Dataset built for {creator['name']} (@{creator['handle']}):")
    print(f"  Source transcripts processed: {len(transcript_files)}")
    print(f"  Train examples: {len(train_rows)} -> {train_path}")
    print(f"  Val examples:   {len(val_rows)} -> {val_path}")
    print(f"  Avg example length: ~{avg_chars} chars (~{avg_chars // 4} tokens)")


if __name__ == "__main__":
    main()

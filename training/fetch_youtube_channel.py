#!/usr/bin/env python3
"""
Zero-Cost YouTube Channel Transcript Fetcher for Mindframe.

Lists public videos from a YouTube channel (e.g. https://www.youtube.com/@TheVictorOkafo)
using `yt-dlp --flat-playlist` and downloads timestamped captions using `youtube-transcript-api`
(no video downloads, $0 cost, fast).

Outputs clean `[MM:SS]` transcript files into `training/raw_transcripts/`.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from youtube_transcript_api import YouTubeTranscriptApi

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "raw_transcripts"


def format_ts(seconds: float) -> str:
    total = max(0, int(seconds))
    hrs, rem = divmod(total, 3600)
    mins, secs = divmod(rem, 60)
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


def slugify(text: str, max_len: int = 48) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", text.lower()).strip("_")
    return cleaned[:max_len] or "video"


def list_channel_videos(channel_url: str, tab: str, limit: int | None) -> list[dict[str, Any]]:
    base = channel_url.rstrip("/")
    if not (base.endswith("/videos") or base.endswith("/shorts") or base.endswith("/streams")):
        target_url = f"{base}/{tab}"
    else:
        target_url = base

    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--flat-playlist",
        "--dump-json",
    ]
    if limit is not None and limit > 0:
        cmd.extend(["--playlist-end", str(limit)])
    cmd.append(target_url)
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0 and not proc.stdout.strip():
        print(f"[warn] yt-dlp failed on {target_url}: {proc.stderr.strip()[:300]}")
        return []

    videos: list[dict[str, Any]] = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        vid = item.get("id")
        if not vid:
            continue
        videos.append(
            {
                "id": vid,
                "title": item.get("title") or f"Video {vid}",
                "url": f"https://www.youtube.com/watch?v={vid}",
                "duration": int(item.get("duration") or 0),
                "tab": tab,
            }
        )
    return videos


def fetch_transcript_snippets(video_id: str) -> tuple[list[dict[str, Any]] | None, bool]:
    """Returns (snippets, rate_limited). Supports youtube-transcript-api v1.x and v0.x."""
    try:
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            return YouTubeTranscriptApi.get_transcript(video_id, languages=["en", "en-US", "en-GB"]), False
        api = YouTubeTranscriptApi()
        fetched = api.fetch(video_id, languages=["en", "en-US", "en-GB"])
        return [
            {
                "start": getattr(s, "start", 0.0),
                "duration": getattr(s, "duration", 0.0),
                "text": getattr(s, "text", ""),
            }
            for s in fetched
        ], False
    except Exception as exc:
        err_name = type(exc).__name__
        if "IpBlocked" in err_name or "RequestBlocked" in err_name or "TooManyRequests" in err_name:
            return None, True
        return None, False


def group_snippets_into_paragraphs(snippets: list[dict[str, Any]], window_seconds: int = 35) -> list[str]:
    if not snippets:
        return []

    lines: list[str] = []
    block_start = float(snippets[0].get("start", 0.0))
    block_texts: list[str] = []

    for snip in snippets:
        start = float(snip.get("start", 0.0))
        text = re.sub(r"\s+", " ", str(snip.get("text", "")).replace("\n", " ")).strip()
        if not text:
            continue

        if block_texts and (start - block_start >= window_seconds):
            lines.append(f"[{format_ts(block_start)}] {' '.join(block_texts)}")
            block_start = start
            block_texts = [text]
        else:
            block_texts.append(text)

    if block_texts:
        lines.append(f"[{format_ts(block_start)}] {' '.join(block_texts)}")

    return lines


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch public YouTube channel transcripts for Mindframe")
    parser.add_argument("channel_url", help="YouTube channel URL, e.g. https://www.youtube.com/@TheVictorOkafo")
    parser.add_argument("--limit", type=int, default=20, help="Max videos to fetch per tab (default: 20)")
    parser.add_argument("--all", action="store_true", help="Fetch ALL videos in each tab (ignores --limit)")
    parser.add_argument("--include-shorts", action="store_true", help="Also fetch /shorts")
    parser.add_argument("--include-streams", action="store_true", help="Also fetch /streams (live podcasts)")
    parser.add_argument("--delay", type=float, default=4.0, help="Polite delay between transcript requests (s)")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    effective_limit = None if args.all else args.limit

    print(f"Listing videos from {args.channel_url} (limit={'ALL' if effective_limit is None else effective_limit})...")
    videos = list_channel_videos(args.channel_url, "videos", effective_limit)
    seen_ids = {v["id"] for v in videos}
    if args.include_shorts:
        shorts = list_channel_videos(args.channel_url, "shorts", effective_limit)
        for s in shorts:
            if s["id"] not in seen_ids:
                seen_ids.add(s["id"])
                videos.append(s)
    if args.include_streams:
        streams = list_channel_videos(args.channel_url, "streams", effective_limit)
        for st in streams:
            if st["id"] not in seen_ids:
                seen_ids.add(st["id"])
                videos.append(st)

    print(f"Found {len(videos)} video(s). Downloading public captions...")

    manifest: list[dict[str, Any]] = []
    ok_count = 0
    skipped_count = 0
    failed_count = 0

    for idx, v in enumerate(videos, start=1):
        vid = v["id"]
        title = v["title"]
        out_file = OUT_DIR / f"yt_{vid}_{slugify(title)}.txt"

        if out_file.exists():
            skipped_count += 1
            manifest.append({**v, "file": out_file.name, "status": "cached"})
            continue

        snippets, rate_limited = fetch_transcript_snippets(vid)
        if rate_limited:
            print(f"  [{idx}/{len(videos)}] YouTube rate limit reached. Stopping politely — re-run later to resume.")
            break
        if not snippets:
            failed_count += 1
            print(f"  [{idx}/{len(videos)}] No English captions: {title}")
            continue

        paragraphs = group_snippets_into_paragraphs(snippets)
        if not paragraphs:
            failed_count += 1
            continue

        content = (
            f"Title: {title}\n"
            f"URL: {v['url']}\n"
            f"VideoID: {vid}\n\n"
            + "\n".join(paragraphs)
            + "\n"
        )
        out_file.write_text(content, encoding="utf-8")
        ok_count += 1
        manifest.append({**v, "file": out_file.name, "status": "fetched", "segments": len(paragraphs)})
        print(f"  [{idx}/{len(videos)}] Saved ({len(paragraphs)} segments): {title}")
        time.sleep(args.delay)

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\nSummary:")
    print(f"  Newly fetched: {ok_count}")
    print(f"  Already cached: {skipped_count}")
    print(f"  No captions / skipped: {failed_count}")
    print(f"  Manifest: {manifest_path}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Zero-Cost Multi-Platform Public Web & Social Export Collector for Mindframe.

1. Fetches public pages from a creator's official websites/articles (e.g. victorokafo.com,
   jaligroup.org, jaligroup.org/wamc) and extracts clean readable paragraphs into
   `training/raw_transcripts/web_<slug>.txt`.
2. Converts creator-exported social media posts (TikTok, Instagram, X/Twitter, LinkedIn
   JSON/CSV/TXT files placed in `training/social_exports/`) into `training/raw_transcripts/social_*.txt`
   so they automatically enter BOTH Mindframe's RAG store and QLoRA training dataset.
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "raw_transcripts"
SOCIAL_DIR = ROOT / "social_exports"

DEFAULT_VICTOR_URLS = [
    "https://victorokafo.com",
    "https://victorokafo.com/about",
    "https://jaligroup.org",
    "https://jaligroup.org/wamc",
]


class ReadableHTMLParser(HTMLParser):
    SKIP_TAGS = {"script", "style", "noscript", "svg", "nav", "footer", "header"}
    BLOCK_TAGS = {"p", "h1", "h2", "h3", "h4", "li", "blockquote", "section", "article", "div"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._in_title = False
        self.page_title = ""
        self._buf: list[str] = []
        self.blocks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self._skip_depth += 1
        elif t == "title":
            self._in_title = True
        elif t in self.BLOCK_TAGS and self._skip_depth == 0:
            self._flush()

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif t == "title":
            self._in_title = False
        elif t in self.BLOCK_TAGS and self._skip_depth == 0:
            self._flush()

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.page_title += data
            return
        if self._skip_depth > 0:
            return
        cleaned = re.sub(r"\s+", " ", html.unescape(data)).strip()
        if cleaned:
            self._buf.append(cleaned)

    def _flush(self) -> None:
        if not self._buf:
            return
        text = " ".join(self._buf).strip()
        self._buf = []
        if len(text) >= 40:
            self.blocks.append(text)

    def finalize(self) -> list[str]:
        self._flush()
        seen: set[str] = set()
        unique: list[str] = []
        for b in self.blocks:
            key = b.lower()
            if key not in seen:
                seen.add(key)
                unique.append(b)
        return unique


def slugify(text: str, max_len: int = 48) -> str:
    return re.sub(r"[^a-zA-Z0-9]+", "_", text.lower()).strip("_")[:max_len] or "page"


def fetch_url(url: str) -> tuple[str, list[str]] | None:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; MindframeKnowledgeBot/1.0; +https://github.com/ptech8000/mindframe)"
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            ctype = resp.headers.get("Content-Type", "")
            if "text/html" not in ctype and "text/plain" not in ctype:
                return None
            raw = resp.read().decode("utf-8", errors="replace")
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"  [skip] {url} -> {exc}")
        return None

    parser = ReadableHTMLParser()
    parser.feed(raw)
    blocks = parser.finalize()
    title = re.sub(r"\s+", " ", html.unescape(parser.page_title)).strip() or url
    return title, blocks


def save_as_transcript(prefix: str, title: str, url: str, paragraphs: list[str]) -> Path | None:
    if not paragraphs:
        return None
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    parsed_u = urllib.parse.urlparse(url)
    slug_source = f"{parsed_u.netloc}_{parsed_u.path}_{parsed_u.fragment or slugify(title, 32)}"
    slug = slugify(slug_source, max_len=64)
    out_path = OUT_DIR / f"{prefix}_{slug}.txt"

    lines = [
        f"Title: {title}",
        f"URL: {url}",
        f"VideoID: {prefix}_{slug}",
        "",
    ]
    for idx, para in enumerate(paragraphs):
        mins, secs = divmod(idx * 30, 60)
        lines.append(f"[{mins:02d}:{secs:02d}] {para}")

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out_path


def import_social_exports() -> int:
    """Converts creator-supplied TikTok/Instagram/X/LinkedIn CSV/JSON/TXT exports in training/social_exports/."""
    if not SOCIAL_DIR.exists():
        SOCIAL_DIR.mkdir(parents=True, exist_ok=True)
        return 0

    imported = 0
    for file_path in sorted(SOCIAL_DIR.iterdir()):
        if not file_path.is_file() or file_path.name.lower() == "readme.md":
            continue
        ext = file_path.suffix.lower()
        posts: list[str] = []

        try:
            if ext == ".txt" or ext == ".md":
                raw = file_path.read_text(encoding="utf-8", errors="replace")
                posts = [p.strip() for p in re.split(r"\n{2,}", raw) if len(p.strip()) >= 40]
            elif ext == ".csv":
                with file_path.open("r", encoding="utf-8", errors="replace") as f:
                    reader = csv.DictReader(f)
                    for row in reader:
                        text = (
                            row.get("text")
                            or row.get("caption")
                            or row.get("content")
                            or row.get("post")
                            or row.get("ShareCommentary")
                            or ""
                        ).strip()
                        if len(text) >= 40:
                            posts.append(text)
            elif ext == ".json":
                data = json.loads(file_path.read_text(encoding="utf-8", errors="replace"))
                # Support Mindframe / Live-Caption Notes JSON (`notes: [{title, note, word_count, status}]`)
                if isinstance(data, dict) and isinstance(data.get("notes"), list):
                    by_title: dict[str, dict] = {}
                    for item in data["notes"]:
                        if not isinstance(item, dict):
                            continue
                        text = str(item.get("note") or "").strip()
                        wc = int(item.get("word_count") or len(text.split()))
                        if wc < 60 or len(text) < 250:
                            continue
                        title = str(item.get("title") or "TikTok Note").strip()
                        key = re.sub(r"\s+", " ", title.lower())
                        # Keep the longest version when duplicate titles exist (e.g. partial vs finalized)
                        if key not in by_title or len(text) > len(str(by_title[key].get("note") or "")):
                            by_title[key] = item
                    for item in by_title.values():
                        title = str(item.get("title") or "TikTok Talk").strip()
                        note_text = str(item.get("note") or "").strip()
                        paras = [p.strip() for p in re.split(r"\n{2,}", note_text) if len(p.strip()) >= 25]
                        if not paras:
                            paras = [note_text]
                        platform = str(item.get("platform") or "tiktok").lower()
                        note_id = str(item.get("id") or slugify(title))
                        out = save_as_transcript(
                            f"social_{platform}",
                            f"TikTok — {title}",
                            f"https://www.tiktok.com/@thevictorokafo#{note_id}",
                            paras,
                        )
                        if out:
                            imported += 1
                    print(f"  [social] Imported {len(by_title)} unique TikTok talks from {file_path.name}")
                    continue
                # Support official TikTok Data Export (`user_data_tiktok.json` -> Video.Videos.VideoList)
                if isinstance(data, dict) and isinstance(data.get("Video"), dict):
                    vid_list = data.get("Video", {}).get("Videos", {}).get("VideoList", [])
                    if isinstance(vid_list, list):
                        for item in vid_list:
                            if isinstance(item, dict):
                                desc = str(item.get("Desc") or item.get("desc") or "").strip()
                                date = str(item.get("Date") or "").strip()
                                if len(desc) >= 25:
                                    posts.append(f"{desc}" + (f" ({date})" if date else ""))
                items = data if isinstance(data, list) else data.get("posts", data.get("items", []))
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, str) and len(item.strip()) >= 40:
                            posts.append(item.strip())
                        elif isinstance(item, dict):
                            text = str(
                                item.get("text")
                                or item.get("caption")
                                or item.get("content")
                                or item.get("full_text")
                                or item.get("Desc")
                                or ""
                            ).strip()
                            if len(text) >= 40:
                                posts.append(text)
        except Exception as exc:
            print(f"  [warn] Could not parse {file_path.name}: {exc}")
            continue

        if posts:
            out = save_as_transcript(
                "social",
                f"Social Export: {file_path.stem.replace('_', ' ').title()}",
                f"https://victorokafo.com/#{file_path.stem}",
                posts,
            )
            if out:
                imported += 1
                print(f"  [social] Imported {len(posts)} posts from {file_path.name} -> {out.name}")
    return imported


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect public web & social export data for Mindframe")
    parser.add_argument("urls", nargs="*", help="Public URLs to fetch (defaults to Victor Okafo official sites)")
    args = parser.parse_args()

    urls = args.urls if args.urls else DEFAULT_VICTOR_URLS
    fetched = 0
    print(f"Fetching {len(urls)} public creator web page(s)...")
    for url in urls:
        res = fetch_url(url)
        if not res:
            continue
        title, blocks = res
        out = save_as_transcript("web", title, url, blocks)
        if out:
            fetched += 1
            print(f"  [web] Saved ({len(blocks)} blocks): {title} -> {out.name}")

    social_count = import_social_exports()
    print(f"\nDone: {fetched} web page(s) saved, {social_count} social export file(s) imported.")


if __name__ == "__main__":
    main()

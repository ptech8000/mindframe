import fs from "node:fs";
import path from "node:path";
import { parseTimestampToSeconds } from "@/lib/format";
import type { PlaybookCategory } from "./schema";
import {
  DEFAULT_CREATOR_ID,
  SEED_PLAYBOOKS,
  type PlaybookRecord,
  type TranscriptChunkRecord,
  type VideoRecord,
} from "./demo-data";

const NOISE_TAG_RE = /\[(?:music|laughter|applause|snorts|sighs|cheering|inaudible|__)\]/gi;

function cleanText(text: string): string {
  return text.replace(NOISE_TAG_RE, "").replace(/\s+/g, " ").trim();
}

function classifyPlaybookCategory(title: string, sampleText: string): PlaybookCategory {
  const combined = `${title} ${sampleText}`.toLowerCase();
  if (
    combined.includes("mistake") ||
    combined.includes("myth") ||
    combined.includes("nice guys") ||
    combined.includes("never trust") ||
    combined.includes("rejection") ||
    combined.includes("expensive")
  ) {
    return "objection_handler";
  }
  if (
    combined.includes("journey") ||
    combined.includes("billionaire") ||
    combined.includes("steven bartlett") ||
    combined.includes("story") ||
    combined.includes("jali")
  ) {
    return "case_study";
  }
  if (combined.includes("dreams") || combined.includes("nobody is coming") || combined.includes("leave")) {
    return "voice_signal";
  }
  return "framework";
}

function extractDistilledSteps(segments: Array<{ startSeconds: number; text: string }>): string[] {
  if (segments.length <= 3) {
    return segments.map((s) => s.text.slice(0, 190).trim());
  }

  // Pick 4 evenly spaced substantive segments across the talk (skipping intro greetings)
  const startIdx = Math.min(2, segments.length - 1);
  const span = Math.max(1, segments.length - 1 - startIdx);
  const picks = [
    startIdx,
    startIdx + Math.floor(span * 0.33),
    startIdx + Math.floor(span * 0.66),
    segments.length - 1,
  ];
  const uniquePicks = Array.from(new Set(picks));

  return uniquePicks.map((idx) => {
    const raw = segments[idx].text;
    return raw.length > 210 ? `${raw.slice(0, 207).trim()}...` : raw;
  });
}

export function loadLocalTranscripts(): {
  videos: VideoRecord[];
  chunks: TranscriptChunkRecord[];
  playbooks: PlaybookRecord[];
} {
  const dir = path.join(process.cwd(), "training", "raw_transcripts");
  if (!fs.existsSync(dir)) {
    return { videos: [], chunks: [], playbooks: [] };
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => (f.startsWith("yt_") || f.startsWith("web_") || f.startsWith("social_")) && f.endsWith(".txt"))
    .sort();

  const videos: VideoRecord[] = [];
  const chunks: TranscriptChunkRecord[] = [];
  const playbooks: PlaybookRecord[] = [...structuredClone(SEED_PLAYBOOKS)];

  for (const filename of files) {
    try {
      const raw = fs.readFileSync(path.join(dir, filename), "utf-8");
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      let title = filename.replace(/^yt_[^_]+_/, "").replace(/\.txt$/, "").replace(/_/g, " ");
      let sourceUrl: string | null = null;
      let videoId = `vid_${filename.slice(0, 14)}`;
      const segments: Array<{ startSeconds: number; text: string }> = [];

      for (const line of lines) {
        if (line.toLowerCase().startsWith("title:")) {
          title = line.slice(6).trim();
          continue;
        }
        if (line.toLowerCase().startsWith("url:")) {
          sourceUrl = line.slice(4).trim();
          continue;
        }
        if (line.toLowerCase().startsWith("videoid:")) {
          videoId = `yt_${line.slice(8).trim()}`;
          continue;
        }
        const m = line.match(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$/);
        if (m) {
          const text = cleanText(m[2]);
          if (text.length >= 20) {
            segments.push({
              startSeconds: parseTimestampToSeconds(m[1]),
              text,
            });
          }
        }
      }

      if (segments.length === 0) continue;

      const lastStart = segments[segments.length - 1].startSeconds;
      const summary = segments
        .slice(0, 2)
        .map((s) => s.text)
        .join(" ")
        .slice(0, 240);

      videos.push({
        id: videoId,
        creatorId: DEFAULT_CREATOR_ID,
        title,
        sourceType: "youtube",
        sourceUrl,
        durationSeconds: lastStart + 35,
        status: "ready",
        rawTranscript: segments.map((s) => `[${s.startSeconds}s] ${s.text}`).join("\n"),
        summary: summary + (summary.length >= 240 ? "..." : ""),
        createdAt: "2026-12-22T00:00:00.000Z",
      });

      // Group every 2 consecutive segments (~70s) into a crisp retrieval chunk
      for (let i = 0; i < segments.length; i += 2) {
        const group = segments.slice(i, i + 2);
        const startSeconds = group[0].startSeconds;
        const endSeconds =
          segments[i + 2]?.startSeconds ?? group[group.length - 1].startSeconds + 35;
        const content = group.map((g) => g.text).join(" ");

        chunks.push({
          id: `chk_${videoId}_${Math.floor(i / 2)}`,
          creatorId: DEFAULT_CREATOR_ID,
          videoId,
          chunkIndex: Math.floor(i / 2),
          startSeconds,
          endSeconds,
          content,
          embedding: null,
        });
      }

      // Auto-distill a structured Playbook card for every substantive talk (8+ segments)
      if (segments.length >= 8) {
        const keySeg = segments[Math.min(2, segments.length - 1)];
        const category = classifyPlaybookCategory(title, summary);
        playbooks.push({
          id: `pb_${videoId}`,
          creatorId: DEFAULT_CREATOR_ID,
          videoId,
          category,
          title,
          summary: summary + (summary.length >= 240 ? "..." : ""),
          steps: extractDistilledSteps(segments),
          triggerContext: title,
          exampleQuote: keySeg.text.slice(0, 180) + (keySeg.text.length > 180 ? "..." : ""),
          startSeconds: keySeg.startSeconds,
          endSeconds: lastStart + 35,
          approved: true,
          embedding: null,
        });
      }
    } catch {
      // skip malformed files
    }
  }

  return { videos, chunks, playbooks };
}

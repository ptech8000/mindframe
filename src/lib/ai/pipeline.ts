import { generateText, Output } from "ai";
import { z } from "zod";
import { getExtractionModel, isGeminiConfigured } from "./models";
import { generateEmbeddings } from "./embeddings";
import { parseTimestampToSeconds } from "../format";
import type { PlaybookRecord, TranscriptChunkRecord, VideoRecord } from "@/db/demo-data";

const distilledPlaybookSchema = z.object({
  category: z.enum(["framework", "objection_handler", "case_study", "voice_signal"]),
  title: z.string().min(3),
  summary: z.string().min(10),
  steps: z.array(z.string()).default([]),
  triggerContext: z.string().default(""),
  exampleQuote: z.string().default(""),
  startSeconds: z.number().int().min(0).default(0),
  endSeconds: z.number().int().min(0).default(0),
});

const distillationResultSchema = z.object({
  videoSummary: z.string().min(10),
  playbooks: z.array(distilledPlaybookSchema),
});

export interface IngestInput {
  creatorId: string;
  title: string;
  sourceType: "upload" | "youtube" | "transcript";
  sourceUrl?: string | null;
  transcript?: string;
  mediaBuffer?: Uint8Array;
  mediaMimeType?: string;
}

export interface IngestOutput {
  video: VideoRecord;
  chunks: TranscriptChunkRecord[];
  playbooks: PlaybookRecord[];
  usedGemini: boolean;
}

interface TimestampedSegment {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

/**
 * Parses lines formatted as `[MM:SS] text` or plain paragraphs into timestamped segments.
 */
export function parseTranscriptSegments(transcript: string): TimestampedSegment[] {
  const lines = transcript
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const timestampRegex = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(.+)$/;
  const parsed: Array<{ startSeconds: number; text: string }> = [];

  for (const line of lines) {
    const match = line.match(timestampRegex);
    if (match) {
      parsed.push({
        startSeconds: parseTimestampToSeconds(match[1]),
        text: match[2].trim(),
      });
    } else if (parsed.length > 0) {
      parsed[parsed.length - 1].text += ` ${line}`;
    } else {
      parsed.push({ startSeconds: parsed.length * 30, text: line });
    }
  }

  if (parsed.length === 0) return [];

  return parsed.map((seg, idx) => {
    const nextStart = parsed[idx + 1]?.startSeconds;
    const estimatedEnd = nextStart && nextStart > seg.startSeconds ? nextStart : seg.startSeconds + 35;
    return {
      startSeconds: seg.startSeconds,
      endSeconds: estimatedEnd,
      text: seg.text,
    };
  });
}

/**
 * Groups timestamped segments into retrieval-sized chunks (~450-750 chars each)
 * while preserving exact start/end timestamps for video citations.
 */
export function chunkTimestampedSegments(
  creatorId: string,
  videoId: string,
  segments: TimestampedSegment[]
): TranscriptChunkRecord[] {
  if (segments.length === 0) return [];

  const chunks: TranscriptChunkRecord[] = [];
  let buffer: TimestampedSegment[] = [];
  let bufferLength = 0;

  const flush = () => {
    if (buffer.length === 0) return;
    const startSeconds = buffer[0].startSeconds;
    const endSeconds = buffer[buffer.length - 1].endSeconds;
    const content = buffer.map((b) => b.text).join(" ");
    chunks.push({
      id: `chk_${videoId}_${chunks.length}`,
      creatorId,
      videoId,
      chunkIndex: chunks.length,
      startSeconds,
      endSeconds,
      content,
      embedding: null,
    });
    buffer = [];
    bufferLength = 0;
  };

  for (const seg of segments) {
    if (bufferLength + seg.text.length > 650 && buffer.length > 0) {
      flush();
    }
    buffer.push(seg);
    bufferLength += seg.text.length;
  }
  flush();

  return chunks;
}

/**
 * Stage 1: If a video/audio file is uploaded and Gemini is configured, transcribe + extract
 * on-screen/whiteboard cues with [MM:SS] timestamps natively in a single multimodal pass.
 */
async function transcribeUploadedMedia(
  mediaBuffer: Uint8Array,
  mediaMimeType: string,
  title: string
): Promise<string> {
  if (!isGeminiConfigured()) {
    return `[00:00] Uploaded media "${title}" (${mediaMimeType}). Configure GOOGLE_GENERATIVE_AI_API_KEY to enable native Gemini multimodal transcription and frame analysis.`;
  }

  const result = await generateText({
    model: getExtractionModel(),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Transcribe this business/creator video titled "${title}" with [MM:SS] timestamps at the start of each key thought or scene change. Include any important numbers, frameworks, slides, or whiteboard text shown on screen in brackets. Output ONLY the timestamped transcript lines.`,
          },
          {
            type: "file",
            data: mediaBuffer,
            mediaType: mediaMimeType,
          },
        ],
      },
    ],
  });

  return result.text.trim();
}

/**
 * Stage 2: Distill structured business knowledge (Frameworks, Objection Handlers, Case Studies,
 * Voice Signals) from the transcript, filtering out filler and engagement bait.
 */
async function distillPlaybooks(
  title: string,
  transcript: string
): Promise<{
  videoSummary: string;
  playbooks: Array<z.infer<typeof distilledPlaybookSchema>>;
  usedGemini: boolean;
}> {
  if (!isGeminiConfigured()) {
    return fallbackDistillPlaybooks(title, transcript);
  }

  try {
    const { output } = await generateText({
      model: getExtractionModel(),
      output: Output.object({ schema: distillationResultSchema }),
      system: `You are a Knowledge Distillation Engine for a Creator-Branded Business AI Coach.
Extract ONLY high-signal, actionable business knowledge from the creator's video transcript.
Ignore intro hooks, "like and subscribe", filler, and engagement bait.
Produce structured playbooks across these categories:
- framework: repeatable step-by-step systems or formulas
- objection_handler: exact rebuttals for customer pushback
- case_study: concrete metrics, margins, conversion rates, or real client outcomes
- voice_signal: signature creator beliefs, catchphrases, or strong rules of thumb
Use the [MM:SS] timestamps from the transcript to set accurate startSeconds and endSeconds.`,
      prompt: `Video Title: ${title}\n\nTimestamped Transcript:\n${transcript}`,
    });

    return {
      videoSummary: output.videoSummary,
      playbooks: output.playbooks,
      usedGemini: true,
    };
  } catch (err) {
    console.warn("[pipeline] Gemini distillation failed, using deterministic fallback:", err);
    return fallbackDistillPlaybooks(title, transcript);
  }
}

function fallbackDistillPlaybooks(title: string, transcript: string) {
  const segments = parseTranscriptSegments(transcript);
  const firstText = segments[0]?.text ?? transcript.slice(0, 220);
  const steps = segments
    .slice(0, 4)
    .map((s) => s.text.slice(0, 180))
    .filter(Boolean);

  const lower = transcript.toLowerCase();
  const category: "framework" | "objection_handler" | "case_study" =
    lower.includes("expensive") || lower.includes("objection") || lower.includes("rebuttal")
      ? "objection_handler"
      : lower.includes("case study") || lower.includes("%") || lower.includes("$")
        ? "case_study"
        : "framework";

  return {
    videoSummary: `Distilled from "${title}": ${firstText.slice(0, 180)}`,
    playbooks: [
      {
        category,
        title: `${title} — Core Playbook`,
        summary: firstText.slice(0, 220),
        steps: steps.length > 0 ? steps : [transcript.slice(0, 200)],
        triggerContext: title,
        exampleQuote: segments[0]?.text.slice(0, 160) ?? "",
        startSeconds: segments[0]?.startSeconds ?? 0,
        endSeconds: segments[segments.length - 1]?.endSeconds ?? 60,
      },
    ],
    usedGemini: false,
  };
}

/**
 * Executes the full 4-stage Video-to-Knowledge pipeline:
 * 1. Multimodal Ingestion / Transcript Normalization
 * 2. Structured Knowledge Distillation
 * 3. Timestamped Chunking + Embeddings
 * 4. Creator-scoped payload ready for persistence
 */
export async function runIngestionPipeline(input: IngestInput): Promise<IngestOutput> {
  const videoId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  let rawTranscript = (input.transcript ?? "").trim();
  if (!rawTranscript && input.mediaBuffer && input.mediaMimeType) {
    rawTranscript = await transcribeUploadedMedia(
      input.mediaBuffer,
      input.mediaMimeType,
      input.title
    );
  }

  if (!rawTranscript) {
    throw new Error("A transcript or uploaded video/audio file is required for ingestion.");
  }

  const segments = parseTranscriptSegments(rawTranscript);
  const durationSeconds =
    segments.length > 0 ? segments[segments.length - 1].endSeconds : Math.max(60, Math.floor(rawTranscript.length / 12));

  const chunks = chunkTimestampedSegments(input.creatorId, videoId, segments);
  const distilled = await distillPlaybooks(input.title, rawTranscript);

  // Stage 3: Generate embeddings for both chunks and distilled playbooks
  const chunkEmbeddings = await generateEmbeddings(chunks.map((c) => c.content));
  const embeddedChunks = chunks.map((chunk, i) => ({
    ...chunk,
    embedding: chunkEmbeddings[i] ?? null,
  }));

  const playbookTexts = distilled.playbooks.map(
    (p) => `${p.title}\n${p.summary}\n${p.steps.join("\n")}\n${p.triggerContext}`
  );
  const playbookEmbeddings = await generateEmbeddings(playbookTexts);

  const embeddedPlaybooks: PlaybookRecord[] = distilled.playbooks.map((p, i) => ({
    id: `pb_${videoId}_${i}`,
    creatorId: input.creatorId,
    videoId,
    category: p.category,
    title: p.title,
    summary: p.summary,
    steps: p.steps,
    triggerContext: p.triggerContext,
    exampleQuote: p.exampleQuote,
    startSeconds: p.startSeconds,
    endSeconds: p.endSeconds,
    approved: true,
    embedding: playbookEmbeddings[i] ?? null,
  }));

  const video: VideoRecord = {
    id: videoId,
    creatorId: input.creatorId,
    title: input.title,
    sourceType: input.sourceType,
    sourceUrl: input.sourceUrl ?? null,
    durationSeconds,
    status: "ready",
    rawTranscript,
    summary: distilled.videoSummary,
    createdAt: new Date().toISOString(),
  };

  return {
    video,
    chunks: embeddedChunks,
    playbooks: embeddedPlaybooks,
    usedGemini: distilled.usedGemini,
  };
}

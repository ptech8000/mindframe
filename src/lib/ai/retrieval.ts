import {
  getStorageMode,
  listChunks,
  listPlaybooks,
  listVideos,
  vectorSearchPostgres,
} from "@/db/store";
import type { PlaybookRecord, TranscriptChunkRecord, VideoRecord } from "@/db/demo-data";
import { cosineSimilarity, generateEmbedding } from "./embeddings";
import { buildVideoTimestampUrl, formatTimestamp } from "../format";

export interface VideoCitation {
  id: string;
  videoId: string;
  videoTitle: string;
  sourceUrl: string | null;
  timestampUrl: string | null;
  startSeconds: number;
  endSeconds: number;
  timestampLabel: string;
  excerpt: string;
  playbookTitle?: string;
  category?: string;
}

export interface RetrievalResult {
  playbooks: PlaybookRecord[];
  chunks: Array<TranscriptChunkRecord & { videoTitle: string }>;
  citations: VideoCitation[];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "have", "what",
  "how", "why", "when", "where", "should", "would", "could", "about", "into",
  "they", "them", "their", "just", "like", "more", "some", "make", "want",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9$%\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function lexicalScore(queryTokens: string[], documentText: string): number {
  if (queryTokens.length === 0) return 0;
  const docLower = documentText.toLowerCase();
  const docTokens = new Set(tokenize(documentText));
  let hits = 0;
  for (const token of queryTokens) {
    if (docTokens.has(token)) {
      hits += 1.5;
    } else if (docLower.includes(token)) {
      hits += 0.75;
    }
  }
  return hits / queryTokens.length;
}

export async function hybridRetrieve(params: {
  creatorId: string;
  query: string;
  topPlaybooks?: number;
  topChunks?: number;
}): Promise<RetrievalResult> {
  const topPlaybooks = params.topPlaybooks ?? 3;
  const topChunks = params.topChunks ?? 4;

  const [allVideos, approvedPlaybooks, allChunks] = await Promise.all([
    listVideos(params.creatorId),
    listPlaybooks(params.creatorId, { approvedOnly: true }),
    listChunks(params.creatorId),
  ]);

  // Only call the embeddings API when Postgres pgvector or embedded records actually exist
  const needsEmbedding =
    getStorageMode() === "postgres" ||
    approvedPlaybooks.some((p) => p.embedding !== null) ||
    allChunks.some((c) => c.embedding !== null);

  const queryEmbedding = needsEmbedding ? await generateEmbedding(params.query) : null;

  const videoMap = new Map<string, VideoRecord>(allVideos.map((v) => [v.id, v]));
  const queryTokens = tokenize(params.query);

  // Vector scores from pgvector if available
  const pgVector = queryEmbedding
    ? await vectorSearchPostgres(params.creatorId, queryEmbedding, 8)
    : null;

  const pgPlaybookScore = new Map<string, number>(
    pgVector?.playbooks.map((p) => [p.id, p.score]) ?? []
  );
  const pgChunkScore = new Map<string, number>(
    pgVector?.chunks.map((c) => [c.id, c.score]) ?? []
  );

  // Score playbooks with hybrid vector + lexical fusion
  const scoredPlaybooks = approvedPlaybooks
    .map((pb) => {
      const text = `${pb.title} ${pb.summary} ${pb.triggerContext} ${pb.steps.join(" ")} ${pb.exampleQuote}`;
      const lex = lexicalScore(queryTokens, text);
      let vec = pgPlaybookScore.get(pb.id) ?? 0;
      if (!pgVector && queryEmbedding && pb.embedding) {
        vec = Math.max(0, cosineSimilarity(queryEmbedding, pb.embedding));
      }
      const combined = vec > 0 ? vec * 0.65 + lex * 0.35 : lex;
      return { item: pb, score: combined };
    })
    .sort((a, b) => b.score - a.score);

  const matchedPlaybooks = scoredPlaybooks
    .filter((s) => s.score > 0.08)
    .slice(0, topPlaybooks)
    .map((s) => s.item);

  // Score transcript chunks with hybrid vector + lexical fusion
  const scoredChunks = allChunks
    .map((chk) => {
      const videoTitle = videoMap.get(chk.videoId)?.title ?? "Creator Video";
      const lex = lexicalScore(queryTokens, `${videoTitle} ${chk.content}`);
      let vec = pgChunkScore.get(chk.id) ?? 0;
      if (!pgVector && queryEmbedding && chk.embedding) {
        vec = Math.max(0, cosineSimilarity(queryEmbedding, chk.embedding));
      }
      const combined = vec > 0 ? vec * 0.65 + lex * 0.35 : lex;
      return { item: { ...chk, videoTitle }, score: combined };
    })
    .sort((a, b) => b.score - a.score);

  const matchedChunks = scoredChunks
    .filter((s) => s.score > 0.08)
    .slice(0, topChunks)
    .map((s) => s.item);

  // Build deduplicated clickable video timestamp citations
  const citations: VideoCitation[] = [];
  const seenKey = new Set<string>();

  for (const pb of matchedPlaybooks) {
    if (!pb.videoId) continue;
    const video = videoMap.get(pb.videoId);
    if (!video) continue;
    const key = `${video.id}:${pb.startSeconds}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);

    citations.push({
      id: `cit_${pb.id}`,
      videoId: video.id,
      videoTitle: video.title,
      sourceUrl: video.sourceUrl,
      timestampUrl: buildVideoTimestampUrl(video.sourceUrl, pb.startSeconds),
      startSeconds: pb.startSeconds,
      endSeconds: pb.endSeconds,
      timestampLabel: formatTimestamp(pb.startSeconds),
      excerpt: pb.exampleQuote || pb.summary,
      playbookTitle: pb.title,
      category: pb.category,
    });
  }

  for (const chk of matchedChunks) {
    const video = videoMap.get(chk.videoId);
    if (!video) continue;
    const key = `${video.id}:${chk.startSeconds}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);

    citations.push({
      id: `cit_${chk.id}`,
      videoId: video.id,
      videoTitle: video.title,
      sourceUrl: video.sourceUrl,
      timestampUrl: buildVideoTimestampUrl(video.sourceUrl, chk.startSeconds),
      startSeconds: chk.startSeconds,
      endSeconds: chk.endSeconds,
      timestampLabel: formatTimestamp(chk.startSeconds),
      excerpt: chk.content.slice(0, 180) + (chk.content.length > 180 ? "..." : ""),
    });
  }

  return {
    playbooks: matchedPlaybooks,
    chunks: matchedChunks,
    citations: citations.slice(0, 4),
  };
}

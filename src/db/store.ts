import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "./index";
import {
  creators,
  videos,
  transcriptChunks,
  playbooks,
  businessProfiles,
  chatQueries,
  type PlaybookCategory,
} from "./schema";
import {
  DEFAULT_CREATOR_ID,
  SEED_CHUNKS,
  SEED_CREATOR,
  SEED_PLAYBOOKS,
  SEED_VIDEOS,
  type BusinessProfileRecord,
  type CreatorRecord,
  type PlaybookRecord,
  type TranscriptChunkRecord,
  type VideoRecord,
} from "./demo-data";
import { loadLocalTranscripts } from "./local-transcripts";

interface MemoryStore {
  creators: Map<string, CreatorRecord>;
  videos: VideoRecord[];
  chunks: TranscriptChunkRecord[];
  playbooks: PlaybookRecord[];
  profiles: Map<string, BusinessProfileRecord>;
  queries: Array<{ id: string; creatorId: string; sessionKey: string; question: string; createdAt: string }>;
}

const globalForStore = globalThis as unknown as { __mindframeMemoryStore?: MemoryStore };

function getMemoryStore(): MemoryStore {
  if (!globalForStore.__mindframeMemoryStore) {
    const local = loadLocalTranscripts();
    const useLocal = local.videos.length > 0;
    globalForStore.__mindframeMemoryStore = {
      creators: new Map([[SEED_CREATOR.id, structuredClone(SEED_CREATOR)]]),
      videos: useLocal ? local.videos : structuredClone(SEED_VIDEOS),
      chunks: useLocal ? local.chunks : structuredClone(SEED_CHUNKS),
      playbooks: useLocal && local.playbooks.length > 0 ? local.playbooks : structuredClone(SEED_PLAYBOOKS),
      profiles: new Map(),
      queries: [],
    };
  }
  return globalForStore.__mindframeMemoryStore;
}

export function getStorageMode(): "postgres" | "memory" {
  return isDatabaseConfigured() ? "postgres" : "memory";
}

export async function getCreator(creatorId = DEFAULT_CREATOR_ID): Promise<CreatorRecord> {
  const db = getDb();
  if (db) {
    const rows = await db.select().from(creators).where(eq(creators.id, creatorId)).limit(1);
    if (rows[0]) {
      return {
        id: rows[0].id,
        handle: rows[0].handle,
        name: rows[0].name,
        tagline: rows[0].tagline,
        bio: rows[0].bio,
        tone: rows[0].tone,
        personaPrompt: rows[0].personaPrompt,
        signaturePhrases: rows[0].signaturePhrases ?? [],
        guardrails: rows[0].guardrails ?? [],
        upsellCta: rows[0].upsellCta ?? null,
      };
    }
  }

  const mem = getMemoryStore();
  return mem.creators.get(creatorId) ?? SEED_CREATOR;
}

export async function updateCreatorPersona(
  creatorId: string,
  patch: Partial<Pick<CreatorRecord, "name" | "tagline" | "tone" | "personaPrompt" | "signaturePhrases" | "guardrails" | "upsellCta">>
): Promise<CreatorRecord> {
  const db = getDb();
  if (db) {
    await db
      .update(creators)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(eq(creators.id, creatorId));
    return getCreator(creatorId);
  }

  const mem = getMemoryStore();
  const current = mem.creators.get(creatorId) ?? structuredClone(SEED_CREATOR);
  const updated: CreatorRecord = { ...current, ...patch };
  mem.creators.set(creatorId, updated);
  return updated;
}

export async function listVideos(creatorId = DEFAULT_CREATOR_ID): Promise<VideoRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(videos)
      .where(eq(videos.creatorId, creatorId))
      .orderBy(desc(videos.createdAt));

    return rows.map((r) => ({
      id: r.id,
      creatorId: r.creatorId,
      title: r.title,
      sourceType: r.sourceType,
      sourceUrl: r.sourceUrl,
      durationSeconds: r.durationSeconds,
      status: r.status,
      rawTranscript: r.rawTranscript,
      summary: r.summary,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  return getMemoryStore()
    .videos.filter((v) => v.creatorId === creatorId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listPlaybooks(
  creatorId = DEFAULT_CREATOR_ID,
  options?: { approvedOnly?: boolean }
): Promise<PlaybookRecord[]> {
  const db = getDb();
  if (db) {
    const whereClause = options?.approvedOnly
      ? and(eq(playbooks.creatorId, creatorId), eq(playbooks.approved, true))
      : eq(playbooks.creatorId, creatorId);

    const rows = await db
      .select()
      .from(playbooks)
      .where(whereClause)
      .orderBy(desc(playbooks.createdAt));

    return rows.map((r) => ({
      id: r.id,
      creatorId: r.creatorId,
      videoId: r.videoId,
      category: r.category,
      title: r.title,
      summary: r.summary,
      steps: r.steps ?? [],
      triggerContext: r.triggerContext,
      exampleQuote: r.exampleQuote,
      startSeconds: r.startSeconds,
      endSeconds: r.endSeconds,
      approved: r.approved,
      embedding: r.embedding ?? null,
    }));
  }

  return getMemoryStore().playbooks.filter(
    (p) => p.creatorId === creatorId && (!options?.approvedOnly || p.approved)
  );
}

export async function listChunks(creatorId = DEFAULT_CREATOR_ID): Promise<TranscriptChunkRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(transcriptChunks)
      .where(eq(transcriptChunks.creatorId, creatorId));

    return rows.map((r) => ({
      id: r.id,
      creatorId: r.creatorId,
      videoId: r.videoId,
      chunkIndex: r.chunkIndex,
      startSeconds: r.startSeconds,
      endSeconds: r.endSeconds,
      content: r.content,
      embedding: r.embedding ?? null,
    }));
  }

  return getMemoryStore().chunks.filter((c) => c.creatorId === creatorId);
}

export async function saveIngestedVideo(params: {
  video: VideoRecord;
  chunks: TranscriptChunkRecord[];
  playbooks: PlaybookRecord[];
}): Promise<void> {
  const db = getDb();
  if (db) {
    await db.insert(videos).values({
      id: params.video.id,
      creatorId: params.video.creatorId,
      title: params.video.title,
      sourceType: params.video.sourceType,
      sourceUrl: params.video.sourceUrl,
      durationSeconds: params.video.durationSeconds,
      status: params.video.status,
      rawTranscript: params.video.rawTranscript,
      summary: params.video.summary,
    });

    if (params.chunks.length > 0) {
      await db.insert(transcriptChunks).values(
        params.chunks.map((c) => ({
          id: c.id,
          creatorId: c.creatorId,
          videoId: c.videoId,
          chunkIndex: c.chunkIndex,
          startSeconds: c.startSeconds,
          endSeconds: c.endSeconds,
          content: c.content,
          embedding: c.embedding,
        }))
      );
    }

    if (params.playbooks.length > 0) {
      await db.insert(playbooks).values(
        params.playbooks.map((p) => ({
          id: p.id,
          creatorId: p.creatorId,
          videoId: p.videoId,
          category: p.category,
          title: p.title,
          summary: p.summary,
          steps: p.steps,
          triggerContext: p.triggerContext,
          exampleQuote: p.exampleQuote,
          startSeconds: p.startSeconds,
          endSeconds: p.endSeconds,
          approved: p.approved,
          embedding: p.embedding,
        }))
      );
    }
    return;
  }

  const mem = getMemoryStore();
  mem.videos.unshift(params.video);
  mem.chunks.push(...params.chunks);
  mem.playbooks.unshift(...params.playbooks);
}

export async function updatePlaybook(
  creatorId: string,
  playbookId: string,
  patch: Partial<{
    approved: boolean;
    title: string;
    summary: string;
    steps: string[];
    category: PlaybookCategory;
    triggerContext: string;
    exampleQuote: string;
  }>
): Promise<PlaybookRecord | null> {
  const db = getDb();
  if (db) {
    const updated = await db
      .update(playbooks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(playbooks.id, playbookId), eq(playbooks.creatorId, creatorId)))
      .returning();

    if (!updated[0]) return null;
    const r = updated[0];
    return {
      id: r.id,
      creatorId: r.creatorId,
      videoId: r.videoId,
      category: r.category,
      title: r.title,
      summary: r.summary,
      steps: r.steps ?? [],
      triggerContext: r.triggerContext,
      exampleQuote: r.exampleQuote,
      startSeconds: r.startSeconds,
      endSeconds: r.endSeconds,
      approved: r.approved,
      embedding: r.embedding ?? null,
    };
  }

  const mem = getMemoryStore();
  const idx = mem.playbooks.findIndex((p) => p.id === playbookId && p.creatorId === creatorId);
  if (idx === -1) return null;
  mem.playbooks[idx] = { ...mem.playbooks[idx], ...patch };
  return mem.playbooks[idx];
}

export async function deletePlaybook(creatorId: string, playbookId: string): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(playbooks)
      .where(and(eq(playbooks.id, playbookId), eq(playbooks.creatorId, creatorId)))
      .returning({ id: playbooks.id });
    return deleted.length > 0;
  }

  const mem = getMemoryStore();
  const before = mem.playbooks.length;
  mem.playbooks = mem.playbooks.filter((p) => !(p.id === playbookId && p.creatorId === creatorId));
  return mem.playbooks.length < before;
}

export async function deleteVideo(creatorId: string, videoId: string): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(videos)
      .where(and(eq(videos.id, videoId), eq(videos.creatorId, creatorId)))
      .returning({ id: videos.id });
    return deleted.length > 0;
  }

  const mem = getMemoryStore();
  const before = mem.videos.length;
  mem.videos = mem.videos.filter((v) => !(v.id === videoId && v.creatorId === creatorId));
  mem.chunks = mem.chunks.filter((c) => !(c.videoId === videoId && c.creatorId === creatorId));
  mem.playbooks = mem.playbooks.filter((p) => !(p.videoId === videoId && p.creatorId === creatorId));
  return mem.videos.length < before;
}

export async function logChatQuery(
  creatorId: string,
  sessionKey: string,
  question: string
): Promise<void> {
  const id = `qry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const db = getDb();
  if (db) {
    await db.insert(chatQueries).values({
      id,
      creatorId,
      sessionKey,
      question,
    });
    return;
  }

  getMemoryStore().queries.unshift({
    id,
    creatorId,
    sessionKey,
    question,
    createdAt: new Date().toISOString(),
  });
}

export async function getRecentQueries(creatorId = DEFAULT_CREATOR_ID, limit = 10) {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(chatQueries)
      .where(eq(chatQueries.creatorId, creatorId))
      .orderBy(desc(chatQueries.createdAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  return getMemoryStore()
    .queries.filter((q) => q.creatorId === creatorId)
    .slice(0, limit)
    .map((q) => ({ id: q.id, question: q.question, createdAt: q.createdAt }));
}

export async function upsertBusinessProfile(
  creatorId: string,
  sessionKey: string,
  profile: BusinessProfileRecord
): Promise<void> {
  const db = getDb();
  if (db) {
    const existing = await db
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(eq(businessProfiles.creatorId, creatorId), eq(businessProfiles.sessionKey, sessionKey))
      )
      .limit(1);

    if (existing[0]) {
      await db
        .update(businessProfiles)
        .set({ ...profile, updatedAt: new Date() })
        .where(eq(businessProfiles.id, existing[0].id));
    } else {
      await db.insert(businessProfiles).values({
        id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        creatorId,
        sessionKey,
        ...profile,
      });
    }
    return;
  }

  getMemoryStore().profiles.set(`${creatorId}:${sessionKey}`, profile);
}

/**
 * Vector similarity search on pgvector when DATABASE_URL is configured and queryEmbedding is available.
 */
export async function vectorSearchPostgres(
  creatorId: string,
  queryEmbedding: number[],
  limit = 6
): Promise<{
  playbooks: Array<PlaybookRecord & { score: number }>;
  chunks: Array<TranscriptChunkRecord & { score: number }>;
} | null> {
  const db = getDb();
  if (!db) return null;

  const vectorLiteral = `[${queryEmbedding.join(",")}]`;

  const pbRows = await db
    .select({
      id: playbooks.id,
      creatorId: playbooks.creatorId,
      videoId: playbooks.videoId,
      category: playbooks.category,
      title: playbooks.title,
      summary: playbooks.summary,
      steps: playbooks.steps,
      triggerContext: playbooks.triggerContext,
      exampleQuote: playbooks.exampleQuote,
      startSeconds: playbooks.startSeconds,
      endSeconds: playbooks.endSeconds,
      approved: playbooks.approved,
      score: sql<number>`1 - (${playbooks.embedding} <=> ${vectorLiteral}::vector)`,
    })
    .from(playbooks)
    .where(
      and(
        eq(playbooks.creatorId, creatorId),
        eq(playbooks.approved, true),
        sql`${playbooks.embedding} IS NOT NULL`
      )
    )
    .orderBy(sql`${playbooks.embedding} <=> ${vectorLiteral}::vector`)
    .limit(limit);

  const chunkRows = await db
    .select({
      id: transcriptChunks.id,
      creatorId: transcriptChunks.creatorId,
      videoId: transcriptChunks.videoId,
      chunkIndex: transcriptChunks.chunkIndex,
      startSeconds: transcriptChunks.startSeconds,
      endSeconds: transcriptChunks.endSeconds,
      content: transcriptChunks.content,
      score: sql<number>`1 - (${transcriptChunks.embedding} <=> ${vectorLiteral}::vector)`,
    })
    .from(transcriptChunks)
    .where(
      and(eq(transcriptChunks.creatorId, creatorId), sql`${transcriptChunks.embedding} IS NOT NULL`)
    )
    .orderBy(sql`${transcriptChunks.embedding} <=> ${vectorLiteral}::vector`)
    .limit(limit);

  return {
    playbooks: pbRows.map((r) => ({ ...r, steps: r.steps ?? [], embedding: null })),
    chunks: chunkRows.map((r) => ({ ...r, embedding: null })),
  };
}

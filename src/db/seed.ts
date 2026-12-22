import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { creators, videos, transcriptChunks, playbooks } from "./schema";
import { SEED_CHUNKS, SEED_CREATOR, SEED_PLAYBOOKS, SEED_VIDEOS } from "./demo-data";

async function seed() {
  const db = getDb();
  if (!db) {
    console.error("DATABASE_URL is not set. Skipping Postgres seed.");
    process.exit(1);
  }

  console.log("Enabling pgvector extension...");
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);

  console.log("Seeding default creator:", SEED_CREATOR.name);
  await db
    .insert(creators)
    .values({
      id: SEED_CREATOR.id,
      handle: SEED_CREATOR.handle,
      name: SEED_CREATOR.name,
      tagline: SEED_CREATOR.tagline,
      bio: SEED_CREATOR.bio,
      tone: SEED_CREATOR.tone,
      personaPrompt: SEED_CREATOR.personaPrompt,
      signaturePhrases: SEED_CREATOR.signaturePhrases,
      guardrails: SEED_CREATOR.guardrails,
      upsellCta: SEED_CREATOR.upsellCta,
    })
    .onConflictDoNothing();

  for (const v of SEED_VIDEOS) {
    await db
      .insert(videos)
      .values({
        id: v.id,
        creatorId: v.creatorId,
        title: v.title,
        sourceType: v.sourceType,
        sourceUrl: v.sourceUrl,
        durationSeconds: v.durationSeconds,
        status: v.status,
        rawTranscript: v.rawTranscript,
        summary: v.summary,
      })
      .onConflictDoNothing();
  }

  for (const c of SEED_CHUNKS) {
    await db
      .insert(transcriptChunks)
      .values({
        id: c.id,
        creatorId: c.creatorId,
        videoId: c.videoId,
        chunkIndex: c.chunkIndex,
        startSeconds: c.startSeconds,
        endSeconds: c.endSeconds,
        content: c.content,
        embedding: c.embedding,
      })
      .onConflictDoNothing();
  }

  for (const p of SEED_PLAYBOOKS) {
    await db
      .insert(playbooks)
      .values({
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
      })
      .onConflictDoNothing();
  }

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  vector,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<"audience" | "creator">().notNull().default("audience"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const creators = pgTable("creators", {
  id: text("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull(),
  bio: text("bio").notNull(),
  tone: text("tone").notNull().default("direct, tactical, no-BS"),
  personaPrompt: text("persona_prompt").notNull(),
  signaturePhrases: jsonb("signature_phrases").$type<string[]>().notNull().default([]),
  guardrails: jsonb("guardrails").$type<string[]>().notNull().default([]),
  upsellCta: jsonb("upsell_cta")
    .$type<{ label: string; url: string; triggerHint: string } | null>()
    .default(null),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const videos = pgTable(
  "videos",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sourceType: text("source_type").$type<"upload" | "youtube" | "transcript">().notNull(),
    sourceUrl: text("source_url"),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    status: text("status").$type<"processing" | "ready" | "failed">().notNull().default("ready"),
    rawTranscript: text("raw_transcript").notNull(),
    summary: text("summary").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("videos_creator_idx").on(table.creatorId)]
);

export const transcriptChunks = pgTable(
  "transcript_chunks",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id, { onDelete: "cascade" }),
    videoId: text("video_id")
      .notNull()
      .references(() => videos.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    startSeconds: integer("start_seconds").notNull().default(0),
    endSeconds: integer("end_seconds").notNull().default(0),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 768 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("chunks_creator_idx").on(table.creatorId),
    index("chunks_video_idx").on(table.videoId),
    index("chunks_embedding_hnsw_idx").using("hnsw", table.embedding.op("vector_cosine_ops")),
  ]
);

export type PlaybookCategory =
  | "framework"
  | "objection_handler"
  | "case_study"
  | "voice_signal";

export const playbooks = pgTable(
  "playbooks",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id, { onDelete: "cascade" }),
    videoId: text("video_id").references(() => videos.id, { onDelete: "set null" }),
    category: text("category").$type<PlaybookCategory>().notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    steps: jsonb("steps").$type<string[]>().notNull().default([]),
    triggerContext: text("trigger_context").notNull().default(""),
    exampleQuote: text("example_quote").notNull().default(""),
    startSeconds: integer("start_seconds").notNull().default(0),
    endSeconds: integer("end_seconds").notNull().default(0),
    approved: boolean("approved").notNull().default(true),
    embedding: vector("embedding", { dimensions: 768 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("playbooks_creator_idx").on(table.creatorId),
    index("playbooks_approved_idx").on(table.creatorId, table.approved),
    index("playbooks_embedding_hnsw_idx").using("hnsw", table.embedding.op("vector_cosine_ops")),
  ]
);

export const businessProfiles = pgTable(
  "business_profiles",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id, { onDelete: "cascade" }),
    sessionKey: text("session_key").notNull(),
    businessType: text("business_type").notNull().default(""),
    targetAudience: text("target_audience").notNull().default(""),
    monthlyBudget: text("monthly_budget").notNull().default(""),
    stage: text("stage").notNull().default(""),
    primaryGoal: text("primary_goal").notNull().default(""),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("profiles_creator_session_idx").on(table.creatorId, table.sessionKey)]
);

export const chatQueries = pgTable(
  "chat_queries",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id, { onDelete: "cascade" }),
    sessionKey: text("session_key").notNull(),
    question: text("question").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("queries_creator_idx").on(table.creatorId)]
);

-- Enable pgvector extension for semantic embeddings
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'audience',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  bio TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'direct, tactical, no-BS',
  persona_prompt TEXT NOT NULL,
  signature_phrases JSONB NOT NULL DEFAULT '[]'::jsonb,
  guardrails JSONB NOT NULL DEFAULT '[]'::jsonb,
  upsell_cta JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_url TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ready',
  raw_transcript TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS videos_creator_idx ON videos(creator_id);

CREATE TABLE IF NOT EXISTS transcript_chunks (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  start_seconds INTEGER NOT NULL DEFAULT 0,
  end_seconds INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  embedding VECTOR(768),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chunks_creator_idx ON transcript_chunks(creator_id);
CREATE INDEX IF NOT EXISTS chunks_video_idx ON transcript_chunks(video_id);
CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw_idx
  ON transcript_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS playbooks (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  trigger_context TEXT NOT NULL DEFAULT '',
  example_quote TEXT NOT NULL DEFAULT '',
  start_seconds INTEGER NOT NULL DEFAULT 0,
  end_seconds INTEGER NOT NULL DEFAULT 0,
  approved BOOLEAN NOT NULL DEFAULT TRUE,
  embedding VECTOR(768),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS playbooks_creator_idx ON playbooks(creator_id);
CREATE INDEX IF NOT EXISTS playbooks_approved_idx ON playbooks(creator_id, approved);
CREATE INDEX IF NOT EXISTS playbooks_embedding_hnsw_idx
  ON playbooks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS business_profiles (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  session_key TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  monthly_budget TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT '',
  primary_goal TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS profiles_creator_session_idx
  ON business_profiles(creator_id, session_key);

CREATE TABLE IF NOT EXISTS chat_queries (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  session_key TEXT NOT NULL,
  question TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS queries_creator_idx ON chat_queries(creator_id);

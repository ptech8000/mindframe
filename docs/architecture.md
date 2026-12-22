# Creator-Branded Business AI Coach — Architecture & Build Plan

A platform that lets business, sales, and marketing creators (e.g., TikTok, YouTube, Instagram, podcast hosts) turn their video libraries into an interactive, monetizable **AI Business Coach** trained on their frameworks, voice, and real-world playbooks.

## Phase 1 MVP Scope (Implemented)

1. **Video-to-Knowledge Pipeline** (`/api/ingest`)
   - Accepts video file uploads (multimodal Gemini ingestion), YouTube URLs, or raw timestamped transcripts.
   - 4-stage distillation: Ingestion -> Structured Knowledge Extraction (Frameworks, Objection Handlers, Case Studies, Voice Signals) -> Timestamped Chunking & Embeddings -> Creator-scoped persistence.
2. **Multi-Tenant PostgreSQL + pgvector Schema** (`src/db/schema.ts`)
   - Tables: `creators`, `videos`, `transcript_chunks` (with `vector(768)` + HNSW index), `playbooks` (with approval workflow & `vector(768)`), `business_profiles`, `chat_sessions`.
   - Strict `creator_id` scoping on all queries, plus an automatic in-memory seeded fallback when `DATABASE_URL` is not configured.
3. **Hybrid Retrieval + Streaming AI Coach** (`/api/chat`)
   - Combines pgvector cosine similarity + keyword/full-text scoring across approved playbooks and timestamped transcript chunks.
   - Injects creator persona, boundaries/guardrails, and the user's Business Profile memory into the system prompt.
   - Streams responses via Vercel AI SDK with clickable video timestamp citations.
4. **Audience Coach UI & Creator Admin Dashboard**
   - `/` — Interactive AI Business Coach with Business Profile sidebar, suggested coaching prompts, streaming answers, and clickable video timestamp citation cards.
   - `/admin` — Creator Admin & Brain Inspector: ingest new videos/URLs/transcripts, inspect/approve/reject/delete extracted playbooks, and tune creator persona & boundaries.

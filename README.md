# Mindframe — Creator-Branded Business AI Coach (Phase 1 MVP)

Turn a business, sales, or marketing creator's video library into an interactive **AI Business Coach** trained on their frameworks, voice, and real-world playbooks — with clickable video timestamp citations.

## What's Included in Phase 1

- **Video-to-Knowledge Distillation Pipeline** (`POST /api/ingest`)
  - Supports **video/audio uploads** (native Gemini multimodal transcription + visual notes), **YouTube URLs + transcripts**, or **timestamped transcripts**.
  - Extracts structured playbooks (`framework`, `objection_handler`, `case_study`, `voice_signal`), timestamped transcript chunks, and 768-dim embeddings.
- **Multi-Tenant PostgreSQL + `pgvector` Schema** (`src/db/schema.ts`, `drizzle/0000_init.sql`)
  - Strict `creator_id` scoping across `creators`, `videos`, `transcript_chunks`, `playbooks`, `business_profiles`, and `chat_queries`, with HNSW cosine indexes.
  - Automatically falls back to a pre-seeded in-memory demo store when `DATABASE_URL` is not set.
- **Hybrid Retrieval + Streaming AI Coach** (`POST /api/chat`)
  - Combines `pgvector` semantic similarity with lexical matching over approved playbooks and timestamped transcript excerpts.
  - Streams responses via **Vercel AI SDK** (`ai` v7 + `@ai-sdk/google` + `@ai-sdk/react`) alongside clickable **Video Timestamp Citation Cards**.
- **Audience Coach UI (`/`) & Creator Studio (`/admin`)**
  - `/` — Grounded chat interface with **Your Business Profile** memory sidebar and clickable `@MM:SS` video citations.
  - `/admin` — Video ingestion, **Brain Inspector** (approve/pause/delete playbooks), video library, audience question feed, and persona/guardrails editor.

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the AI Coach and [http://localhost:3000/admin](http://localhost:3000/admin) for the Creator Studio.

> **Zero-config demo mode:** Without `.env.local`, Mindframe runs immediately with a pre-seeded creator (**Alex Mercer**), 3 sample videos, and 4 approved playbooks.

## Connect Gemini & PostgreSQL (`pgvector`)

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Set `GOOGLE_GENERATIVE_AI_API_KEY` for live Gemini 2.5 Flash chat, multimodal video ingestion, and `text-embedding-004` embeddings.
3. Set `DATABASE_URL` to a PostgreSQL database with `pgvector` enabled (e.g., Neon or Supabase), then push the schema and seed:
   ```bash
   npm run db:push
   npm run db:seed
   ```

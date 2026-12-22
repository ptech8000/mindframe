"use client";

import { useState } from "react";
import {
  Brain,
  Check,
  Database,
  Film,
  Loader2,
  MessageSquare,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CreatorRecord, PlaybookRecord, VideoRecord } from "@/db/demo-data";
import { formatTimestamp } from "@/lib/format";

interface AdminOverviewData {
  creator: CreatorRecord;
  videos: VideoRecord[];
  playbooks: PlaybookRecord[];
  recentQueries: Array<{ id: string; question: string; createdAt: string }>;
  status: {
    storageMode: "postgres" | "memory";
    geminiConfigured: boolean;
  };
}

const SAMPLE_TRANSCRIPT = `[00:00] Most agency owners waste 45 minutes on unqualified discovery calls because they don't qualify before booking.
[00:32] Here is the 2-Minute Pre-Call Filter we use to cut bad calls by 60%.
[01:05] Question 1: "What is the exact revenue target or bottleneck you want solved in the next 90 days?"
[01:48] Question 2: "Do you have at least $3,000/month allocated if the ROI math makes sense?"
[02:30] If they dodge both questions, send them a free resource instead of giving up your calendar. Protect your selling hours.`;

const CATEGORY_BADGES: Record<string, string> = {
  framework: "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30",
  objection_handler: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  case_study: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  voice_signal: "bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-500/30",
};

export function AdminStudio({ initialData }: { initialData: AdminOverviewData }) {
  const [data, setData] = useState<AdminOverviewData>(initialData);
  const [activeTab, setActiveTab] = useState<"ingest" | "brain" | "videos" | "persona">("ingest");

  // Ingestion form state
  const [title, setTitle] = useState("");
  const [sourceType, setSourceType] = useState<"transcript" | "youtube" | "upload">("transcript");
  const [sourceUrl, setSourceUrl] = useState("");
  const [transcript, setTranscript] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null);

  // Persona form state
  const [personaTone, setPersonaTone] = useState(initialData.creator.tone);
  const [personaPrompt, setPersonaPrompt] = useState(initialData.creator.personaPrompt);
  const [phrasesText, setPhrasesText] = useState(initialData.creator.signaturePhrases.join("\n"));
  const [guardrailsText, setGuardrailsText] = useState(initialData.creator.guardrails.join("\n"));
  const [savingPersona, setSavingPersona] = useState(false);
  const [personaSaved, setPersonaSaved] = useState(false);

  const refreshOverview = async () => {
    const res = await fetch(`/api/admin/overview?creatorId=${encodeURIComponent(data.creator.id)}`);
    if (res.ok) {
      const next = (await res.json()) as AdminOverviewData;
      setData(next);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngesting(true);
    setIngestFeedback(null);

    try {
      let res: Response;
      if (sourceType === "upload" && file) {
        const formData = new FormData();
        formData.append("creatorId", data.creator.id);
        formData.append("title", title || file.name);
        formData.append("sourceType", "upload");
        formData.append("file", file);
        if (transcript.trim()) formData.append("transcript", transcript.trim());
        res = await fetch("/api/ingest", { method: "POST", body: formData });
      } else {
        res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            creatorId: data.creator.id,
            title,
            sourceType,
            sourceUrl: sourceUrl || null,
            transcript,
          }),
        });
      }

      const payload = (await res.json()) as {
        ok?: boolean;
        error?: string;
        chunkCount?: number;
        playbooks?: PlaybookRecord[];
        usedGemini?: boolean;
      };

      if (!res.ok) {
        throw new Error(payload.error || "Ingestion failed");
      }

      setIngestFeedback(
        `Ingested "${title || file?.name}" — created ${payload.chunkCount ?? 0} timestamped chunks and distilled ${payload.playbooks?.length ?? 0} playbook(s)${payload.usedGemini ? " with Gemini" : " (local fallback)"}.`
      );
      setTitle("");
      setSourceUrl("");
      setTranscript("");
      setFile(null);
      await refreshOverview();
    } catch (err) {
      setIngestFeedback(err instanceof Error ? err.message : "Failed to ingest content.");
    } finally {
      setIngesting(false);
    }
  };

  const handleToggleApprove = async (playbook: PlaybookRecord) => {
    const res = await fetch(`/api/admin/playbooks/${playbook.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creatorId: data.creator.id,
        approved: !playbook.approved,
      }),
    });
    if (res.ok) {
      await refreshOverview();
    }
  };

  const handleDeletePlaybook = async (playbookId: string) => {
    const res = await fetch(
      `/api/admin/playbooks/${playbookId}?creatorId=${encodeURIComponent(data.creator.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await refreshOverview();
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    const res = await fetch(
      `/api/admin/videos/${videoId}?creatorId=${encodeURIComponent(data.creator.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await refreshOverview();
    }
  };

  const handleSavePersona = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPersona(true);
    setPersonaSaved(false);
    try {
      const res = await fetch("/api/admin/overview", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: data.creator.id,
          tone: personaTone,
          personaPrompt,
          signaturePhrases: phrasesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          guardrails: guardrailsText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      if (res.ok) {
        await refreshOverview();
        setPersonaSaved(true);
        setTimeout(() => setPersonaSaved(false), 2500);
      }
    } finally {
      setSavingPersona(false);
    }
  };

  const approvedCount = data.playbooks.filter((p) => p.approved).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header & KPI Strip */}
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Creator Studio — {data.creator.name}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Ingest videos, inspect distilled frameworks, and control your AI Coach&apos;s persona.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-300">
            <Database className="h-3.5 w-3.5 text-indigo-400" />
            {data.status.storageMode === "postgres" ? "PostgreSQL + pgvector" : "Local Demo Store"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            {data.status.geminiConfigured ? "Gemini 2.5 Flash Active" : "Demo Distillation Mode"}
          </span>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="text-xs text-zinc-400">Ingested Videos</div>
          <div className="mt-1 text-2xl font-semibold text-white">{data.videos.length}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="text-xs text-zinc-400">Approved Playbooks</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-400">
            {approvedCount} <span className="text-sm font-normal text-zinc-500">/ {data.playbooks.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="text-xs text-zinc-400">Audience Questions Logged</div>
          <div className="mt-1 text-2xl font-semibold text-indigo-400">
            {data.recentQueries.length}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { id: "ingest", label: "Ingest Video", icon: Upload },
          { id: "brain", label: `Brain Inspector (${data.playbooks.length})`, icon: Brain },
          { id: "videos", label: `Videos & Insights (${data.videos.length})`, icon: Film },
          { id: "persona", label: "Persona & Guardrails", icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                active
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Ingest Content */}
      {activeTab === "ingest" && (
        <form
          onSubmit={handleIngest}
          className="mt-6 space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Video-to-Knowledge Ingestion</h2>
              <p className="text-xs text-zinc-400">
                Upload a video/audio file for native Gemini multimodal transcription, or paste a
                YouTube link + timestamped transcript to distill playbooks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTitle("The 2-Minute Pre-Call Filter to Cut Unqualified Calls");
                setSourceType("youtube");
                setSourceUrl("https://www.youtube.com/watch?v=example-prefilter");
                setTranscript(SAMPLE_TRANSCRIPT);
              }}
              className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
            >
              Load Sample Transcript
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Video Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., How to Close $5k Retainers Without Paid Ads"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Source Type</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="transcript">Timestamped Transcript / Voice Memo</option>
                <option value="youtube">YouTube Video + Transcript</option>
                <option value="upload">Video / Audio File Upload (Gemini Multimodal)</option>
              </select>
            </div>
          </div>

          {sourceType === "youtube" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                YouTube URL (used for clickable @MM:SS citations)
              </label>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {sourceType === "upload" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Video or Audio File (MP4, MOV, MP3, WAV)
              </label>
              <input
                type="file"
                accept="video/*,audio/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-3 py-3 text-xs text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Timestamped Transcript {sourceType === "upload" ? "(Optional override)" : "(Required)"}
            </label>
            <textarea
              rows={7}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="[00:00] Paste your timestamped transcript here..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {ingestFeedback && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs text-indigo-200">
              {ingestFeedback}
            </div>
          )}

          <button
            type="submit"
            disabled={ingesting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {ingesting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running 4-Stage Distillation Pipeline...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Ingest &amp; Distill Playbooks
              </>
            )}
          </button>
        </form>
      )}

      {/* TAB 2: Brain Inspector */}
      {activeTab === "brain" && (
        <div className="mt-6 space-y-3">
          {data.playbooks.map((pb) => (
            <div
              key={pb.id}
              className={`rounded-2xl border p-5 transition ${
                pb.approved
                  ? "border-zinc-800 bg-zinc-900/40"
                  : "border-zinc-800/60 bg-zinc-950/60 opacity-70"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ${
                        CATEGORY_BADGES[pb.category] || "bg-zinc-800 text-zinc-300 ring-zinc-700"
                      }`}
                    >
                      {pb.category.replace("_", " ")}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      @{formatTimestamp(pb.startSeconds)}–{formatTimestamp(pb.endSeconds)}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        pb.approved
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {pb.approved ? "Active in Coach" : "Paused"}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-white">{pb.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{pb.summary}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleApprove(pb)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      pb.approved
                        ? "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                        : "bg-emerald-600 text-white hover:bg-emerald-500"
                    }`}
                  >
                    {pb.approved ? (
                      <>
                        <X className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePlaybook(pb.id)}
                    className="inline-flex items-center rounded-lg bg-zinc-900 p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                    title="Delete playbook"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {pb.steps.length > 0 && (
                <ol className="mt-3 space-y-1.5 border-t border-zinc-800/80 pt-3 text-xs text-zinc-300">
                  {pb.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="font-semibold text-indigo-400">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}

              {pb.exampleQuote && (
                <p className="mt-3 rounded-lg bg-zinc-950/80 px-3 py-2 text-xs italic text-zinc-400">
                  &ldquo;{pb.exampleQuote}&rdquo;
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Videos & Audience Insights */}
      {activeTab === "videos" && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Ingested Video Library</h2>
            {data.videos.map((v) => (
              <div
                key={v.id}
                className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{v.title}</h3>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                      <span className="uppercase">{v.sourceType}</span>
                      <span>•</span>
                      <span>{formatTimestamp(v.durationSeconds)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteVideo(v.id)}
                    className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-400"
                    title="Delete video and associated chunks/playbooks"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">{v.summary}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-white">
              <MessageSquare className="h-4 w-4 text-indigo-400" />
              Recent Audience Questions
            </h2>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              {data.recentQueries.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No follower questions logged yet. Ask a question in the AI Coach tab to see
                  audience insights appear here.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {data.recentQueries.map((q) => (
                    <li
                      key={q.id}
                      className="border-b border-zinc-800/70 pb-2 text-xs text-zinc-300 last:border-b-0 last:pb-0"
                    >
                      &ldquo;{q.question}&rdquo;
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Persona & Guardrails */}
      {activeTab === "persona" && (
        <form
          onSubmit={handleSavePersona}
          className="mt-6 space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Creator Persona &amp; Boundaries</h2>
            {personaSaved && (
              <span className="text-xs font-medium text-emerald-400">Saved to creator profile</span>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Tone</label>
            <input
              value={personaTone}
              onChange={(e) => setPersonaTone(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              System Persona Prompt
            </label>
            <textarea
              rows={4}
              value={personaPrompt}
              onChange={(e) => setPersonaPrompt(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Signature Phrases (one per line)
              </label>
              <textarea
                rows={4}
                value={phrasesText}
                onChange={(e) => setPhrasesText(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Guardrails &amp; Boundaries (one per line)
              </label>
              <textarea
                rows={4}
                value={guardrailsText}
                onChange={(e) => setGuardrailsText(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPersona}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {savingPersona ? "Saving..." : "Save Persona & Guardrails"}
          </button>
        </form>
      )}
    </div>
  );
}

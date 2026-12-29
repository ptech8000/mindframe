"use client";

import { useMemo, useState } from "react";
import {
  Brain,
  Check,
  Database,
  Film,
  Loader2,
  MessageSquare,
  Search,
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
  framework: "bg-amber-400/12 text-amber-300 border-amber-400/25",
  objection_handler: "bg-orange-500/12 text-orange-300 border-orange-500/25",
  case_study: "bg-emerald-500/12 text-emerald-300 border-emerald-500/25",
  voice_signal: "bg-violet-500/12 text-violet-300 border-violet-500/25",
};

export function AdminStudio({ initialData }: { initialData: AdminOverviewData }) {
  const [data, setData] = useState<AdminOverviewData>(initialData);
  const [activeTab, setActiveTab] = useState<"brain" | "ingest" | "videos" | "persona">("brain");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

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

  const filteredPlaybooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.playbooks.filter((pb) => {
      if (categoryFilter !== "all" && pb.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        pb.title.toLowerCase().includes(q) ||
        pb.summary.toLowerCase().includes(q) ||
        pb.exampleQuote.toLowerCase().includes(q)
      );
    });
  }, [data.playbooks, searchQuery, categoryFilter]);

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
        `Ingested "${title || file?.name}" — created ${payload.chunkCount ?? 0} timestamped chunks and distilled ${payload.playbooks?.length ?? 0} playbook(s).`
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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-1 text-[11px] font-medium text-emerald-300">
            Creator Control Room
          </div>
          <h1 className="font-editorial mt-3 text-4xl tracking-tight text-white">
            {data.creator.name} Studio
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Inspect distilled playbooks, ingest new videos, and tune persona boundaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-zinc-300">
            <Database className="h-3.5 w-3.5 text-amber-400" />
            {data.status.storageMode === "postgres" ? "PostgreSQL + pgvector" : "Local 140-Source Store"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            {data.status.geminiConfigured ? "Gemini 2.5 Flash" : "Local victor-coach"}
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
          <div className="text-xs font-medium text-zinc-400">Ingested Sources</div>
          <div className="mt-1.5 text-3xl font-semibold tracking-tight text-white">
            {data.videos.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">YouTube, TikTok &amp; web profiles</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
          <div className="text-xs font-medium text-zinc-400">Active Playbooks</div>
          <div className="mt-1.5 text-3xl font-semibold tracking-tight text-emerald-400">
            {approvedCount}{" "}
            <span className="text-sm font-normal text-zinc-500">/ {data.playbooks.length}</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Approved for live AI coaching</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
          <div className="text-xs font-medium text-zinc-400">Audience Questions Logged</div>
          <div className="mt-1.5 text-3xl font-semibold tracking-tight text-amber-300">
            {data.recentQueries.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Live demand &amp; content ideas</div>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="mt-7 flex flex-wrap gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-1.5">
        {[
          { id: "brain", label: `Brain Inspector (${data.playbooks.length})`, icon: Brain },
          { id: "ingest", label: "Ingest Content", icon: Upload },
          { id: "videos", label: `Library & Insights (${data.videos.length})`, icon: Film },
          { id: "persona", label: "Persona & Guardrails", icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium transition ${
                active
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB: Brain Inspector (Searchable + Filterable) */}
      {activeTab === "brain" && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search playbooks, frameworks, or quotes..."
                className="w-full rounded-full border border-white/[0.09] bg-white/[0.03] py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: "All" },
                { id: "framework", label: "Frameworks" },
                { id: "objection_handler", label: "Objections" },
                { id: "case_study", label: "Case Studies" },
                { id: "voice_signal", label: "Voice" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                    categoryFilter === cat.id
                      ? "bg-amber-400 text-zinc-950"
                      : "border border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-white"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredPlaybooks.slice(0, 40).map((pb) => (
              <div
                key={pb.id}
                className={`rounded-2xl border p-5 transition ${
                  pb.approved
                    ? "border-white/[0.08] bg-white/[0.025]"
                    : "border-white/[0.05] bg-zinc-950/60 opacity-60"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          CATEGORY_BADGES[pb.category] || "border-zinc-700 bg-zinc-800 text-zinc-300"
                        }`}
                      >
                        {pb.category.replace("_", " ")}
                      </span>
                      <span className="font-mono-code text-[11px] text-zinc-500">
                        @{formatTimestamp(pb.startSeconds)}–{formatTimestamp(pb.endSeconds)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          pb.approved
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {pb.approved ? "Active" : "Paused"}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-white">{pb.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{pb.summary}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleApprove(pb)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        pb.approved
                          ? "border border-white/[0.09] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]"
                          : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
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
                      className="inline-flex items-center rounded-full border border-white/[0.07] p-2 text-zinc-500 transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400"
                      title="Delete playbook"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {pb.steps.length > 0 && (
                  <ol className="mt-3.5 space-y-1.5 border-t border-white/[0.06] pt-3.5 text-xs leading-relaxed text-zinc-300">
                    {pb.steps.map((step, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="font-mono-code font-semibold text-amber-400">
                          {idx + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
            {filteredPlaybooks.length > 40 && (
              <p className="py-2 text-center text-xs text-zinc-500">
                Showing 40 of {filteredPlaybooks.length} matching playbooks — use the search bar to
                narrow results.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB: Ingest Content */}
      {activeTab === "ingest" && (
        <form
          onSubmit={handleIngest}
          className="mt-6 space-y-4 rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Video-to-Knowledge Ingestion</h2>
              <p className="text-xs text-zinc-400">
                Upload a video/audio file or paste a YouTube URL + timestamped transcript to distill
                new playbooks instantly.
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
              className="rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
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
                className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Source Type</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
                className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400/50 focus:outline-none"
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
                className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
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
                className="w-full rounded-xl border border-dashed border-white/[0.16] bg-zinc-950/80 px-3.5 py-3 text-xs text-zinc-300 file:mr-3 file:rounded-full file:border-0 file:bg-white file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-zinc-950"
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
              className="font-mono-code w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 p-3.5 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
            />
          </div>

          {ingestFeedback && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-xs text-emerald-200">
              {ingestFeedback}
            </div>
          )}

          <button
            type="submit"
            disabled={ingesting}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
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

      {/* TAB: Library & Insights */}
      {activeTab === "videos" && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-white">
              Ingested Sources ({data.videos.length})
            </h2>
            {data.videos.slice(0, 50).map((v) => (
              <div
                key={v.id}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{v.title}</h3>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                      <span className="uppercase">{v.sourceType}</span>
                      <span>•</span>
                      <span className="font-mono-code">{formatTimestamp(v.durationSeconds)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteVideo(v.id)}
                    className="rounded-full p-1.5 text-zinc-500 transition hover:bg-red-500/15 hover:text-red-400"
                    title="Delete source"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                  {v.summary}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-white">
              <MessageSquare className="h-4 w-4 text-amber-400" />
              Recent Audience Questions
            </h2>
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
              {data.recentQueries.length === 0 ? (
                <p className="text-xs leading-relaxed text-zinc-500">
                  No follower questions logged yet. Ask a question in the Coach tab to see audience
                  demand appear here.
                </p>
              ) : (
                <ul className="space-y-3">
                  {data.recentQueries.map((q) => (
                    <li
                      key={q.id}
                      className="border-b border-white/[0.06] pb-2.5 text-xs text-zinc-300 last:border-b-0 last:pb-0"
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

      {/* TAB: Persona & Guardrails */}
      {activeTab === "persona" && (
        <form
          onSubmit={handleSavePersona}
          className="mt-6 space-y-4 rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6"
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
              className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400/50 focus:outline-none"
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
              className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 p-3.5 text-xs leading-relaxed text-zinc-100 focus:border-amber-400/50 focus:outline-none"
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
                className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 p-3.5 text-xs leading-relaxed text-zinc-100 focus:border-amber-400/50 focus:outline-none"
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
                className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 p-3.5 text-xs leading-relaxed text-zinc-100 focus:border-amber-400/50 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPersona}
            className="rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            {savingPersona ? "Saving..." : "Save Persona & Guardrails"}
          </button>
        </form>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowUp,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  PlayCircle,
  Sparkles,
  Square,
  UserCheck,
} from "lucide-react";
import type { BusinessProfileRecord, CreatorRecord } from "@/db/demo-data";
import type { VideoCitation } from "@/lib/ai/retrieval";

interface CoachWorkspaceProps {
  creator: CreatorRecord;
  approvedPlaybookCount: number;
  videoCount: number;
  storageMode: "postgres" | "memory";
  llmProvider: "ollama" | "gemini" | "demo";
}

const STARTER_PROMPTS = [
  "How do I move from making small money to big money without rich connections?",
  "Why do 'nice guys' struggle to get paid what they deserve, and how do I fix my pricing?",
  "I feel like a 'bruised soldier' after repeated failures—how do I rebuild my spark?",
  "What actually matters in reality when I'm trying to land big clients or opportunities?",
];

const EMPTY_PROFILE: BusinessProfileRecord = {
  businessType: "",
  targetAudience: "",
  monthlyBudget: "",
  stage: "",
  primaryGoal: "",
};

const PROFILE_STORAGE_KEY = "mindframe_business_profile_v1";

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2 text-sm leading-relaxed text-zinc-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (trimmed.startsWith("> ")) {
          return (
            <div
              key={i}
              className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200/90"
            >
              {renderInlineBold(trimmed.slice(2))}
            </div>
          );
        }

        if (/^\d+\.\s/.test(trimmed)) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="font-semibold text-indigo-400">{trimmed.match(/^\d+\./)?.[0]}</span>
              <span>{renderInlineBold(trimmed.replace(/^\d+\.\s*/, ""))}</span>
            </div>
          );
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-indigo-400">•</span>
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }

        return <p key={i}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function extractCitations(message: UIMessage): VideoCitation[] {
  const citations: VideoCitation[] = [];
  for (const part of message.parts) {
    if (part.type === "data-citations" && Array.isArray((part as { data?: unknown }).data)) {
      citations.push(...((part as { data: VideoCitation[] }).data));
    }
  }
  return citations;
}

export function CoachWorkspace({
  creator,
  approvedPlaybookCount,
  videoCount,
  storageMode,
  llmProvider,
}: CoachWorkspaceProps) {
  const [profile, setProfile] = useState<BusinessProfileRecord>(EMPTY_PROFILE);
  const [profileSaved, setProfileSaved] = useState(false);
  const [input, setInput] = useState("");
  const profileRef = useRef(profile);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<BusinessProfileRecord>;
        setProfile({ ...EMPTY_PROFILE, ...parsed });
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({
          creatorId: creator.id,
          sessionKey: "web_session_default",
          businessProfile: profileRef.current,
        }),
      }),
    [creator.id]
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    transport,
  });

  const isBusy = status === "streaming" || status === "submitted";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isBusy]);

  const handleSaveProfile = () => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    sendMessage({ text: trimmed });
    setInput("");
  };

  const handleStarterClick = (prompt: string) => {
    if (isBusy) return;
    sendMessage({ text: prompt });
  };

  return (
    <div className="mx-auto grid min-h-[calc(100vh-3.5rem)] max-w-7xl grid-cols-1 lg:grid-cols-[320px_1fr]">
      {/* Left Sidebar: Creator Info + Business Profile Memory */}
      <aside className="border-b border-zinc-800/80 bg-zinc-950/60 p-4 sm:p-5 lg:border-r lg:border-b-0">
        {/* Creator Identity */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white shadow-lg shadow-indigo-500/20">
              {creator.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-white">{creator.name}</h1>
              <p className="truncate text-xs text-indigo-400">@{creator.handle}</p>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-zinc-400">{creator.tagline}</p>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-300">
              {videoCount} videos
            </span>
            <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-emerald-300 ring-1 ring-emerald-500/20">
              {approvedPlaybookCount} playbooks
            </span>
            <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-400">
              {storageMode === "postgres" ? "pgvector" : "demo store"}
            </span>
            <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-400">
              {llmProvider === "ollama"
                ? "Ollama Local"
                : llmProvider === "gemini"
                  ? "Gemini Live"
                  : "Demo LLM"}
            </span>
          </div>
        </div>

        {/* Business Profile Memory */}
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Briefcase className="h-3.5 w-3.5 text-indigo-400" />
              Your Business Profile
            </div>
            {profileSaved && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> Saved
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Injected into every coaching session so scripts and math fit your exact business.
          </p>

          <div className="mt-3 space-y-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                Business Type
              </label>
              <input
                value={profile.businessType}
                onChange={(e) => setProfile((p) => ({ ...p, businessType: e.target.value }))}
                placeholder="e.g., B2B Webflow Agency"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                Target Audience
              </label>
              <input
                value={profile.targetAudience}
                onChange={(e) => setProfile((p) => ({ ...p, targetAudience: e.target.value }))}
                placeholder="e.g., Seed-stage SaaS founders"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-400">Budget</label>
                <input
                  value={profile.monthlyBudget}
                  onChange={(e) => setProfile((p) => ({ ...p, monthlyBudget: e.target.value }))}
                  placeholder="$1k/mo"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-400">Stage</label>
                <input
                  value={profile.stage}
                  onChange={(e) => setProfile((p) => ({ ...p, stage: e.target.value }))}
                  placeholder="$10k MRR"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                90-Day Goal
              </label>
              <input
                value={profile.primaryGoal}
                onChange={(e) => setProfile((p) => ({ ...p, primaryGoal: e.target.value }))}
                placeholder="e.g., Close 4 $4k/mo retainers"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveProfile}
              className="w-full rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              Save Profile Memory
            </button>
          </div>
        </div>
      </aside>

      {/* Main Chat Canvas */}
      <section className="flex h-[calc(100vh-3.5rem)] flex-col">
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-10 text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Trained on {creator.name}&apos;s video frameworks
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Ask {creator.name}&apos;s AI Business Coach
              </h2>
              <p className="mt-2 max-w-lg text-sm text-zinc-400">
                Every answer is grounded in approved playbooks and cites exact video timestamps so
                you can verify the framework straight from the source.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleStarterClick(prompt)}
                    className="group rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 text-xs leading-relaxed text-zinc-300 transition hover:border-indigo-500/50 hover:bg-zinc-900 hover:text-white"
                  >
                    <span className="line-clamp-3">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((message) => {
                const isUser = message.role === "user";
                const textContent = message.parts
                  .filter((p): p is { type: "text"; text: string } => p.type === "text")
                  .map((p) => p.text)
                  .join("");
                const citations = isUser ? [] : extractCitations(message);

                return (
                  <div
                    key={message.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? "bg-indigo-600 text-sm text-white"
                          : "w-full border border-zinc-800/90 bg-zinc-900/60"
                      }`}
                    >
                      {!isUser && (
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-indigo-400">
                          <UserCheck className="h-3.5 w-3.5" />
                          {creator.name} AI Coach
                        </div>
                      )}
                      {isUser ? (
                        <p className="whitespace-pre-wrap text-sm">{textContent}</p>
                      ) : (
                        renderFormattedText(textContent)
                      )}
                    </div>

                    {/* Video Timestamp Citation Cards */}
                    {citations.length > 0 && (
                      <div className="mt-2.5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                        {citations.map((cit) => (
                          <div
                            key={cit.id}
                            className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 text-xs"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-medium text-zinc-200">
                                  <PlayCircle className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                                  <span className="line-clamp-1">{cit.videoTitle}</span>
                                </div>
                                <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                                  @{cit.timestampLabel}
                                </span>
                              </div>
                              {cit.playbookTitle && (
                                <div className="mt-1 text-[11px] font-medium text-emerald-400">
                                  Playbook: {cit.playbookTitle}
                                </div>
                              )}
                              <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                                &ldquo;{cit.excerpt}&rdquo;
                              </p>
                            </div>

                            {cit.timestampUrl && (
                              <a
                                href={cit.timestampUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
                              >
                                Watch clip at {cit.timestampLabel}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {isBusy && (
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-400" />
                  Retrieving playbooks &amp; coaching...
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error.message}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-zinc-800/80 bg-zinc-950/90 p-4">
          <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder={`Ask ${creator.name}'s AI Coach about pricing, cold outreach, or objections...`}
              className="max-h-36 flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            {isBusy ? (
              <button
                type="button"
                onClick={() => stop()}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200 transition hover:bg-zinc-700"
                title="Stop generating"
              >
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                title="Send message"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}

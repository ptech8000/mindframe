"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowUp,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Plus,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import type { BusinessProfileRecord, CreatorRecord } from "@/db/demo-data";
import type { VideoCitation } from "@/lib/ai/retrieval";

interface CoachWorkspaceProps {
  creator: CreatorRecord;
  approvedPlaybookCount: number;
  videoCount: number;
}

interface SavedThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: UIMessage[];
}

const STARTER_PROMPTS = [
  {
    tag: "Pricing & Value",
    prompt: "How do I move from making small money to big money without rich connections?",
  },
  {
    tag: "Negotiation",
    prompt: "Why do 'nice guys' struggle to get paid what they deserve, and how do I fix my pricing?",
  },
  {
    tag: "Mindset & Resilience",
    prompt: "I feel like a 'bruised soldier' after repeated failures—how do I rebuild my spark?",
  },
  {
    tag: "Leverage & Brand",
    prompt: "How do I apply 'Authority, Influence & Capital' and Okafor's Law of Exposure to grow?",
  },
];

const EMPTY_PROFILE: BusinessProfileRecord = {
  businessType: "",
  targetAudience: "",
  monthlyBudget: "",
  stage: "",
  primaryGoal: "",
};

const PROFILE_STORAGE_KEY = "mindframe_business_profile_v1";
const THREADS_STORAGE_KEY = "mindframe_chat_threads_v1";

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2.5 text-[15px] leading-[1.7] text-zinc-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (trimmed.startsWith("> ")) {
          return (
            <div
              key={i}
              className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-4 py-2.5 text-xs leading-relaxed text-amber-200/90"
            >
              {renderInlineBold(trimmed.slice(2))}
            </div>
          );
        }

        if (/^\d+\.\s/.test(trimmed)) {
          return (
            <div key={i} className="flex gap-2.5 pl-1">
              <span className="font-mono-code mt-0.5 text-xs font-semibold text-amber-400">
                {trimmed.match(/^\d+\./)?.[0]}
              </span>
              <span>{renderInlineBold(trimmed.replace(/^\d+\.\s*/, ""))}</span>
            </div>
          );
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex gap-2.5 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/80" />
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

function getFirstUserTitle(msgs: UIMessage[]): string {
  const firstUser = msgs.find((m) => m.role === "user");
  if (!firstUser) return "New coaching chat";
  const text = firstUser.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join(" ")
    .trim();
  return text.length > 42 ? `${text.slice(0, 42)}...` : text || "New coaching chat";
}

export function CoachWorkspace({
  creator,
  approvedPlaybookCount,
  videoCount,
}: CoachWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profile, setProfile] = useState<BusinessProfileRecord>(EMPTY_PROFILE);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [threads, setThreads] = useState<SavedThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(() => `thr_${Date.now()}`);
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, "up" | "down">>({});
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState("");
  const [feedbackNotice, setFeedbackNotice] = useState<Record<string, string>>({});
  const profileRef = useRef(profile);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const hasProfileData = Object.values(profile).some((v) => v.trim().length > 0);
  const initials = creator.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    try {
      const savedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile) as Partial<BusinessProfileRecord>;
        setProfile({ ...EMPTY_PROFILE, ...parsed });
      }
      const savedThreads = window.localStorage.getItem(THREADS_STORAGE_KEY);
      if (savedThreads) {
        const parsed = JSON.parse(savedThreads) as SavedThread[];
        if (Array.isArray(parsed)) setThreads(parsed);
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
          sessionKey: activeThreadId,
          businessProfile: profileRef.current,
        }),
      }),
    [creator.id, activeThreadId]
  );

  const { messages, setMessages, sendMessage, status, stop, error } = useChat({
    transport,
  });

  const isBusy = status === "streaming" || status === "submitted";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isBusy]);

  useEffect(() => {
    if (messages.length === 0 || isBusy) return;
    setThreads((prev) => {
      const updated: SavedThread = {
        id: activeThreadId,
        title: getFirstUserTitle(messages),
        updatedAt: new Date().toISOString(),
        messages,
      };
      const next = [updated, ...prev.filter((t) => t.id !== activeThreadId)].slice(0, 25);
      try {
        window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, [messages, isBusy, activeThreadId]);

  const handleNewChat = () => {
    if (isBusy) stop();
    setActiveThreadId(`thr_${Date.now()}`);
    setMessages([]);
    setInput("");
  };

  const handleSelectThread = (thread: SavedThread) => {
    if (isBusy) stop();
    setActiveThreadId(thread.id);
    setMessages(thread.messages);
  };

  const handleDeleteThread = (e: React.MouseEvent, threadId: string) => {
    e.stopPropagation();
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      try {
        window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (threadId === activeThreadId) {
      handleNewChat();
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      setProfileSaved(true);
      setTimeout(() => {
        setProfileSaved(false);
        setProfileModalOpen(false);
      }, 750);
    } catch {
      setProfileModalOpen(false);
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

  const handleCopy = async (messageId: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(messageId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const getPrecedingUserText = (msgIndex: number): string => {
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        return messages[i].parts
          .filter((p): p is { type: "text"; text: string } => p.type === "text")
          .map((p) => p.text)
          .join(" ")
          .trim();
      }
    }
    return "";
  };

  const handleFeedback = async (
    messageId: string,
    msgIndex: number,
    rating: "up" | "down",
    answerText: string,
    correction?: string
  ) => {
    const question = getPrecedingUserText(msgIndex);
    setFeedbackMap((prev) => ({ ...prev, [messageId]: rating }));

    if (rating === "down" && correction === undefined) {
      setCorrectingId(messageId);
      setCorrectionText("");
      return;
    }

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: creator.id,
          rating,
          question,
          answer: answerText,
          correction,
        }),
      });
      if (res.ok) {
        setCorrectingId(null);
        setCorrectionText("");
        setFeedbackNotice((prev) => ({
          ...prev,
          [messageId]:
            rating === "up"
              ? "Saved to self-improvement dataset"
              : correction
                ? "Learned immediately & queued for next fine-tune"
                : "Feedback logged",
        }));
      }
    } catch {
      // ignore network error
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-3.75rem)] max-w-[1440px]">
      {/* Collapsible Left Rail */}
      {sidebarOpen && (
        <aside className="hidden w-[272px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0a0b0f]/90 p-3.5 lg:flex">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNewChat}
                className="flex flex-1 items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-white/[0.16] hover:bg-white/[0.08]"
              >
                <Plus className="h-4 w-4 text-amber-400" />
                New session
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-zinc-500 transition hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-zinc-200"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 overflow-y-auto pr-0.5">
              <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Recent Sessions
              </div>
              {threads.length === 0 ? (
                <p className="px-2 text-xs leading-relaxed text-zinc-600">
                  Your coaching conversations will automatically appear here.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {threads.map((thread) => {
                    const isActive = thread.id === activeThreadId && messages.length > 0;
                    return (
                      <div
                        key={thread.id}
                        onClick={() => handleSelectThread(thread)}
                        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                          isActive
                            ? "bg-white/[0.08] font-medium text-white"
                            : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <span className="truncate">{thread.title}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(e, thread.id)}
                          className="opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                          title="Delete session"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Creator Badge + Personalize Trigger */}
          <div className="mt-3 space-y-2 border-t border-white/[0.07] pt-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-xs font-bold text-zinc-950 shadow-sm">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{creator.name}</div>
                <div className="truncate text-[11px] text-zinc-400">
                  {videoCount} sources · {approvedPlaybookCount} playbooks
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-300 transition hover:border-amber-400/30 hover:bg-white/[0.06] hover:text-white"
            >
              <span className="flex items-center gap-2">
                <Briefcase className="h-3.5 w-3.5 text-amber-400" />
                {hasProfileData ? "Business profile active" : "Personalize coach"}
              </span>
              {hasProfileData && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
            </button>
          </div>
        </aside>
      )}

      {/* Main Conversation Canvas */}
      <section className="relative flex min-w-0 flex-1 flex-col">
        {/* Top Floating Controls when sidebar collapsed or on mobile */}
        <div className="flex items-center justify-between px-4 pt-3 sm:px-6">
          <div className="flex items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:bg-white/[0.07] hover:text-white lg:flex"
                title="Open sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.08] lg:hidden"
            >
              <Plus className="h-3.5 w-3.5 text-amber-400" /> New session
            </button>
          </div>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.08] lg:hidden"
          >
            <Briefcase className="h-3.5 w-3.5 text-amber-400" />
            Personalize
            {hasProfileData && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </button>
        </div>

        {/* Scrollable Messages / Welcome Hero */}
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-4 sm:px-8">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-6 text-center">
              <div className="relative">
                <div className="absolute -inset-3 rounded-full bg-amber-400/15 blur-xl" />
                <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-lg font-bold text-zinc-950 shadow-xl shadow-amber-500/20">
                  {initials}
                </div>
              </div>

              <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1 text-[11px] font-medium text-amber-200">
                <Sparkles className="h-3 w-3 text-amber-400" />
                Trained on {videoCount} talks &amp; playbooks by {creator.name}
              </div>

              <h1 className="font-editorial mt-4 text-4xl tracking-tight text-white sm:text-5xl">
                What are we building today?
              </h1>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-400">
                Candid, tactical coaching on pricing, leverage, storytelling, and founder-led brand
                growth — grounded in {creator.name}&apos;s real talks with timestamp citations.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.prompt}
                    type="button"
                    onClick={() => handleStarterClick(item.prompt)}
                    className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 transition-all hover:-translate-y-0.5 hover:border-amber-400/35 hover:bg-white/[0.05]"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400/90">
                      {item.tag}
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-zinc-300 group-hover:text-white">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-8 py-4">
              {messages.map((message, msgIndex) => {
                const isUser = message.role === "user";
                const textContent = message.parts
                  .filter((p): p is { type: "text"; text: string } => p.type === "text")
                  .map((p) => p.text)
                  .join("");
                const citations = isUser ? [] : extractCitations(message);
                const rated = feedbackMap[message.id];

                if (isUser) {
                  return (
                    <div key={message.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-3xl border border-white/[0.09] bg-white/[0.08] px-5 py-3 text-[15px] leading-relaxed text-white shadow-sm">
                        <p className="whitespace-pre-wrap">{textContent}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={message.id} className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-[11px] font-bold text-zinc-950 shadow-sm">
                      {initials}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{creator.name}</span>
                        <span className="text-[11px] text-zinc-500">AI Business Coach</span>
                      </div>

                      {renderFormattedText(textContent)}

                      {/* Sleek Action Bar: Copy + 👍 / 👎 Self-Improvement */}
                      {!isBusy && textContent.length > 0 && (
                        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(message.id, textContent)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
                            title="Copy response"
                          >
                            {copiedId === message.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleFeedback(message.id, msgIndex, "up", textContent)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                              rated === "up"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                            }`}
                            title="Helpful reply — reinforce in next fine-tune"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleFeedback(message.id, msgIndex, "down", textContent)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                              rated === "down"
                                ? "bg-amber-500/15 text-amber-300"
                                : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                            }`}
                            title="Improve this answer"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>

                          {feedbackNotice[message.id] && (
                            <span className="ml-1 text-[11px] text-emerald-400">
                              {feedbackNotice[message.id]}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Inline Teach-the-Coach Correction Box */}
                      {correctingId === message.id && (
                        <div className="mt-3 space-y-2.5 rounded-2xl border border-white/[0.1] bg-white/[0.03] p-3.5">
                          <div className="text-xs font-medium text-zinc-200">
                            Teach {creator.name}&apos;s coach how to answer this better (learns
                            immediately + trains next version):
                          </div>
                          <textarea
                            rows={2}
                            value={correctionText}
                            onChange={(e) => setCorrectionText(e.target.value)}
                            placeholder="Write the sharper coaching advice or correction..."
                            className="w-full rounded-xl border border-white/[0.08] bg-zinc-950/90 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setCorrectingId(null)}
                              className="rounded-full px-3 py-1 text-xs text-zinc-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleFeedback(
                                  message.id,
                                  msgIndex,
                                  "down",
                                  textContent,
                                  correctionText
                                )
                              }
                              className="rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                            >
                              Save &amp; Teach Coach
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Grounded Video Timestamp Citations */}
                      {citations.length > 0 && (
                        <div className="mt-4">
                          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                            Grounded Sources
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {citations.map((cit) => (
                              <div
                                key={cit.id}
                                className="group flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 text-xs transition hover:border-amber-400/30 hover:bg-white/[0.045]"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                                      <PlayCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                                      <span className="line-clamp-1">{cit.videoTitle}</span>
                                    </div>
                                    <span className="font-mono-code shrink-0 rounded-md bg-amber-400/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                      @{cit.timestampLabel}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                                    &ldquo;{cit.excerpt}&rdquo;
                                  </p>
                                </div>

                                {cit.timestampUrl && (
                                  <a
                                    href={cit.timestampUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                                  >
                                    Watch clip at {cit.timestampLabel}
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isBusy && (
                <div className="flex items-center gap-3 pl-11 text-xs text-zinc-400">
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-amber-400 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-amber-400 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-amber-400" />
                  </span>
                  Searching {videoCount} talks &amp; coaching...
                </div>
              )}

              {error && (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
                  {error.message}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Elevated Floating Composer */}
        <div className="px-4 pb-5 pt-2 sm:px-8">
          <form
            onSubmit={handleSubmit}
            className="mx-auto max-w-3xl rounded-3xl border border-white/[0.11] bg-[#121318]/95 p-2.5 shadow-2xl shadow-black/60 transition focus-within:border-amber-400/40"
          >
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
              placeholder={`Ask ${creator.name} anything about business, leverage, or pricing...`}
              className="max-h-36 w-full resize-none bg-transparent px-3 py-1.5 text-[15px] text-white placeholder:text-zinc-500 focus:outline-none"
            />

            <div className="mt-1.5 flex items-center justify-between px-1.5">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-white/[0.15] hover:text-zinc-200"
              >
                <Briefcase className="h-3 w-3 text-amber-400" />
                {profile.businessType ? profile.businessType : "Add business context"}
              </button>

              {isBusy ? (
                <button
                  type="button"
                  onClick={() => stop()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-700 text-white transition hover:bg-zinc-600"
                  title="Stop generating"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-25"
                  title="Send message"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.4]" />
                </button>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Personalize Coach Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveProfile}
            className="relative w-full max-w-md rounded-3xl border border-white/[0.1] bg-[#121318] p-6 shadow-2xl shadow-black/80"
          >
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-base font-semibold text-white">
              <Briefcase className="h-4 w-4 text-amber-400" />
              Personalize Your Coach
            </div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Share your business context once — every coaching answer, pricing ladder, and script
              will adapt to your exact stage.
            </p>

            <div className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Business Type</label>
                <input
                  value={profile.businessType}
                  onChange={(e) => setProfile((p) => ({ ...p, businessType: e.target.value }))}
                  placeholder="e.g., B2B Brand & Video Studio"
                  className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Target Audience
                </label>
                <input
                  value={profile.targetAudience}
                  onChange={(e) => setProfile((p) => ({ ...p, targetAudience: e.target.value }))}
                  placeholder="e.g., Founders & executives scaling personal brands"
                  className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Budget</label>
                  <input
                    value={profile.monthlyBudget}
                    onChange={(e) => setProfile((p) => ({ ...p, monthlyBudget: e.target.value }))}
                    placeholder="$500/mo"
                    className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Stage</label>
                  <input
                    value={profile.stage}
                    onChange={(e) => setProfile((p) => ({ ...p, stage: e.target.value }))}
                    placeholder="$5k MRR"
                    className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">90-Day Goal</label>
                <input
                  value={profile.primaryGoal}
                  onChange={(e) => setProfile((p) => ({ ...p, primaryGoal: e.target.value }))}
                  placeholder="e.g., Land 3 $4k/mo retainers"
                  className="w-full rounded-xl border border-white/[0.09] bg-zinc-950/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
              >
                {profileSaved ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Saved
                  </>
                ) : (
                  "Save profile"
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

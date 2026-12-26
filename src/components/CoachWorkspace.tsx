"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowUp,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  PlayCircle,
  Plus,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserCheck,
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
const THREADS_STORAGE_KEY = "mindframe_chat_threads_v1";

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
  const [profile, setProfile] = useState<BusinessProfileRecord>(EMPTY_PROFILE);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [threads, setThreads] = useState<SavedThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(() => `thr_${Date.now()}`);
  const [input, setInput] = useState("");
  const [feedbackMap, setFeedbackMap] = useState<Record<string, "up" | "down">>({});
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState("");
  const [feedbackNotice, setFeedbackNotice] = useState<Record<string, string>>({});
  const profileRef = useRef(profile);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const hasProfileData = Object.values(profile).some((v) => v.trim().length > 0);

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

  // Persist current thread in localStorage whenever messages settle
  useEffect(() => {
    if (messages.length === 0 || isBusy) return;
    setThreads((prev) => {
      const updated: SavedThread = {
        id: activeThreadId,
        title: getFirstUserTitle(messages),
        updatedAt: new Date().toISOString(),
        messages,
      };
      const next = [updated, ...prev.filter((t) => t.id !== activeThreadId)].slice(0, 20);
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
      }, 900);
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
              ? "Saved to self-improvement training set"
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
    <div className="mx-auto grid h-[calc(100vh-3.5rem)] max-w-7xl grid-cols-1 lg:grid-cols-[260px_1fr]">
      {/* Slim ChatGPT-Style Left Sidebar */}
      <aside className="hidden flex-col justify-between border-r border-zinc-800/80 bg-zinc-950/70 p-3 lg:flex">
        <div className="flex min-h-0 flex-1 flex-col">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4 text-zinc-400" />
            New chat
          </button>

          {/* Chat History */}
          <div className="mt-4 flex-1 overflow-y-auto">
            <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-500">Recent chats</div>
            {threads.length === 0 ? (
              <p className="px-2 text-xs text-zinc-600">Your coaching sessions appear here.</p>
            ) : (
              <div className="space-y-0.5">
                {threads.map((thread) => {
                  const isActive = thread.id === activeThreadId && messages.length > 0;
                  return (
                    <div
                      key={thread.id}
                      onClick={() => handleSelectThread(thread)}
                      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                        isActive
                          ? "bg-zinc-800/90 text-white"
                          : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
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
                        title="Delete chat"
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

        {/* Bottom: Compact Creator Card + Personalize Button */}
        <div className="mt-3 space-y-2 border-t border-zinc-800/80 pt-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-zinc-900/50 px-2.5 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white">
              {creator.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">{creator.name}</div>
              <div className="truncate text-[11px] text-zinc-400">
                {videoCount} videos · {approvedPlaybookCount} playbooks
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
          >
            <span className="flex items-center gap-2">
              <Briefcase className="h-3.5 w-3.5 text-indigo-400" />
              Personalize coach
            </span>
            {hasProfileData && (
              <span
                className="h-2 w-2 rounded-full bg-emerald-400"
                title="Business profile saved"
              />
            )}
          </button>
        </div>
      </aside>

      {/* Clean Centered ChatGPT-Style Chat Canvas */}
      <section className="flex h-full min-h-0 flex-col">
        {/* Mobile compact bar */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-2 lg:hidden">
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" /> New chat
          </button>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300"
          >
            <Briefcase className="h-3.5 w-3.5 text-indigo-400" />
            Personalize
            {hasProfileData && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-8 text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Trained on {videoCount} videos by {creator.name}
              </div>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                What are we working on today?
              </h1>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Ask about pricing, leverage, storytelling, or bouncing back — every answer cites
                exact timestamps from {creator.name}&apos;s talks.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleStarterClick(prompt)}
                    className="rounded-2xl border border-zinc-800/90 bg-zinc-900/45 p-3.5 text-xs leading-relaxed text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
                  >
                    <span className="line-clamp-3">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((message, msgIndex) => {
                const isUser = message.role === "user";
                const textContent = message.parts
                  .filter((p): p is { type: "text"; text: string } => p.type === "text")
                  .map((p) => p.text)
                  .join("");
                const citations = isUser ? [] : extractCitations(message);
                const rated = feedbackMap[message.id];

                return (
                  <div
                    key={message.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? "bg-zinc-800 text-sm text-white"
                          : "w-full border border-zinc-800/80 bg-zinc-900/50"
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
                        <>
                          {renderFormattedText(textContent)}

                          {/* ChatGPT-style 👍 / 👎 Self-Improvement Controls */}
                          {!isBusy && textContent.length > 0 && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-2.5">
                              <button
                                type="button"
                                onClick={() => handleFeedback(message.id, msgIndex, "up", textContent)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                                  rated === "up"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                                }`}
                                title="Good coaching reply — save for future training"
                              >
                                <ThumbsUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleFeedback(message.id, msgIndex, "down", textContent)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                                  rated === "down"
                                    ? "bg-amber-500/15 text-amber-300"
                                    : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                                }`}
                                title="Improve this answer"
                              >
                                <ThumbsDown className="h-3 w-3" />
                              </button>
                              {feedbackNotice[message.id] && (
                                <span className="text-[11px] text-emerald-400">
                                  {feedbackNotice[message.id]}
                                </span>
                              )}
                            </div>
                          )}

                          {correctingId === message.id && (
                            <div className="mt-2.5 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3">
                              <div className="text-[11px] font-medium text-zinc-300">
                                Teach the coach how Victor should answer this (learns immediately +
                                trains next version):
                              </div>
                              <textarea
                                rows={2}
                                value={correctionText}
                                onChange={(e) => setCorrectionText(e.target.value)}
                                placeholder="Write the better coaching advice or correction..."
                                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setCorrectingId(null)}
                                  className="rounded-lg px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white"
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
                                  className="rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200"
                                >
                                  Save &amp; Teach Coach
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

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
                  Retrieving {creator.name}&apos;s talks &amp; coaching...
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

        {/* ChatGPT-Style Pill Composer */}
        <div className="px-4 pb-4 pt-2 sm:px-8">
          <form
            onSubmit={handleSubmit}
            className="mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 shadow-lg shadow-black/40 focus-within:border-zinc-700"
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
              placeholder={`Message ${creator.name} AI Coach...`}
              className="max-h-36 flex-1 resize-none bg-transparent py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {isBusy ? (
              <button
                type="button"
                onClick={() => stop()}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-white transition hover:bg-zinc-600"
                title="Stop generating"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-30"
                title="Send message"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </section>

      {/* Personalize Coach (Custom Instructions) Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveProfile}
            className="relative w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl shadow-black/70"
          >
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-base font-semibold text-white">
              <Briefcase className="h-4 w-4 text-indigo-400" />
              Personalize Your Coach
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Optional — share your business context so {creator.name}&apos;s advice, scripts, and
              pricing math fit your exact situation.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Business Type</label>
                <input
                  value={profile.businessType}
                  onChange={(e) => setProfile((p) => ({ ...p, businessType: e.target.value }))}
                  placeholder="e.g., B2B Webflow Agency"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Target Audience
                </label>
                <input
                  value={profile.targetAudience}
                  onChange={(e) => setProfile((p) => ({ ...p, targetAudience: e.target.value }))}
                  placeholder="e.g., Seed-stage SaaS founders"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Budget</label>
                  <input
                    value={profile.monthlyBudget}
                    onChange={(e) => setProfile((p) => ({ ...p, monthlyBudget: e.target.value }))}
                    placeholder="$1k/mo"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Stage</label>
                  <input
                    value={profile.stage}
                    onChange={(e) => setProfile((p) => ({ ...p, stage: e.target.value }))}
                    placeholder="$10k MRR"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">90-Day Goal</label>
                <input
                  value={profile.primaryGoal}
                  onChange={(e) => setProfile((p) => ({ ...p, primaryGoal: e.target.value }))}
                  placeholder="e.g., Close 4 $4k/mo retainers"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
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

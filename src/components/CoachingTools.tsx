"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  DollarSign,
  ExternalLink,
  Loader2,
  MessageSquareShare,
  PlayCircle,
  Sparkles,
  Swords,
} from "lucide-react";
import type { BusinessProfileRecord, CreatorRecord } from "@/db/demo-data";
import type { VideoCitation } from "@/lib/ai/retrieval";
import type { ToolMode } from "@/app/api/tools/route";

interface CoachingToolsProps {
  creator: CreatorRecord;
  llmProvider: "ollama" | "gemini" | "demo";
}

const PROFILE_STORAGE_KEY = "mindframe_business_profile_v1";

const TOOLS: Array<{
  id: ToolMode;
  label: string;
  description: string;
  icon: typeof DollarSign;
}> = [
  {
    id: "offer_builder",
    label: "Offer & Pricing Builder",
    description: "Turn your skill into a 3-tier outcome-priced offer that commands big money.",
    icon: DollarSign,
  },
  {
    id: "outreach_script",
    label: "Outreach & Networking Scripts",
    description: "Generate a 3-touch high-leverage DM/email sequence built on proof-of-work.",
    icon: MessageSquareShare,
  },
  {
    id: "sales_roleplay",
    label: "Sales & Price Role-Play",
    description: "Practice tough price/trust objections and get graded with a rewritten comeback.",
    icon: Swords,
  },
];

function renderBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={idx} className="font-semibold text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function CoachingTools({ creator, llmProvider }: CoachingToolsProps) {
  const [mode, setMode] = useState<ToolMode>("offer_builder");
  const [profile, setProfile] = useState<BusinessProfileRecord | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<string>("");
  const [citations, setCitations] = useState<VideoCitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Offer Builder fields
  const [service, setService] = useState("");
  const [buyer, setBuyer] = useState("");
  const [currentPrice, setCurrentPrice] = useState("");
  const [outcome, setOutcome] = useState("");

  // Outreach Script fields
  const [targetPerson, setTargetPerson] = useState("");
  const [channel, setChannel] = useState("LinkedIn / X DM");
  const [proofOfWork, setProofOfWork] = useState("");
  const [goal, setGoal] = useState("");

  // Sales Role-Play fields
  const [roleplayService, setRoleplayService] = useState("");
  const [roleplayPrice, setRoleplayPrice] = useState("$3,000/mo");
  const [objection, setObjection] = useState("Your price is too high—I can find someone cheaper.");
  const [userReply, setUserReply] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as BusinessProfileRecord;
        setProfile(parsed);
        if (parsed.businessType) {
          setService(parsed.businessType);
          setRoleplayService(parsed.businessType);
        }
        if (parsed.targetAudience) {
          setBuyer(parsed.targetAudience);
          setTargetPerson(parsed.targetAudience);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const handleRunTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const inputs: Record<string, string> =
      mode === "offer_builder"
        ? { service, buyer, currentPrice, outcome }
        : mode === "outreach_script"
          ? { targetPerson, channel, proofOfWork, goal }
          : { service: roleplayService, price: roleplayPrice, objection, userReply };

    try {
      const res = await fetch("/api/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: creator.id,
          mode,
          inputs,
          businessProfile: profile,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        output?: string;
        citations?: VideoCitation[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate output.");
      }
      setOutput(data.output ?? "");
      setCitations(data.citations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Actionable Coaching Tools
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Turn {creator.name}&apos;s frameworks into concrete offers, outreach scripts, and live
            objection drills.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300">
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          Engine:{" "}
          {llmProvider === "ollama"
            ? "victor-coach (Local Ollama)"
            : llmProvider === "gemini"
              ? "Gemini 2.5 Flash"
              : "Demo Mode"}
        </span>
      </div>

      {/* Tool Selector Cards */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = mode === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setMode(tool.id);
                setOutput("");
                setCitations([]);
                setError(null);
              }}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-indigo-500/70 bg-indigo-500/10"
                  : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Icon className={`h-4 w-4 ${active ? "text-indigo-400" : "text-zinc-400"}`} />
                {tool.label}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{tool.description}</p>
            </button>
          );
        })}
      </div>

      {/* Form + Output Split */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.25fr]">
        <form
          onSubmit={handleRunTool}
          className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5"
        >
          {mode === "offer_builder" && (
            <>
              <h2 className="text-sm font-semibold text-white">Offer &amp; Pricing Inputs</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Core Skill or Service
                </label>
                <input
                  required
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  placeholder="e.g., Brand strategy & video editing for founders"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Ideal Buyer</label>
                <input
                  required
                  value={buyer}
                  onChange={(e) => setBuyer(e.target.value)}
                  placeholder="e.g., B2B SaaS founders doing $50k+/mo"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Current Rate / Pricing
                </label>
                <input
                  value={currentPrice}
                  onChange={(e) => setCurrentPrice(e.target.value)}
                  placeholder="e.g., $400 per project / $25 per hour"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  90-Day Measurable Outcome You Deliver
                </label>
                <input
                  required
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  placeholder="e.g., 15 qualified inbound leads/month from short-form video"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {mode === "outreach_script" && (
            <>
              <h2 className="text-sm font-semibold text-white">Outreach &amp; Networking Inputs</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Who Are You Reaching Out To?
                </label>
                <input
                  required
                  value={targetPerson}
                  onChange={(e) => setTargetPerson(e.target.value)}
                  placeholder="e.g., Founder of a fintech startup / podcast host"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option>LinkedIn / X DM</option>
                  <option>Instagram DM</option>
                  <option>Cold Email</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Your Proof-of-Work / Specific Value Angle
                </label>
                <textarea
                  required
                  rows={3}
                  value={proofOfWork}
                  onChange={(e) => setProofOfWork(e.target.value)}
                  placeholder="e.g., Built a 60-second teardown fixing their landing page conversion leak"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Desired Goal</label>
                <input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g., Get a reply and share my 2-minute Loom audit"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {mode === "sales_roleplay" && (
            <>
              <h2 className="text-sm font-semibold text-white">Sales &amp; Price Role-Play Drill</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Your Offer</label>
                  <input
                    required
                    value={roleplayService}
                    onChange={(e) => setRoleplayService(e.target.value)}
                    placeholder="e.g., Growth Retainer"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Your Price</label>
                  <input
                    required
                    value={roleplayPrice}
                    onChange={(e) => setRoleplayPrice(e.target.value)}
                    placeholder="$3,000/mo"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Prospect Objection
                </label>
                <input
                  required
                  value={objection}
                  onChange={(e) => setObjection(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Your Practice Reply (leave blank to have the prospect open first)
                </label>
                <textarea
                  rows={4}
                  value={userReply}
                  onChange={(e) => setUserReply(e.target.value)}
                  placeholder="Type how you would respond to hold your price and value..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Coaching with {creator.name}&apos;s model...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {mode === "sales_roleplay"
                  ? userReply.trim()
                    ? "Grade My Response & Rewrite"
                    : "Start Prospect Role-Play"
                  : "Generate Grounded Playbook"}
              </>
            )}
          </button>
        </form>

        {/* Output Panel */}
        <div className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="text-sm font-semibold text-white">Coach Output</h2>
            {output && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-700"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>

          {!output && !loading ? (
            <div className="flex flex-1 flex-col items-center justify-center py-14 text-center text-xs text-zinc-500">
              Fill out the inputs on the left and run the tool to generate tailored coaching
              grounded in {creator.name}&apos;s 44 videos.
            </div>
          ) : loading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-14 text-xs text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              Retrieving relevant Victor Okafo talks &amp; generating...
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="space-y-2 text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap">
                {output.split("\n").map((line, i) => (
                  <p key={i}>{renderBold(line)}</p>
                ))}
              </div>

              {citations.length > 0 && (
                <div className="border-t border-zinc-800 pt-4">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    Grounded Video Sources
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {citations.map((cit) => (
                      <div
                        key={cit.id}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-medium text-zinc-200">
                            <PlayCircle className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                            <span className="line-clamp-1">{cit.videoTitle}</span>
                          </span>
                          <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                            @{cit.timestampLabel}
                          </span>
                        </div>
                        {cit.timestampUrl && (
                          <a
                            href={cit.timestampUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300"
                          >
                            Watch at {cit.timestampLabel}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

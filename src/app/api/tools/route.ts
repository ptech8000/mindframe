import { generateText } from "ai";
import { DEFAULT_CREATOR_ID, type BusinessProfileRecord } from "@/db/demo-data";
import { getCreator } from "@/db/store";
import {
  getActiveLlmProvider,
  getChatModel,
  getNvidiaConfig,
  getOllamaConfig,
} from "@/lib/ai/models";
import { hybridRetrieve, type VideoCitation } from "@/lib/ai/retrieval";
import { formatTimestamp } from "@/lib/format";

export const maxDuration = 90;

export type ToolMode = "offer_builder" | "outreach_script" | "sales_roleplay";

interface ToolRequestBody {
  creatorId?: string;
  mode: ToolMode;
  inputs: Record<string, string>;
  businessProfile?: BusinessProfileRecord;
}

const TOOL_QUERIES: Record<ToolMode, string> = {
  offer_builder:
    "move from small money to big money pricing get paid what you deserve portfolio value leverage",
  outreach_script:
    "networking the right way make your helpers chase after you storytelling specificity outreach",
  sales_roleplay:
    "nice guys never win get paid what you deserve rejection objection negotiation value",
};

function buildToolPrompts(params: {
  mode: ToolMode;
  inputs: Record<string, string>;
  creatorName: string;
  creatorTone: string;
  profile?: BusinessProfileRecord;
  contextBlock: string;
}): { system: string; user: string } {
  const { mode, inputs, creatorName, creatorTone, profile, contextBlock } = params;

  const profileNote =
    profile && Object.values(profile).some((v) => v.trim())
      ? `User Business Profile: ${[
          profile.businessType && `Business: ${profile.businessType}`,
          profile.targetAudience && `Audience: ${profile.targetAudience}`,
          profile.stage && `Stage: ${profile.stage}`,
          profile.primaryGoal && `Goal: ${profile.primaryGoal}`,
        ]
          .filter(Boolean)
          .join(" | ")}`
      : "";

  const system = `You are ${creatorName}'s AI Business Coach (${creatorTone}).
You are running a structured coaching tool. Give concrete, ready-to-use output grounded in ${creatorName}'s principles below—no vague fluff, no filler. Cite relevant video moments inline as **[Video Title @ MM:SS]**.
${profileNote}

## Grounded Creator Context
${contextBlock}`;

  if (mode === "offer_builder") {
    return {
      system,
      user: `Build a complete **High-Value Offer & Pricing Blueprint** for:
- Core Skill / Service: ${inputs.service || "B2B consulting"}
- Ideal Buyer: ${inputs.buyer || "Founders / small businesses"}
- Current Rate / Price: ${inputs.currentPrice || "Underpriced / hourly"}
- 90-Day Measurable Outcome: ${inputs.outcome || "Increased revenue or leads"}

Deliver:
1. **Why Your Current Positioning Caps You** (1 sharp reality check)
2. **3-Tier Value Pricing Ladder** (Entry Audit, Flagship Outcome Offer, Advisory/Retainer — with suggested prices and deliverables)
3. **Proof-of-Work Portfolio Asset** to build this week so buyers don't ask for a CV
4. **Exact 3-Sentence Offer Pitch** ready to copy-paste.`,
    };
  }

  if (mode === "outreach_script") {
    return {
      system,
      user: `Write a **High-Leverage Outreach & Networking Sequence** for:
- Who I'm Reaching Out To: ${inputs.targetPerson || "Decision-maker / founder"}
- Platform / Channel: ${inputs.channel || "LinkedIn / X DM"}
- My Proof-of-Work / Value Angle: ${inputs.proofOfWork || "Specific portfolio result"}
- Desired Next Step: ${inputs.goal || "Start a real conversation or book a call"}

Deliver:
1. **Message 1 (Value-First Opener)** — short, zero desperation, earns a reply
2. **Message 2 (Day 4 Follow-Up)** — adds a concrete observation or asset
3. **Message 3 (Breakup / Positioning Close)** — keeps high status and leaves the door open
4. **1 Networking Rule** from ${creatorName} so helpers and clients chase you instead of you begging.`,
    };
  }

  // sales_roleplay
  const prospectObjection =
    inputs.objection || "Your price is too high and I can find someone cheaper on Upwork.";
  const userReply = inputs.userReply || "";

  if (!userReply.trim()) {
    return {
      system,
      user: `Start a **Tough Sales / Pricing Role-Play**.
Scenario: The user sells "${inputs.service || "a high-value service"}" priced at "${inputs.price || "$3,000/mo"}".
Play a realistic, skeptical prospect and hit them with a sharp objection about "${prospectObjection}".
Keep your prospect message to 3-4 realistic sentences, then end with: "**Your turn — how do you respond without discounting?**"`,
    };
  }

  return {
    system,
    user: `Grade the user's sales role-play response as ${creatorName}'s AI Business Coach:
- Service & Price: ${inputs.service || "Service"} (${inputs.price || "$3,000/mo"})
- Prospect Objection: "${prospectObjection}"
- User's Response: "${userReply}"

Deliver:
1. **Score: X / 10** (be brutally honest and constructive)
2. **What Worked vs. Where You Gave Away Leverage**
3. **Rewritten Comeback in ${creatorName}'s Voice** (exact word-for-word response that holds price and reframes around reality/value)
4. **Next Prospect Counter-Objection** to keep practicing.`,
  };
}

function buildFallbackToolOutput(mode: ToolMode, citations: VideoCitation[]): string {
  const citeLine = citations[0]
    ? `\n\nSource: **[${citations[0].videoTitle} @ ${citations[0].timestampLabel}]**`
    : "";

  if (mode === "offer_builder") {
    return `**1. Reality Check:** Buyers don't pay for your hours or certificates—they pay for measurable bottom-line impact.\n\n**2. 3-Tier Value Pricing Ladder:**\n- **Tier 1 — Paid Diagnostic ($1,500):** 7-day audit + roadmap.\n- **Tier 2 — Flagship 90-Day Outcome ($3,500–$5,000/mo):** Full execution tied to one clear KPI.\n- **Tier 3 — Strategic Advisory ($1,800/mo):** Weekly review for in-house teams.\n\n**3. Proof-of-Work Asset:** Publish 2 before-and-after case breakdowns this week.${citeLine}`;
  }
  if (mode === "outreach_script") {
    return `**Message 1 (Opener):** "Saw [specific detail]—put together a 60-second teardown showing one quick win. Want me to send it over?"\n\n**Message 2 (Day 4 Follow-Up):** "Quick bump—noticed [second concrete observation]. Happy to drop the 3-bullet breakdown here if helpful."\n\n**Message 3 (High-Status Close):** "No rush at all—I'll keep sharing case studies on my page. Reach out whenever this becomes a priority."${citeLine}`;
  }
  return `**Score: 7 / 10**\n\n**Feedback:** Hold your frame—never drop your price without trading scope or payment terms. Anchor the conversation on the cost of staying stuck for the next 90 days.${citeLine}`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ToolRequestBody;
    const creatorId = body.creatorId || DEFAULT_CREATOR_ID;
    const mode = body.mode;
    const inputs = body.inputs ?? {};

    if (!mode || !TOOL_QUERIES[mode]) {
      return Response.json({ error: "Invalid coaching tool mode." }, { status: 400 });
    }

    const creator = await getCreator(creatorId);
    const searchQuery = `${TOOL_QUERIES[mode]} ${Object.values(inputs).join(" ")}`.trim();
    const retrieval = await hybridRetrieve({
      creatorId,
      query: searchQuery,
      topPlaybooks: 2,
      topChunks: 2,
    });

    const contextBlock = [
      ...retrieval.playbooks.map(
        (pb) => `Playbook: ${pb.title} — ${pb.summary.slice(0, 180)}`
      ),
      ...retrieval.chunks.map(
        (c) => `[Video: "${c.videoTitle}" @ ${formatTimestamp(c.startSeconds)}] ${c.content.slice(0, 280)}`
      ),
    ].join("\n\n");

    const prompts = buildToolPrompts({
      mode,
      inputs,
      creatorName: creator.name,
      creatorTone: creator.tone,
      profile: body.businessProfile,
      contextBlock,
    });

    let outputText = "";

    const activeProvider = getActiveLlmProvider();

    if (activeProvider === "nvidia") {
      const { apiKey, baseUrl, model } = getNvidiaConfig();
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          max_tokens: 900,
          messages: [
            { role: "system", content: prompts.system },
            { role: "user", content: prompts.user },
          ],
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`NVIDIA NIM tool request failed (${res.status}): ${errText.slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      outputText =
        data.choices?.[0]?.message?.content?.trim() ||
        buildFallbackToolOutput(mode, retrieval.citations);
    } else if (activeProvider === "ollama") {
      const { baseUrl, model } = getOllamaConfig();
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          keep_alive: "30m",
          options: { temperature: 0.4, repeat_penalty: 1.18, num_ctx: 2048, num_predict: 700 },
          messages: [
            { role: "system", content: prompts.system },
            { role: "user", content: prompts.user },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Ollama tool request failed (${res.status}).`);
      }
      const data = (await res.json()) as { message?: { content?: string } };
      outputText = data.message?.content?.trim() || buildFallbackToolOutput(mode, retrieval.citations);
    } else if (activeProvider === "gemini") {
      const result = await generateText({
        model: getChatModel(),
        system: prompts.system,
        prompt: prompts.user,
        temperature: 0.5,
      });
      outputText = result.text.trim();
    } else {
      outputText = buildFallbackToolOutput(mode, retrieval.citations);
    }

    return Response.json({
      ok: true,
      output: outputText,
      citations: retrieval.citations,
    });
  } catch (error) {
    console.error("[api/tools] Error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to run coaching tool." },
      { status: 500 }
    );
  }
}

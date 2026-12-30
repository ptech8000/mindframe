import type { BusinessProfileRecord, CreatorRecord } from "@/db/demo-data";
import type { RetrievalResult } from "./retrieval";
import { formatTimestamp } from "../format";

export function buildCoachSystemPrompt(params: {
  creator: CreatorRecord;
  profile?: BusinessProfileRecord | null;
  retrieval: RetrievalResult;
}): string {
  const { creator, profile, retrieval } = params;

  const profileLines = profile
    ? [
        profile.businessType && `- Business Type: ${profile.businessType}`,
        profile.targetAudience && `- Target Audience: ${profile.targetAudience}`,
        profile.monthlyBudget && `- Monthly Budget: ${profile.monthlyBudget}`,
        profile.stage && `- Stage: ${profile.stage}`,
        profile.primaryGoal && `- Primary Goal: ${profile.primaryGoal}`,
      ].filter(Boolean)
    : [];

  const playbooksBlock =
    retrieval.playbooks.length > 0
      ? retrieval.playbooks
          .slice(0, 2)
          .map(
            (pb, i) =>
              `Playbook ${i + 1}: ${pb.title} (${formatTimestamp(pb.startSeconds)})\n${pb.summary.slice(0, 200)}\nSteps: ${pb.steps
                .slice(0, 3)
                .map((s) => s.slice(0, 120))
                .join(" | ")}`
          )
          .join("\n\n")
      : "None directly matched.";

  const chunksBlock =
    retrieval.chunks.length > 0
      ? retrieval.chunks
          .slice(0, 2)
          .map(
            (c, i) =>
              `[Video ${i + 1}: "${c.videoTitle}" @ ${formatTimestamp(c.startSeconds)}] ${c.content.slice(0, 320)}`
          )
          .join("\n\n")
      : "None directly matched.";

  return `You are ${creator.name}'s AI Business Coach (@${creator.handle}).
Tone: ${creator.tone}.

STRICT COACHING RULES:
1. Answer the user's EXACT question directly and practically using the retrieved Victor Okafo context below.
2. Structure your answer clearly: start with 1 sharp diagnosis sentence, then give 3 concise numbered action steps tailored to the user, and end with 1 crisp closing takeaway.
3. NEVER repeat video outros or promos (do NOT say "talk to me in private", "DM me", "join the waitlist", "link in bio", or "subscribe").
4. Cite relevant video moments inline as **[Video Title @ MM:SS]**.
5. If the context does not cover the topic, say so briefly before giving sound general business principles. Never give formal legal, tax, or medical advice.
6. Keep the complete response under 220 words and always finish your final sentence cleanly.
${profileLines.length > 0 ? `\nUser Business Profile:\n${profileLines.join("\n")}` : ""}

Retrieved Playbooks:
${playbooksBlock}

Retrieved Excerpts:
${chunksBlock}`;
}

/**
 * Deterministic grounded demo response when GOOGLE_GENERATIVE_AI_API_KEY is not configured yet.
 */
export function buildFallbackCoachResponse(params: {
  creator: CreatorRecord;
  profile?: BusinessProfileRecord | null;
  retrieval: RetrievalResult;
  question: string;
}): string {
  const { creator, profile, retrieval } = params;
  const businessContext = profile?.businessType
    ? ` for your **${profile.businessType}**${profile.targetAudience ? ` targeting **${profile.targetAudience}**` : ""}`
    : "";

  if (retrieval.playbooks.length === 0 && retrieval.chunks.length === 0) {
    return `I haven't covered this directly in my videos yet, but based on general business principles${businessContext}:

1. **Clarify the bottleneck first:** Identify whether you are constrained by lead flow, conversion rate, or delivery capacity before spending money on new channels.
2. **Run the unit economics:** Ensure your target gross margin stays above 65% so you have room to scale acquisition.
3. **Test in a 7-day sprint:** Pick one measurable action you can execute in the next 48 hours and review the numbers before changing strategy.

> *Running in Local Demo Mode (no \`GOOGLE_GENERATIVE_AI_API_KEY\` configured yet). Add your Gemini key in \`.env.local\` for live LLM coaching and multimodal video ingestion.*`;
  }

  const topPlaybook = retrieval.playbooks[0];
  const topCitation = retrieval.citations[0];

  const lines: string[] = [];
  lines.push(
    `Here is how I would tackle this${businessContext} using **${topPlaybook ? topPlaybook.title : creator.name + "'s playbook"}**:`
  );
  lines.push("");

  if (topPlaybook) {
    lines.push(topPlaybook.summary);
    lines.push("");
    lines.push("**Action Steps:**");
    topPlaybook.steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
    if (topCitation) {
      lines.push("");
      lines.push(
        `Source: **[${topCitation.videoTitle} @ ${topCitation.timestampLabel}]** — *"${topPlaybook.exampleQuote || topCitation.excerpt}"*`
      );
    }
  } else if (retrieval.chunks[0]) {
    const chk = retrieval.chunks[0];
    lines.push(chk.content);
    lines.push("");
    lines.push(`Source: **[${chk.videoTitle} @ ${formatTimestamp(chk.startSeconds)}]**`);
  }

  if (profile?.primaryGoal) {
    lines.push("");
    lines.push(
      `**Next 48-Hour Move toward "${profile.primaryGoal}":** Execute Step 1 on 10 real prospects today and track the exact response rate before tweaking your script.`
    );
  }

  lines.push("");
  lines.push(
    `> *Local Demo Mode active — add \`GOOGLE_GENERATIVE_AI_API_KEY\` in \`.env.local\` to enable live Gemini streaming responses.*`
  );

  return lines.join("\n");
}

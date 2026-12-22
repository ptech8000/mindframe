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
          .map(
            (pb, i) =>
              `### Playbook ${i + 1}: ${pb.title} (${pb.category})\nSummary: ${pb.summary}\nSteps:\n${pb.steps.map((s, idx) => `${idx + 1}. ${s}`).join("\n")}\nQuote: "${pb.exampleQuote}"\nTimestamp: ${formatTimestamp(pb.startSeconds)}-${formatTimestamp(pb.endSeconds)}`
          )
          .join("\n\n")
      : "No directly matching creator playbooks were retrieved for this specific question.";

  const chunksBlock =
    retrieval.chunks.length > 0
      ? retrieval.chunks
          .map(
            (c, i) =>
              `[Excerpt ${i + 1} | Video: "${c.videoTitle}" @ ${formatTimestamp(c.startSeconds)}]\n${c.content}`
          )
          .join("\n\n")
      : "No directly matching video transcript excerpts were retrieved.";

  return `You are the AI Business Coach for **${creator.name}** (@${creator.handle}) — ${creator.tagline}.

## Creator Persona & Voice
${creator.personaPrompt}
- Tone: ${creator.tone}
- Signature phrases (weave in naturally only when relevant, never force):
${creator.signaturePhrases.map((p) => `  - "${p}"`).join("\n")}

## Strict Guardrails & Grounding Rules
${creator.guardrails.map((g) => `- ${g}`).join("\n")}
- Ground your advice in the Creator Playbooks and Video Excerpts below.
- When referencing a concept from a video, cite it inline as **[Video Title @ MM:SS]**.
- If the retrieved context does NOT directly cover the user's question, explicitly begin by saying: "I haven't covered this directly in my videos yet, but based on general business principles..." before giving practical guidance.
- Never fabricate video titles, timestamps, or case-study numbers that are not in the retrieved context.
${
  creator.upsellCta
    ? `- Optional CTA: ${creator.upsellCta.label} (${creator.upsellCta.url}). Rule: ${creator.upsellCta.triggerHint}`
    : ""
}

## Audience User's Business Profile
${profileLines.length > 0 ? profileLines.join("\n") : "No business profile saved yet. Tailor advice practically and ask 1 crisp clarifying question if needed."}

## Retrieved Creator Playbooks (Approved)
${playbooksBlock}

## Retrieved Video Transcript Excerpts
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

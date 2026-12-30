import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  type UIMessage,
} from "ai";
import { DEFAULT_CREATOR_ID, type BusinessProfileRecord } from "@/db/demo-data";
import { getCreator, logChatQuery, upsertBusinessProfile } from "@/db/store";
import {
  getActiveLlmProvider,
  getChatModel,
  getNvidiaConfig,
  getOllamaConfig,
} from "@/lib/ai/models";
import { hybridRetrieve } from "@/lib/ai/retrieval";
import { buildCoachSystemPrompt, buildFallbackCoachResponse } from "@/lib/ai/prompt";

export const maxDuration = 60;

interface ChatRequestBody {
  messages: UIMessage[];
  creatorId?: string;
  sessionKey?: string;
  businessProfile?: BusinessProfileRecord;
}

function extractMessageText(msg: UIMessage): string {
  return msg.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join(" ")
    .trim();
}

function extractLastUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      const text = extractMessageText(messages[i]);
      if (text) return text;
    }
  }
  return "";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const messages = body.messages ?? [];
    const creatorId = body.creatorId || DEFAULT_CREATOR_ID;
    const sessionKey = body.sessionKey || "default_session";
    const businessProfile = body.businessProfile;

    const latestQuestion = extractLastUserText(messages);
    const creator = await getCreator(creatorId);

    if (businessProfile && Object.values(businessProfile).some((v) => v.trim().length > 0)) {
      await upsertBusinessProfile(creatorId, sessionKey, businessProfile).catch(() => {});
    }
    if (latestQuestion) {
      await logChatQuery(creatorId, sessionKey, latestQuestion).catch(() => {});
    }

    const retrieval = await hybridRetrieve({
      creatorId,
      query: latestQuestion || creator.tagline,
    });

    const systemPrompt = buildCoachSystemPrompt({
      creator,
      profile: businessProfile,
      retrieval,
    });

    const activeProvider = getActiveLlmProvider();

    // 0. NVIDIA NIM Free Tier (OpenAI-compatible SSE streaming, e.g. meta/llama-3.3-70b-instruct)
    if (activeProvider === "nvidia") {
      const { apiKey, baseUrl, model } = getNvidiaConfig();
      const recentHistory = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-10)
        .map((m) => ({ role: m.role, content: extractMessageText(m) }))
        .filter((m) => m.content.length > 0);

      const stream = createUIMessageStream({
        execute: async ({ writer }) => {
          if (retrieval.citations.length > 0) {
            writer.write({
              type: "data-citations",
              data: retrieval.citations,
            });
          }

          const nvRes = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model,
              messages: [{ role: "system", content: systemPrompt }, ...recentHistory],
              temperature: 0.4,
              max_tokens: 700,
              stream: true,
            }),
          });

          if (!nvRes.ok || !nvRes.body) {
            const errText = await nvRes.text().catch(() => "");
            throw new Error(`NVIDIA NIM request failed (${nvRes.status}): ${errText.slice(0, 200)}`);
          }

          const reader = nvRes.body.getReader();
          const decoder = new TextDecoder();
          const textId = `txt_${Date.now()}`;
          writer.write({ type: "text-start", id: textId });

          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payloadStr = trimmed.slice(5).trim();
              if (!payloadStr || payloadStr === "[DONE]") continue;
              try {
                const parsed = JSON.parse(payloadStr) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  writer.write({ type: "text-delta", id: textId, delta });
                }
              } catch {
                // ignore partial SSE JSON
              }
            }
          }

          writer.write({ type: "text-end", id: textId });
        },
      });

      return createUIMessageStreamResponse({ stream });
    }

    // 1. $0 Local Fine-Tuned Model via Ollama (e.g. OLLAMA_MODEL=victor-coach)
    if (activeProvider === "ollama") {
      const { baseUrl, model } = getOllamaConfig();
      const recentHistory = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-6)
        .map((m) => ({ role: m.role, content: extractMessageText(m) }))
        .filter((m) => m.content.length > 0);

      const ollamaMessages = [{ role: "system", content: systemPrompt }, ...recentHistory];

      const stream = createUIMessageStream({
        execute: async ({ writer }) => {
          // Immediately flush video citations to the UI (<200ms) while CPU begins decoding
          if (retrieval.citations.length > 0) {
            writer.write({
              type: "data-citations",
              data: retrieval.citations,
            });
          }

          const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model,
              messages: ollamaMessages,
              stream: true,
              keep_alive: "30m",
              options: {
                temperature: 0.4,
                repeat_penalty: 1.18,
                num_ctx: 2048,
                num_predict: 700,
              },
            }),
          });

          if (!ollamaRes.ok || !ollamaRes.body) {
            const errText = await ollamaRes.text().catch(() => "");
            throw new Error(
              `Ollama request failed (${ollamaRes.status}). Is Ollama running with model "${model}"? ${errText}`
            );
          }

          const reader = ollamaRes.body.getReader();
          const decoder = new TextDecoder();
          const textId = `txt_${Date.now()}`;
          writer.write({ type: "text-start", id: textId });

          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const parsed = JSON.parse(trimmed) as { message?: { content?: string } };
                const delta = parsed.message?.content;
                if (delta) {
                  writer.write({ type: "text-delta", id: textId, delta });
                }
              } catch {
                // ignore partial NDJSON line
              }
            }
          }

          writer.write({ type: "text-end", id: textId });
        },
      });

      return createUIMessageStreamResponse({ stream });
    }

    // 2. Gemini API (Free Tier or Paid) with automatic retry on transient 503 spikes
    if (activeProvider === "gemini") {
      const modelMessages = await convertToModelMessages(messages);

      const stream = createUIMessageStream({
        execute: ({ writer }) => {
          if (retrieval.citations.length > 0) {
            writer.write({
              type: "data-citations",
              data: retrieval.citations,
            });
          }

          const result = streamText({
            model: getChatModel(),
            system: systemPrompt,
            messages: modelMessages,
            temperature: 0.4,
            maxRetries: 3,
          });

          writer.merge(result.toUIMessageStream());
        },
        onError: (err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes("503") || msg.toLowerCase().includes("high demand")) {
            return "Gemini free tier hit a brief traffic spike (503). Click Send again — it usually clears in 2 seconds.";
          }
          return "Temporary model error. Please retry your message.";
        },
      });

      return createUIMessageStreamResponse({ stream });
    }

    // 3. Deterministic Local Demo Fallback (Zero external dependencies)
    const fallbackText = buildFallbackCoachResponse({
      creator,
      profile: businessProfile,
      retrieval,
      question: latestQuestion,
    });

    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        if (retrieval.citations.length > 0) {
          writer.write({
            type: "data-citations",
            data: retrieval.citations,
          });
        }

        const textId = `txt_${Date.now()}`;
        writer.write({ type: "text-start", id: textId });

        const words = fallbackText.split(/(\s+)/);
        for (const token of words) {
          writer.write({ type: "text-delta", id: textId, delta: token });
        }

        writer.write({ type: "text-end", id: textId });
      },
    });

    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    console.error("[api/chat] Error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to generate coaching response." },
      { status: 500 }
    );
  }
}

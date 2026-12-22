import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import {
  getCreator,
  getRecentQueries,
  getStorageMode,
  listPlaybooks,
  listVideos,
  updateCreatorPersona,
} from "@/db/store";
import { isGeminiConfigured } from "@/lib/ai/models";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const creatorId = searchParams.get("creatorId") || DEFAULT_CREATOR_ID;

  const [creator, videos, playbooks, recentQueries] = await Promise.all([
    getCreator(creatorId),
    listVideos(creatorId),
    listPlaybooks(creatorId),
    getRecentQueries(creatorId, 10),
  ]);

  return Response.json({
    creator,
    videos,
    playbooks,
    recentQueries,
    status: {
      storageMode: getStorageMode(),
      geminiConfigured: isGeminiConfigured(),
    },
  });
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      creatorId?: string;
      name?: string;
      tagline?: string;
      tone?: string;
      personaPrompt?: string;
      signaturePhrases?: string[];
      guardrails?: string[];
      upsellCta?: { label: string; url: string; triggerHint: string } | null;
    };

    const creatorId = body.creatorId || DEFAULT_CREATOR_ID;
    const updated = await updateCreatorPersona(creatorId, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.tagline !== undefined ? { tagline: body.tagline } : {}),
      ...(body.tone !== undefined ? { tone: body.tone } : {}),
      ...(body.personaPrompt !== undefined ? { personaPrompt: body.personaPrompt } : {}),
      ...(body.signaturePhrases !== undefined ? { signaturePhrases: body.signaturePhrases } : {}),
      ...(body.guardrails !== undefined ? { guardrails: body.guardrails } : {}),
      ...(body.upsellCta !== undefined ? { upsellCta: body.upsellCta } : {}),
    });

    return Response.json({ ok: true, creator: updated });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to update persona." },
      { status: 500 }
    );
  }
}

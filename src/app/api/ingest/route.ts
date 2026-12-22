import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { saveIngestedVideo } from "@/db/store";
import { runIngestionPipeline } from "@/lib/ai/pipeline";

export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";

    let creatorId = DEFAULT_CREATOR_ID;
    let title = "";
    let sourceType: "upload" | "youtube" | "transcript" = "transcript";
    let sourceUrl: string | null = null;
    let transcript = "";
    let mediaBuffer: Uint8Array | undefined;
    let mediaMimeType: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      creatorId = String(formData.get("creatorId") || DEFAULT_CREATOR_ID);
      title = String(formData.get("title") || "").trim();
      sourceType = (String(formData.get("sourceType") || "upload") as "upload" | "youtube" | "transcript");
      sourceUrl = formData.get("sourceUrl") ? String(formData.get("sourceUrl")).trim() : null;
      transcript = String(formData.get("transcript") || "").trim();

      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        const arrayBuf = await file.arrayBuffer();
        mediaBuffer = new Uint8Array(arrayBuf);
        mediaMimeType = file.type || "video/mp4";
        if (!title) {
          title = file.name.replace(/\.[^.]+$/, "");
        }
      }
    } else {
      const body = (await req.json()) as {
        creatorId?: string;
        title?: string;
        sourceType?: "upload" | "youtube" | "transcript";
        sourceUrl?: string | null;
        transcript?: string;
      };
      creatorId = body.creatorId || DEFAULT_CREATOR_ID;
      title = (body.title || "").trim();
      sourceType = body.sourceType || (body.sourceUrl ? "youtube" : "transcript");
      sourceUrl = body.sourceUrl?.trim() || null;
      transcript = (body.transcript || "").trim();
    }

    if (!title) {
      return Response.json({ error: "Video title is required." }, { status: 400 });
    }

    if (!transcript && !mediaBuffer) {
      return Response.json(
        {
          error:
            "Provide either a timestamped transcript or upload a video/audio file for multimodal extraction.",
        },
        { status: 400 }
      );
    }

    const result = await runIngestionPipeline({
      creatorId,
      title,
      sourceType,
      sourceUrl,
      transcript,
      mediaBuffer,
      mediaMimeType,
    });

    await saveIngestedVideo({
      video: result.video,
      chunks: result.chunks,
      playbooks: result.playbooks,
    });

    return Response.json({
      ok: true,
      video: result.video,
      chunkCount: result.chunks.length,
      playbooks: result.playbooks,
      usedGemini: result.usedGemini,
    });
  } catch (error) {
    console.error("[api/ingest] Error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Ingestion failed." },
      { status: 500 }
    );
  }
}

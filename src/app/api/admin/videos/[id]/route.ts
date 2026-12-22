import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { deleteVideo } from "@/db/store";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const creatorId = searchParams.get("creatorId") || DEFAULT_CREATOR_ID;

  const deleted = await deleteVideo(creatorId, id);
  if (!deleted) {
    return Response.json({ error: "Video not found." }, { status: 404 });
  }

  return Response.json({ ok: true });
}

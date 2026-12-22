import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { deletePlaybook, updatePlaybook } from "@/db/store";
import type { PlaybookCategory } from "@/db/schema";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json()) as {
    creatorId?: string;
    approved?: boolean;
    title?: string;
    summary?: string;
    steps?: string[];
    category?: PlaybookCategory;
    triggerContext?: string;
    exampleQuote?: string;
  };

  const creatorId = body.creatorId || DEFAULT_CREATOR_ID;
  const updated = await updatePlaybook(creatorId, id, {
    ...(body.approved !== undefined ? { approved: body.approved } : {}),
    ...(body.title !== undefined ? { title: body.title } : {}),
    ...(body.summary !== undefined ? { summary: body.summary } : {}),
    ...(body.steps !== undefined ? { steps: body.steps } : {}),
    ...(body.category !== undefined ? { category: body.category } : {}),
    ...(body.triggerContext !== undefined ? { triggerContext: body.triggerContext } : {}),
    ...(body.exampleQuote !== undefined ? { exampleQuote: body.exampleQuote } : {}),
  });

  if (!updated) {
    return Response.json({ error: "Playbook not found." }, { status: 404 });
  }

  return Response.json({ ok: true, playbook: updated });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const creatorId = searchParams.get("creatorId") || DEFAULT_CREATOR_ID;

  const deleted = await deletePlaybook(creatorId, id);
  if (!deleted) {
    return Response.json({ error: "Playbook not found." }, { status: 404 });
  }

  return Response.json({ ok: true });
}

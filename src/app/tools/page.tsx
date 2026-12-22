import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { getCreator } from "@/db/store";
import { getActiveLlmProvider } from "@/lib/ai/models";
import { CoachingTools } from "@/components/CoachingTools";

export const dynamic = "force-dynamic";

export default async function ToolsPage() {
  const creator = await getCreator(DEFAULT_CREATOR_ID);

  return <CoachingTools creator={creator} llmProvider={getActiveLlmProvider()} />;
}

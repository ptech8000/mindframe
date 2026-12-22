import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { getCreator, getStorageMode, listPlaybooks, listVideos } from "@/db/store";
import { getActiveLlmProvider } from "@/lib/ai/models";
import { CoachWorkspace } from "@/components/CoachWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [creator, videos, approvedPlaybooks] = await Promise.all([
    getCreator(DEFAULT_CREATOR_ID),
    listVideos(DEFAULT_CREATOR_ID),
    listPlaybooks(DEFAULT_CREATOR_ID, { approvedOnly: true }),
  ]);

  return (
    <CoachWorkspace
      creator={creator}
      approvedPlaybookCount={approvedPlaybooks.length}
      videoCount={videos.length}
      storageMode={getStorageMode()}
      llmProvider={getActiveLlmProvider()}
    />
  );
}

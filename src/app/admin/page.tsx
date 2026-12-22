import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import {
  getCreator,
  getRecentQueries,
  getStorageMode,
  listPlaybooks,
  listVideos,
} from "@/db/store";
import { isGeminiConfigured } from "@/lib/ai/models";
import { AdminStudio } from "@/components/AdminStudio";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [creator, videos, playbooks, recentQueries] = await Promise.all([
    getCreator(DEFAULT_CREATOR_ID),
    listVideos(DEFAULT_CREATOR_ID),
    listPlaybooks(DEFAULT_CREATOR_ID),
    getRecentQueries(DEFAULT_CREATOR_ID, 10),
  ]);

  return (
    <AdminStudio
      initialData={{
        creator,
        videos,
        playbooks,
        recentQueries,
        status: {
          storageMode: getStorageMode(),
          geminiConfigured: isGeminiConfigured(),
        },
      }}
    />
  );
}

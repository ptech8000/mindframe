import { embed, embedMany } from "ai";
import { getEmbeddingModel, isGeminiConfigured } from "./models";

export async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!isGeminiConfigured() || !text.trim()) {
    return null;
  }

  try {
    const { embedding } = await embed({
      model: getEmbeddingModel(),
      value: text.slice(0, 8000),
    });
    return embedding;
  } catch (err) {
    console.warn("[embeddings] Failed to generate single embedding:", err);
    return null;
  }
}

export async function generateEmbeddings(texts: string[]): Promise<Array<number[] | null>> {
  if (!isGeminiConfigured() || texts.length === 0) {
    return texts.map(() => null);
  }

  try {
    const { embeddings } = await embedMany({
      model: getEmbeddingModel(),
      values: texts.map((t) => t.slice(0, 8000)),
    });
    return embeddings;
  } catch (err) {
    console.warn("[embeddings] Failed to generate batch embeddings:", err);
    return texts.map(() => null);
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

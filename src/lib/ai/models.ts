import { google } from "@ai-sdk/google";

export function isGeminiConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_GENERATIVE_AI_API_KEY &&
      process.env.GOOGLE_GENERATIVE_AI_API_KEY.trim().length > 0
  );
}

export function isOllamaConfigured(): boolean {
  return Boolean(process.env.OLLAMA_MODEL && process.env.OLLAMA_MODEL.trim().length > 0);
}

export function getOllamaConfig() {
  return {
    baseUrl: (process.env.OLLAMA_BASE_URL?.trim() || "http://localhost:11434").replace(/\/$/, ""),
    model: process.env.OLLAMA_MODEL?.trim() || "victor-coach",
  };
}

export function getActiveLlmProvider(): "ollama" | "gemini" | "demo" {
  const preferred = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (preferred === "gemini" && isGeminiConfigured()) return "gemini";
  if (preferred === "ollama" && isOllamaConfigured()) return "ollama";
  if (isGeminiConfigured()) return "gemini";
  if (isOllamaConfigured()) return "ollama";
  return "demo";
}

export function getChatModel() {
  const modelId = process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.5-flash-lite";
  return google(modelId);
}

export function getExtractionModel() {
  const modelId = process.env.GEMINI_EXTRACTION_MODEL?.trim() || "gemini-3.5-flash-lite";
  return google(modelId);
}

export function getEmbeddingModel() {
  const modelId = process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  return google.textEmbeddingModel(modelId);
}

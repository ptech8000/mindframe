import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DEFAULT_CREATOR_ID } from "@/db/demo-data";
import { getCreator, saveIngestedVideo } from "@/db/store";

const FEEDBACK_LOG_PATH = path.join(process.cwd(), ".mindframe-feedback.json");
const FEEDBACK_SFT_PATH = path.join(process.cwd(), "training", "data", "feedback_sft.jsonl");

export interface FeedbackEntry {
  id: string;
  creatorId: string;
  rating: "up" | "down";
  question: string;
  answer: string;
  correction?: string;
  createdAt: string;
}

function readFeedbackLog(): FeedbackEntry[] {
  try {
    if (!fs.existsSync(FEEDBACK_LOG_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(FEEDBACK_LOG_PATH, "utf-8"));
    return Array.isArray(parsed) ? (parsed as FeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const entries = readFeedbackLog();
  return NextResponse.json({
    total: entries.length,
    upCount: entries.filter((e) => e.rating === "up").length,
    downCount: entries.filter((e) => e.rating === "down").length,
    entries: entries.slice(0, 25),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      creatorId?: string;
      rating?: "up" | "down";
      question?: string;
      answer?: string;
      correction?: string;
    };

    const rating = body.rating;
    const question = (body.question || "").trim();
    const answer = (body.answer || "").trim();
    const correction = (body.correction || "").trim();
    const creatorId = body.creatorId || DEFAULT_CREATOR_ID;

    if ((rating !== "up" && rating !== "down") || !question || !answer) {
      return NextResponse.json(
        { error: "rating ('up' | 'down'), question, and answer are required." },
        { status: 400 }
      );
    }

    const entry: FeedbackEntry = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      creatorId,
      rating,
      question,
      answer,
      ...(correction ? { correction } : {}),
      createdAt: new Date().toISOString(),
    };

    const existing = readFeedbackLog();
    existing.unshift(entry);
    fs.writeFileSync(FEEDBACK_LOG_PATH, JSON.stringify(existing.slice(0, 500), null, 2), "utf-8");

    // Self-Improvement Loop:
    // 1. Append verified 👍 replies OR 👎 corrected replies to `training/data/feedback_sft.jsonl`
    //    so `build_dataset.py` automatically trains on them in the next fine-tune!
    const goldenAnswer = rating === "up" ? answer : correction;
    if (goldenAnswer.length >= 20) {
      const creator = await getCreator(creatorId);
      const chatml = {
        messages: [
          { role: "system", content: creator.personaPrompt },
          { role: "user", content: question },
          { role: "assistant", content: goldenAnswer },
        ],
      };
      fs.mkdirSync(path.dirname(FEEDBACK_SFT_PATH), { recursive: true });
      fs.appendFileSync(FEEDBACK_SFT_PATH, JSON.stringify(chatml) + "\n", "utf-8");

      // 2. Instant Live Self-Improvement via RAG: if the user/creator supplied a correction,
      //    promote it immediately into an approved Playbook so the coach learns right now!
      if (rating === "down" && correction.length >= 25) {
        const pbId = `pb_learned_${Date.now()}`;
        await saveIngestedVideo({
          video: {
            id: `vid_learned_${Date.now()}`,
            creatorId,
            title: `Learned Coaching Correction: ${question.slice(0, 60)}`,
            sourceType: "transcript",
            sourceUrl: null,
            durationSeconds: 30,
            status: "ready",
            rawTranscript: `[00:00] Q: ${question}\nA: ${correction}`,
            summary: correction.slice(0, 200),
            createdAt: new Date().toISOString(),
          },
          chunks: [],
          playbooks: [
            {
              id: pbId,
              creatorId,
              videoId: null,
              category: "framework",
              title: `Learned: ${question.slice(0, 72)}`,
              summary: correction,
              steps: [correction],
              triggerContext: question,
              exampleQuote: correction.slice(0, 180),
              startSeconds: 0,
              endSeconds: 0,
              approved: true,
              embedding: null,
            },
          ],
        }).catch(() => {});
      }
    }

    return NextResponse.json({
      ok: true,
      learnedImmediately: rating === "down" && correction.length >= 25,
      savedForNextTraining: goldenAnswer.length >= 20,
    });
  } catch (error) {
    console.error("[api/feedback] Error:", error);
    return NextResponse.json({ error: "Failed to save feedback." }, { status: 500 });
  }
}

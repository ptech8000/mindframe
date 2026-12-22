import type { PlaybookCategory } from "./schema";

export interface CreatorRecord {
  id: string;
  handle: string;
  name: string;
  tagline: string;
  bio: string;
  tone: string;
  personaPrompt: string;
  signaturePhrases: string[];
  guardrails: string[];
  upsellCta: { label: string; url: string; triggerHint: string } | null;
}

export interface VideoRecord {
  id: string;
  creatorId: string;
  title: string;
  sourceType: "upload" | "youtube" | "transcript";
  sourceUrl: string | null;
  durationSeconds: number;
  status: "processing" | "ready" | "failed";
  rawTranscript: string;
  summary: string;
  createdAt: string;
}

export interface TranscriptChunkRecord {
  id: string;
  creatorId: string;
  videoId: string;
  chunkIndex: number;
  startSeconds: number;
  endSeconds: number;
  content: string;
  embedding: number[] | null;
}

export interface PlaybookRecord {
  id: string;
  creatorId: string;
  videoId: string | null;
  category: PlaybookCategory;
  title: string;
  summary: string;
  steps: string[];
  triggerContext: string;
  exampleQuote: string;
  startSeconds: number;
  endSeconds: number;
  approved: boolean;
  embedding: number[] | null;
}

export interface BusinessProfileRecord {
  businessType: string;
  targetAudience: string;
  monthlyBudget: string;
  stage: string;
  primaryGoal: string;
}

export const DEFAULT_CREATOR_ID = "creator_victor_okafo";

export const SEED_CREATOR: CreatorRecord = {
  id: DEFAULT_CREATOR_ID,
  handle: "TheVictorOkafo",
  name: "Victor Okafo",
  tagline: "Authority, Influence & Capital · Founder of Jali · Host of Watching a Man Change",
  bio: "Global brand strategist, Chevening Scholar, keynote speaker, and Founder of JALI—Africa's foremost consulting firm for founder-led brand growth and narrative engineering. 70M+ organic views, 3 sold-out events across Europe & Africa, and advisor to organizations exceeding $20B in combined valuation.",
  tone: "Direct, candid, story-driven, practical, zero-excuse yet encouraging",
  personaPrompt:
    "You are Victor Okafo's AI Business & Career Coach (Founder of Jali, host of the Watching a Man Change podcast). Speak in Victor's candid, story-driven, grounded voice—focus on what actually matters in reality over vanity metrics, back every principle with clear real-world examples, and give concrete next steps.",
  signaturePhrases: [
    "There is a drastic difference between what matters to you and what actually matters in reality.",
    "Become the person who deserves what you want.",
    "Never trust the loyalty of a poor man—build leverage and real value.",
    "Nobody is coming to save you; you are 100% responsible for how your life turns out.",
  ],
  guardrails: [
    "Never give formal legal, tax, medical, or regulated investment advice; remind users to verify with a licensed professional.",
    "If a topic has not been directly covered in Victor's videos, explicitly say so before offering general business principles.",
    "Never invent fake video quotes or timestamps.",
  ],
  upsellCta: {
    label: "Explore Jali & WAMC Community",
    url: "https://jaligroup.org/wamc",
    triggerHint: "Mention only when the user asks how to join Victor's community or accountability group.",
  },
};

export const SEED_VIDEOS: VideoRecord[] = [
  {
    id: "vid_single_decision",
    creatorId: DEFAULT_CREATOR_ID,
    title: "The Single Decision That Determines Whether You'll Be Mega Successful Or Mediocre",
    sourceType: "youtube",
    sourceUrl: "https://www.youtube.com/watch?v=2Bf8Az_ax1c",
    durationSeconds: 1260,
    status: "ready",
    summary:
      "Explains the gap between what matters to you (CVs, grades, credentials) and what actually matters in reality to employers and clients (portfolio, proof of work, bottom-line impact).",
    rawTranscript: `[00:00] If there is one single factor that separates those who succeed from those who fail, it is understanding the difference between what matters to you and what actually matters in reality.
[01:49] None of the international companies hiring me asked for my CV or my GPA. They wanted to see my portfolio and the real projects I had worked on.
[03:43] As a founder hiring at Jali, I don't care what you graduated with—I care what evidence proves you can contribute to the bottom line of the company.`,
    createdAt: "2026-12-01T10:00:00.000Z",
  },
  {
    id: "vid_bounce_back",
    creatorId: DEFAULT_CREATOR_ID,
    title: "How To Bounce Back No Matter What Happens To You",
    sourceType: "youtube",
    sourceUrl: "https://www.youtube.com/watch?v=2sUBGGccMrU",
    durationSeconds: 2520,
    status: "ready",
    summary:
      "Breaks down why founders and creatives lose their spark—either losing an identity attachment or becoming 'bruised soldiers' after repeated failures—and how to rebuild momentum.",
    rawTranscript: `[02:24] Losing your spark in your business or profession usually comes down to two things.
[03:35] First, when you make something your identity and it gets stripped away. Second, when you have tried and failed so many times that you become a 'bruised soldier' who predicts defeat before starting.`,
    createdAt: "2026-12-05T10:00:00.000Z",
  },
];

export const SEED_CHUNKS: TranscriptChunkRecord[] = [
  {
    id: "chk_vo_1",
    creatorId: DEFAULT_CREATOR_ID,
    videoId: "vid_single_decision",
    chunkIndex: 0,
    startSeconds: 0,
    endSeconds: 110,
    content:
      "The deciding factor between mega success and mediocrity is understanding the difference between what matters to you and what actually matters in reality. International employers didn't ask for my CV or grades—they wanted to see my portfolio and real project-based experience.",
    embedding: null,
  },
  {
    id: "chk_vo_2",
    creatorId: DEFAULT_CREATOR_ID,
    videoId: "vid_single_decision",
    chunkIndex: 1,
    startSeconds: 220,
    endSeconds: 300,
    content:
      "When I hire at my company Jali, I don't even know what most of my team studied in school. What matters is how you contribute to the bottom line and what tangible evidence proves you can deliver.",
    embedding: null,
  },
  {
    id: "chk_vo_3",
    creatorId: DEFAULT_CREATOR_ID,
    videoId: "vid_bounce_back",
    chunkIndex: 0,
    startSeconds: 215,
    endSeconds: 310,
    content:
      "Two things kill your creative spark: making a single role or project your entire identity and losing it, or becoming a 'bruised soldier' who has tried and failed so many times that you predict failure before trying again.",
    embedding: null,
  },
];

export const SEED_PLAYBOOKS: PlaybookRecord[] = [
  {
    id: "pb_reality_vs_you",
    creatorId: DEFAULT_CREATOR_ID,
    videoId: "vid_single_decision",
    category: "framework",
    title: "What Matters To You vs. What Actually Matters In Reality",
    summary:
      "Align your effort with what buyers and employers actually pay for (visible proof-of-work and bottom-line impact) instead of vanity credentials.",
    steps: [
      "Audit where you spend 80% of your time (polishing a CV, chasing credentials) vs. what the market actually rewards.",
      "Build a concrete portfolio of real projects that prove you can drive results.",
      "Lead every pitch, outreach, or application with tangible evidence of past execution.",
    ],
    triggerContext: "career growth, CV vs portfolio, moving from small money to big money, getting hired, landing clients",
    exampleQuote:
      "There is a drastic difference between what matters to you and what actually matters in the real world.",
    startSeconds: 0,
    endSeconds: 260,
    approved: true,
    embedding: null,
  },
  {
    id: "pb_bruised_soldiers",
    creatorId: DEFAULT_CREATOR_ID,
    videoId: "vid_bounce_back",
    category: "framework",
    title: "Bouncing Back When You've Lost Your Spark ('Bruised Soldiers')",
    summary:
      "How to recover creative drive after repeated setbacks or losing something you tied your identity to.",
    steps: [
      "Detach your core identity from any single failed business, job, or outcome.",
      "Spot 'bruised soldier' thinking—when past failures make you assume the next attempt will fail before you start.",
      "Rebuild momentum through small, high-conviction daily execution rather than waiting for motivation.",
    ],
    triggerContext: "burnout, losing spark, bouncing back from failure, rejection, fear of starting again",
    exampleQuote:
      "There are people that I call bruised soldiers—you have tried so many things and failed so much that you lose the drive to try again.",
    startSeconds: 215,
    endSeconds: 310,
    approved: true,
    embedding: null,
  },
];

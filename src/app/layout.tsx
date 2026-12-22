import type { Metadata } from "next";
import Link from "next/link";
import { BrainCircuit, MessageSquareText, SlidersHorizontal, Wrench } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { HeaderAuthControls } from "@/components/HeaderAuthControls";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mindframe — Creator-Branded Business AI Coach",
  description:
    "Turn a creator's video library into an interactive, grounded AI Business Coach with video timestamp citations.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSessionUser();
  const initialUser = session
    ? {
        id: session.userId,
        email: session.email,
        name: session.name,
        role: session.role,
      }
    : null;

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-indigo-500/30">
        <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                <BrainCircuit className="h-4 w-4" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold tracking-tight text-white">Mindframe</span>
                <span className="hidden rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 sm:inline-block">
                  Phase 1 MVP
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-1.5">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-indigo-400" />
                AI Coach
              </Link>
              <Link
                href="/tools"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
              >
                <Wrench className="h-3.5 w-3.5 text-amber-400" />
                Coaching Tools
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
                Creator Studio
              </Link>
              <div className="ml-2 border-l border-zinc-800 pl-3">
                <HeaderAuthControls initialUser={initialUser} />
              </div>
            </nav>
          </div>
        </header>

        <main>{children}</main>
      </body>
    </html>
  );
}

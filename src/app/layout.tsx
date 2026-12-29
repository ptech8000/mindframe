import type { Metadata } from "next";
import Link from "next/link";
import { Instrument_Serif, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { BrainCircuit } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { HeaderAuthControls } from "@/components/HeaderAuthControls";
import { NavLinks } from "@/components/NavLinks";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-serif",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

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
    <html lang="en" className={`dark ${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-screen text-zinc-100 antialiased selection:bg-amber-400/25 selection:text-amber-100">
        <header className="glass-panel sticky top-0 z-30 border-b border-white/[0.07]">
          <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
            {/* Brand */}
            <Link href="/" className="group flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-zinc-950 shadow-md shadow-amber-500/20 transition group-hover:scale-105">
                <BrainCircuit className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-white">Mindframe</span>
                <span className="hidden rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-300 md:inline-block">
                  Victor Okafo AI
                </span>
              </div>
            </Link>

            {/* Centered Segmented Pill Navigation */}
            <nav className="flex items-center">
              <NavLinks />
            </nav>

            {/* Right Auth Controls */}
            <div className="flex items-center">
              <HeaderAuthControls initialUser={initialUser} />
            </div>
          </div>
        </header>

        <main>{children}</main>
      </body>
    </html>
  );
}

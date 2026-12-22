"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, SlidersHorizontal, User, X } from "lucide-react";
import { AuthForm, type AuthUser } from "./AuthForm";

export function HeaderAuthControls({ initialUser }: { initialUser: AuthUser | null }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [modalMode, setModalMode] = useState<"signup" | "login" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleAuthSuccess = (nextUser: AuthUser) => {
    setUser(nextUser);
    setModalMode(null);
    router.refresh();
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.refresh();
  };

  const initials = user
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "";

  return (
    <>
      {user ? (
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 py-1 pl-1.5 pr-3 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
              {initials || <User className="h-3.5 w-3.5" />}
            </span>
            <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-zinc-800 bg-zinc-900 p-2 shadow-2xl shadow-black/60">
                <div className="border-b border-zinc-800 px-3 py-2">
                  <div className="truncate text-xs font-semibold text-white">{user.name}</div>
                  <div className="truncate text-[11px] text-zinc-400">{user.email}</div>
                  <span className="mt-1.5 inline-block rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium capitalize text-indigo-300">
                    {user.role === "creator" ? "Creator Account" : "Free Member"}
                  </span>
                </div>

                <div className="mt-1 space-y-0.5">
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
                    Creator Studio
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-300 transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModalMode("login")}
            className="rounded-full border border-zinc-700 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-900 hover:text-white"
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => setModalMode("signup")}
            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
          >
            Sign up for free
          </button>
        </div>
      )}

      {/* ChatGPT-Style Centered Auth Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="relative flex w-full max-w-md flex-col items-center rounded-3xl border border-zinc-800 bg-zinc-900 px-7 py-8 shadow-2xl shadow-black/70">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <AuthForm
              initialMode={modalMode}
              onSuccess={handleAuthSuccess}
              onContinueAsGuest={() => setModalMode(null)}
            />
          </div>
        </div>
      )}
    </>
  );
}

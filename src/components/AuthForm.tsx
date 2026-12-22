"use client";

import { useState } from "react";
import { BrainCircuit, Eye, EyeOff, Loader2, Sparkles, UserCheck } from "lucide-react";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "audience" | "creator";
}

interface AuthFormProps {
  initialMode?: "signup" | "login";
  onSuccess: (user: AuthUser) => void;
  onContinueAsGuest?: () => void;
}

export function AuthForm({
  initialMode = "signup",
  onSuccess,
  onContinueAsGuest,
}: AuthFormProps) {
  const [mode, setMode] = useState<"signup" | "login">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"audience" | "creator">("audience");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === "signup";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = isSignup ? "/api/auth/register" : "/api/auth/login";
      const payload = isSignup ? { name, email, password, role } : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { ok?: boolean; user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Authentication failed.");
      }

      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-sm">
      {/* Centered Brand Header (ChatGPT-style) */}
      <div className="flex flex-col items-center text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-zinc-950 shadow-lg shadow-white/10">
          <BrainCircuit className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          {isSignup ? "Create your account" : "Welcome back"}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
          {isSignup
            ? "Save your business profile, coaching threads, and custom creator playbooks."
            : "Log in to continue coaching with Victor Okafo's AI Business Coach."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
        {isSignup && (
          <>
            {/* Audience vs Creator Role Switcher */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              <button
                type="button"
                onClick={() => setRole("audience")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  role === "audience"
                    ? "bg-zinc-800 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                I want coaching
              </button>
              <button
                type="button"
                onClick={() => setRole("creator")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  role === "creator"
                    ? "bg-zinc-800 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                I&apos;m a creator
              </button>
            </div>

            <div>
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-4 py-3 text-sm text-white placeholder:text-zinc-500 transition focus:border-white focus:outline-none"
              />
            </div>
          </>
        )}

        <div>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-4 py-3 text-sm text-white placeholder:text-zinc-500 transition focus:border-white focus:outline-none"
          />
        </div>

        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            required
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isSignup ? "Password (min. 6 characters)" : "Password"}
            className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-4 py-3 pr-10 text-sm text-white placeholder:text-zinc-500 transition focus:border-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            tabIndex={-1}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {isSignup ? "Creating account..." : "Logging in..."}
            </>
          ) : isSignup ? (
            "Continue"
          ) : (
            "Log in"
          )}
        </button>
      </form>

      <div className="mt-5 text-center text-xs text-zinc-400">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className="font-medium text-white underline-offset-4 hover:underline"
            >
              Log in
            </button>
          </>
        ) : (
          <>
            Don&apos;t have an account?{" "}
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className="font-medium text-white underline-offset-4 hover:underline"
            >
              Sign up
            </button>
          </>
        )}
      </div>

      {onContinueAsGuest && (
        <div className="mt-4 border-t border-zinc-800/80 pt-4 text-center">
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="text-xs text-zinc-500 transition hover:text-zinc-300"
          >
            Stay logged out
          </button>
        </div>
      )}
    </div>
  );
}

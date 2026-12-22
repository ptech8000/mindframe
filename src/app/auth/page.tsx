"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthForm, type AuthUser } from "@/components/AuthForm";

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "login" ? "login" : "signup";

  const handleSuccess = (user: AuthUser) => {
    router.push(user.role === "creator" ? "/admin" : "/");
    router.refresh();
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center rounded-3xl border border-zinc-800/90 bg-zinc-900/60 px-7 py-9 shadow-2xl shadow-black/50">
        <AuthForm initialMode={initialMode} onSuccess={handleSuccess} />
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthPageInner />
    </Suspense>
  );
}

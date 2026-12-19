"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GraduationCap, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f6f9] px-5">
      <section className="w-full max-w-md rounded-xl border border-[#dde5ed] bg-white p-8 shadow-[0_12px_40px_rgba(16,42,67,.10)]">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-[#102a43]">
            <GraduationCap className="h-7 w-7 text-[#e0c276]" />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#c7a34b]">Nyamata High School</p>
          <h1 className="mt-2 text-xl font-bold text-[#102a43]">Examination Management</h1>
        </div>

        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setLoading(true);
            setError("");
            try {
              const supabase = createClient();
              const { error: signInError } = await supabase.auth.signInWithPassword({
                email,
                password,
              });
              if (signInError) throw signInError;
              router.replace(searchParams.get("next") || "/");
              router.refresh();
            } catch (signInError) {
              setError(signInError instanceof Error ? signInError.message : "Unable to sign in.");
            } finally {
              setLoading(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="email" className="text-sm font-semibold text-[#486581]">Email address</label>
            <input
              id="email"
              type="email"
              suppressHydrationWarning
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 h-11 w-full rounded-md border border-[#cbd5e1] px-3 text-sm outline-none focus:border-[#c7a34b]"
            />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-semibold text-[#486581]">Password</label>
            <input
              id="password"
              type="password"
              suppressHydrationWarning
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 h-11 w-full rounded-md border border-[#cbd5e1] px-3 text-sm outline-none focus:border-[#c7a34b]"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#102a43] text-sm font-semibold text-white disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-[#f3f6f9]">Loading...</main>}>
      <LoginForm />
    </Suspense>
  );
}

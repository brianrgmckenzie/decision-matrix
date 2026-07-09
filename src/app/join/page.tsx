"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/anon-auth";

function JoinForm() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<"idle" | "joining" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("joining");
    setError(null);
    try {
      await ensureSession(supabase);
      const { error } = await supabase.rpc("join_session", {
        p_join_code: code.trim(),
        p_display_name: name.trim(),
      });
      if (error) throw error;
      router.push(`/score/${code.trim().toUpperCase()}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't join that session.",
      );
      setStatus("error");
    }
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-surface border border-border rounded-sm shadow-sm p-8">
        <div className="text-xs font-semibold tracking-wide text-muted-strong mb-2">
          JOIN A SESSION
        </div>
        <h1 className="text-xl font-semibold tracking-tight mb-6">
          Enter the room&apos;s code
        </h1>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <input
            required
            placeholder="Join code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="h-11 rounded-lg border border-border px-3 text-lg tracking-widest font-semibold text-center uppercase outline-none focus:border-accent"
            maxLength={6}
          />
          <input
            required
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-lg border border-border px-3 text-sm outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={status === "joining"}
            className="h-11 rounded-lg bg-accent text-white text-sm font-semibold disabled:opacity-60"
          >
            {status === "joining" ? "Joining…" : "Join"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      </div>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinForm />
    </Suspense>
  );
}

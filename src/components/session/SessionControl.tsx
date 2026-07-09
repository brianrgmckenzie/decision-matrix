"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type ParticipantProgress = {
  id: string;
  display_name: string;
  submitted_at: string | null;
  done_count: number;
};

type Progress = {
  total_criteria: number;
  participants: ParticipantProgress[];
};

export function SessionControl({
  sessionId,
  joinCode,
  initialStatus,
  impactStatement,
}: {
  sessionId: string;
  joinCode: string;
  initialStatus: "open" | "revealed" | "closed";
  impactStatement: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [status, setStatus] = useState(initialStatus);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [stage, setStage] = useState<"idle" | "confirm" | "revealing">("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refetch = useCallback(async () => {
    const { data } = await supabase.rpc("get_session_progress", {
      p_session_id: sessionId,
    });
    setProgress(data as unknown as Progress);
  }, [supabase, sessionId]);

  useEffect(() => {
    let cancelled = false;
    supabase
      .rpc("get_session_progress", { p_session_id: sessionId })
      .then(({ data }) => {
        if (!cancelled) setProgress(data as unknown as Progress);
      });

    const channel = supabase
      .channel(`session-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          if (debounceRef.current) clearTimeout(debounceRef.current);
          debounceRef.current = setTimeout(refetch, 350);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [supabase, sessionId, refetch]);

  const participants = progress?.participants ?? [];
  const total = participants.length;
  const finished = participants.filter((p) => p.submitted_at).length;
  const coveragePct = total ? Math.round((finished / total) * 100) : 0;
  const stillScoring = total - finished;

  const circumference = 2 * Math.PI * 42;
  const dash = (coveragePct / 100) * circumference;

  async function doReveal() {
    setStage("revealing");
    const { error } = await supabase.rpc("reveal_session", {
      p_session_id: sessionId,
    });
    if (!error) {
      setStatus("revealed");
    }
    setStage("idle");
  }

  function onRevealClick() {
    if (stillScoring > 0) {
      setStage("confirm");
    } else {
      doReveal();
    }
  }

  return (
    <main className="flex-1 p-6 md:p-12">
      <div className="max-w-2xl mx-auto">
        <div className="text-xs font-semibold tracking-wide text-muted-strong mb-2">
          SESSION CONTROL — FACILITATOR VIEW
        </div>

        <div className="bg-surface border border-border rounded-sm shadow-sm">
          <div className="px-8 pt-6 pb-6 border-b border-border">
            <div className="text-xl font-semibold tracking-tight truncate">
              {impactStatement || "Untitled decision"}
            </div>
            <div className="text-sm text-muted mt-1">
              Join code <span className="font-mono font-semibold text-foreground tracking-widest">{joinCode}</span>
              {" · "}
              {status === "revealed" ? "revealed" : "live · updating as people submit"}
            </div>
          </div>

          <div className="px-8 py-8 flex flex-col gap-8">
            <div className="flex items-center gap-6">
              <svg width="100" height="100" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" fill="none" stroke="var(--track)" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference}`}
                  transform="rotate(-90 50 50)"
                />
                <text x="50" y="55" textAnchor="middle" fontSize="20" fontWeight={600} fill="var(--foreground)">
                  {coveragePct}%
                </text>
              </svg>
              <div>
                <div className="text-2xl font-semibold tracking-tight">
                  {finished} / {total}
                </div>
                <div className="text-sm text-muted">participants finished</div>
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-3">Roster</div>
              <div className="flex flex-col gap-3">
                {participants.map((p) => {
                  const pct = progress!.total_criteria
                    ? Math.round((p.done_count / progress!.total_criteria) * 100)
                    : 0;
                  return (
                    <div key={p.id} className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-semibold shrink-0">
                        {initials(p.display_name)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium truncate">{p.display_name}</span>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                              p.submitted_at
                                ? "bg-accent/10 text-accent"
                                : "bg-background text-muted"
                            }`}
                          >
                            {p.submitted_at ? "finished" : "scoring"}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-track overflow-hidden mt-1.5">
                          <div
                            className="h-full bg-accent rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
                {total === 0 && (
                  <p className="text-sm text-muted">
                    Nobody has joined yet — share the code above.
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-border pt-6">
              {status === "revealed" ? (
                <Link
                  href={`/results/${joinCode}`}
                  className="h-11 px-5 rounded-lg bg-accent text-white text-sm font-semibold inline-flex items-center justify-center"
                >
                  Open results
                </Link>
              ) : stage === "confirm" ? (
                <div className="bg-background rounded-lg p-4">
                  <p className="text-sm mb-3">
                    {stillScoring} {stillScoring === 1 ? "person is" : "people are"}{" "}
                    still scoring. Reveal anyway?
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={doReveal}
                      className="h-9 px-4 rounded-lg bg-accent text-white text-xs font-semibold"
                    >
                      Reveal now
                    </button>
                    <button
                      onClick={() => setStage("idle")}
                      className="h-9 px-4 rounded-lg text-xs font-semibold text-muted"
                    >
                      Wait
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={onRevealClick}
                  disabled={stage === "revealing" || total === 0}
                  className="h-11 px-5 rounded-lg bg-accent text-white text-sm font-semibold disabled:opacity-50"
                >
                  {stage === "revealing" ? "Revealing…" : "Reveal results to the room"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

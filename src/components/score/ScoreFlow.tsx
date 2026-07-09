"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/anon-auth";
import type { Database } from "@/lib/supabase/database.types";

type Criterion = Database["public"]["Tables"]["criteria"]["Row"];
type OptionRow = Database["public"]["Tables"]["options"]["Row"];

type ScoreEntry = { value: number | null; unsure: boolean };
type ScoreMap = Record<string, ScoreEntry>;

function key(criterionId: string, optionId: string) {
  return `${criterionId}:${optionId}`;
}

export function ScoreFlow({ joinCode }: { joinCode: string }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [phase, setPhase] = useState<
    "loading" | "ready" | "submitted" | "error"
  >("loading");
  const [error, setError] = useState<string | null>(null);
  const [impactStatement, setImpactStatement] = useState("");
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [scores, setScores] = useState<ScoreMap>({});
  const [ci, setCi] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const pending = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        await ensureSession(supabase);
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;

        const { data: resolved, error: resolveError } = await supabase.rpc(
          "resolve_join_code",
          { p_join_code: joinCode },
        );
        if (resolveError) throw resolveError;
        const session = resolved?.[0];
        if (!session) throw new Error("That session couldn't be found.");

        const { data: participant } = await supabase
          .from("participants")
          .select("*")
          .eq("session_id", session.session_id)
          .eq("user_id", userId!)
          .maybeSingle();

        if (!participant) {
          router.replace(`/join?code=${joinCode}`);
          return;
        }

        const [{ data: decision }, { data: criteriaData }, { data: optionsData }, { data: scoresData }] =
          await Promise.all([
            supabase
              .from("decisions")
              .select("impact_statement")
              .eq("id", session.decision_id)
              .single(),
            supabase
              .from("criteria")
              .select("*")
              .eq("decision_id", session.decision_id)
              .order("category")
              .order("position"),
            supabase
              .from("options")
              .select("*")
              .eq("decision_id", session.decision_id)
              .order("position"),
            supabase
              .from("scores")
              .select("*")
              .eq("participant_id", participant.id),
          ]);

        if (cancelled) return;

        const orderedOptions = [...(optionsData ?? [])].sort((a, b) => {
          const ia = participant.option_order.indexOf(a.id);
          const ib = participant.option_order.indexOf(b.id);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });

        const scoreMap: ScoreMap = {};
        for (const s of scoresData ?? []) {
          scoreMap[key(s.criterion_id, s.option_id)] = {
            value: s.value,
            unsure: s.unsure,
          };
        }

        setImpactStatement(decision?.impact_statement ?? "");
        setParticipantId(participant.id);
        setCriteria(criteriaData ?? []);
        setOptions(orderedOptions);
        setScores(scoreMap);
        setPhase(participant.submitted_at ? "submitted" : "ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Something went wrong.");
        setPhase("error");
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinCode]);

  function setScore(criterionId: string, optionId: string, entry: ScoreEntry) {
    if (!participantId) return;
    const k = key(criterionId, optionId);
    setScores((prev) => ({ ...prev, [k]: entry }));

    const existing = timers.current.get(k);
    if (existing) clearTimeout(existing);
    pending.current += 1;
    setSaveState("saving");
    const timer = setTimeout(async () => {
      await supabase.from("scores").upsert(
        {
          participant_id: participantId,
          criterion_id: criterionId,
          option_id: optionId,
          value: entry.unsure ? null : entry.value,
          unsure: entry.unsure,
        },
        { onConflict: "participant_id,criterion_id,option_id" },
      );
      pending.current -= 1;
      if (pending.current <= 0) setSaveState("saved");
    }, 400);
    timers.current.set(k, timer);
  }

  async function submit() {
    if (!participantId) return;
    await supabase.rpc("submit_scores", { p_participant_id: participantId });
    setPhase("submitted");
  }

  if (phase === "loading") {
    return <CenteredMessage text="Loading…" />;
  }
  if (phase === "error") {
    return <CenteredMessage text={error ?? "Something went wrong."} />;
  }
  if (phase === "submitted") {
    return (
      <CenteredCard>
        <div className="text-lg font-semibold mb-2">Scores submitted</div>
        <p className="text-sm text-muted mb-6">
          Thanks — the facilitator will reveal results once everyone&apos;s
          done.
        </p>
        <button
          onClick={() => setPhase("ready")}
          className="h-10 px-4 rounded-lg border border-border text-sm font-semibold"
        >
          Review my scores
        </button>
      </CenteredCard>
    );
  }

  if (criteria.length === 0 || options.length === 0) {
    return <CenteredMessage text="The facilitator hasn't finished setting up this decision yet." />;
  }

  const criterion = criteria[ci];
  const total = criteria.length;
  const ratedCount = options.filter(
    (o) => scores[key(criterion.id, o.id)] !== undefined,
  ).length;
  const progressPct = total ? Math.round(((ci + 1) / total) * 100) : 0;
  const isLast = ci === total - 1;

  return (
    <main className="flex-1 flex items-start justify-center p-4 md:p-10">
      <div className="w-full max-w-sm bg-surface border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>🔒 private to you</span>
            <span
              className={`font-semibold ${
                saveState === "saved" ? "text-accent" : "text-muted"
              }`}
            >
              {saveState === "saving" ? "saving…" : saveState === "saved" ? "✓ saved" : ""}
            </span>
          </div>
          <div className="text-sm font-semibold truncate">
            {impactStatement || "Group decision"}
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-track overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="text-xs text-muted mt-1 text-right">
            Criterion {ci + 1} of {total}
          </div>
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide bg-accent/10 text-accent px-2 py-1 rounded-full">
              {criterion.category}
            </span>
            <span className="text-xs text-muted">
              {ratedCount} of {options.length} rated
            </span>
          </div>
          <div className="text-xl font-semibold tracking-tight mb-3">
            {criterion.name}
          </div>

          {criterion.inverted && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg px-3 py-2 mb-3">
              This scale is inverted — a 5 means <strong>{criterion.hi_anchor || "least"}</strong>, the good end.
            </div>
          )}

          <div className="flex items-start justify-between text-xs text-muted mb-4">
            <div>
              <div className="font-semibold text-foreground">1 · low</div>
              <div>{criterion.lo_anchor}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-accent">5 · good</div>
              <div>{criterion.hi_anchor}</div>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {options.map((opt) => {
              const entry = scores[key(criterion.id, opt.id)];
              return (
                <div key={opt.id}>
                  <div className="text-sm font-medium mb-1.5">{opt.name}</div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((v) => (
                      <button
                        key={v}
                        onClick={() =>
                          setScore(criterion.id, opt.id, { value: v, unsure: false })
                        }
                        className={`flex-1 h-10 rounded-lg text-sm font-semibold border ${
                          entry?.value === v && !entry.unsure
                            ? "bg-accent text-white border-accent"
                            : "border-border text-foreground hover:bg-background"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        setScore(criterion.id, opt.id, { value: null, unsure: true })
                      }
                      className={`flex-1 h-10 rounded-lg text-xs font-semibold border ${
                        entry?.unsure
                          ? "bg-foreground text-white border-foreground"
                          : "border-dashed border-border text-muted hover:bg-background"
                      }`}
                    >
                      not sure
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-border flex items-center justify-between">
          <button
            onClick={() => setCi((i) => Math.max(0, i - 1))}
            disabled={ci === 0}
            className="h-10 px-4 rounded-lg text-sm font-semibold text-muted disabled:opacity-40"
          >
            Back
          </button>
          <button
            onClick={() => (isLast ? submit() : setCi((i) => i + 1))}
            className="h-10 px-5 rounded-lg bg-accent text-white text-sm font-semibold"
          >
            {isLast ? "Submit scores" : "Next"}
          </button>
        </div>
      </div>
    </main>
  );
}

function CenteredMessage({ text }: { text: string }) {
  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <p className="text-sm text-muted">{text}</p>
    </main>
  );
}

function CenteredCard({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-surface border border-border rounded-2xl shadow-sm p-8 text-center">
        {children}
      </div>
    </main>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useDebouncedEffect } from "@/lib/use-debounced-effect";
import { CriterionRow, type CriterionRowData } from "@/components/CriterionRow";
import type { Database } from "@/lib/supabase/database.types";

type Decision = Database["public"]["Tables"]["decisions"]["Row"];
type CriterionData = Database["public"]["Tables"]["criteria"]["Row"];
type OptionData = Database["public"]["Tables"]["options"]["Row"];

export function SetupEditor({
  decision,
  initialCriteria,
  initialOptions,
}: {
  decision: Decision;
  initialCriteria: CriterionData[];
  initialOptions: OptionData[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [impactStatement, setImpactStatement] = useState(
    decision.impact_statement,
  );
  const [split, setSplit] = useState(decision.default_split);
  const [floorsOn, setFloorsOn] = useState(decision.floors_on);
  const [floor, setFloor] = useState(decision.sustainability_floor);
  const [criteria, setCriteria] = useState<CriterionRowData[]>(
    initialCriteria.map(toRowData),
  );
  const [options, setOptions] = useState<OptionData[]>(initialOptions);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [starting, setStarting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  const rowTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  useDebouncedEffect(
    () => {
      setSaveState("saving");
      supabase
        .from("decisions")
        .update({
          impact_statement: impactStatement,
          default_split: split,
          floors_on: floorsOn,
          sustainability_floor: floor,
        })
        .eq("id", decision.id)
        .then(() => setSaveState("saved"));
    },
    [impactStatement, split, floorsOn, floor],
    500,
  );

  function scheduleRowSave(id: string, patch: Partial<CriterionRowData>) {
    const existing = rowTimers.current.get(id);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      supabase.from("criteria").update(toCriterionUpdate(patch)).eq("id", id);
    }, 400);
    rowTimers.current.set(id, timer);
  }

  function updateRow(id: string, patch: Partial<CriterionRowData>) {
    setCriteria((rows) =>
      rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
    scheduleRowSave(id, patch);
  }

  async function addCriterion(category: "impact" | "sustainability") {
    const position = criteria.filter((c) => c.category === category).length;
    const { data, error } = await supabase
      .from("criteria")
      .insert({ decision_id: decision.id, category, position })
      .select("*")
      .single();
    if (!error && data) {
      setCriteria((rows) => [...rows, toRowData(data)]);
    }
  }

  async function removeCriterion(id: string) {
    setCriteria((rows) => rows.filter((r) => r.id !== id));
    await supabase.from("criteria").delete().eq("id", id);
  }

  async function addOption(name = "") {
    const { data, error } = await supabase
      .from("options")
      .insert({ decision_id: decision.id, name, position: options.length })
      .select("*")
      .single();
    if (!error && data) {
      setOptions((opts) => [...opts, data]);
    }
  }

  async function addOptionsFromImport() {
    const names = importText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const name of names) {
      await addOption(name);
    }
    setImportText("");
    setImportOpen(false);
  }

  function updateOptionName(id: string, name: string) {
    setOptions((opts) => opts.map((o) => (o.id === id ? { ...o, name } : o)));
    const existing = rowTimers.current.get(`opt:${id}`);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      supabase.from("options").update({ name }).eq("id", id);
    }, 400);
    rowTimers.current.set(`opt:${id}`, timer);
  }

  async function removeOption(id: string) {
    setOptions((opts) => opts.filter((o) => o.id !== id));
    await supabase.from("options").delete().eq("id", id);
  }

  async function startSession() {
    setStarting(true);
    const { data, error } = await supabase.rpc("start_session", {
      p_decision_id: decision.id,
    });
    setStarting(false);
    if (!error && data && data[0]) {
      router.push(`/session/${data[0].join_code}`);
    }
  }

  const impactRows = criteria.filter((c) => c.category === "impact");
  const sustRows = criteria.filter((c) => c.category === "sustainability");
  const splitImpact = split;
  const splitSust = 100 - split;

  return (
    <main className="flex-1 p-6 md:p-12">
      <div className="max-w-3xl mx-auto">
        <div className="text-xs font-semibold tracking-wide text-muted-strong mb-2">
          SETUP — BUILD THE DECISION
        </div>

        <div className="bg-surface border border-border rounded-sm shadow-sm">
          <div className="px-8 pt-6 pb-6 border-b border-border flex items-end justify-between">
            <div>
              <div className="text-xl font-semibold tracking-tight">
                Set up the decision
              </div>
              <div className="text-sm text-muted mt-1">
                Define what the room scores, and how it&apos;s balanced.
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-muted">
                {saveState === "saving" ? "saving…" : saveState === "saved" ? "saved" : ""}
              </span>
              <button
                onClick={startSession}
                disabled={starting || options.length === 0 || criteria.length === 0}
                className="h-11 px-5 rounded-lg bg-accent text-white text-sm font-semibold disabled:opacity-50"
              >
                {starting ? "Starting…" : "Start session"}
              </button>
            </div>
          </div>

          <div className="px-8 py-8 flex flex-col gap-9">
            <section>
              <div className="text-sm font-semibold mb-1">
                Impact statement
              </div>
              <div className="text-xs text-muted mb-3">
                The question the group is scoring options against.
              </div>
              <textarea
                value={impactStatement}
                onChange={(e) => setImpactStatement(e.target.value)}
                className="w-full min-h-16 rounded-lg border border-border p-3 text-base outline-none focus:border-accent resize-y"
              />
            </section>

            <section className="border-t border-border pt-7">
              <div className="text-sm font-semibold mb-1">
                Impact vs sustainability balance
              </div>
              <div className="text-xs text-muted mb-4">
                The default starting split. The room can move this live on
                the results screen to test how robust a pick is.
              </div>
              <div className="flex items-center gap-4 max-w-lg">
                <span className="text-xs text-muted whitespace-nowrap">
                  sustainability
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                  className="wt"
                />
                <span className="text-xs text-muted whitespace-nowrap">
                  impact
                </span>
              </div>
              <div className="text-sm text-foreground mt-3 tabular-nums">
                Impact {splitImpact}% · Sustainability {splitSust}%
              </div>

              <div className="flex items-center gap-4 mt-6">
                <button
                  onClick={() => setFloorsOn((v) => !v)}
                  className={`px-4 py-2 rounded-md text-sm font-semibold ${
                    floorsOn ? "bg-accent/10 text-accent" : "bg-background text-muted"
                  }`}
                >
                  Knockout floors {floorsOn ? "on" : "off"}
                </button>
                {floorsOn && (
                  <label className="flex items-center gap-2 text-sm">
                    sustainability floor
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={floor}
                      onChange={(e) => setFloor(Number(e.target.value))}
                      className="w-16 border border-border rounded-md px-2 py-1 text-sm font-semibold tabular-nums"
                    />
                  </label>
                )}
              </div>
              <div className="text-xs text-muted mt-2 max-w-lg">
                A strong score on one axis can&apos;t fully hide a fatal
                score on another — options under the floor are struck.
              </div>
            </section>

            <section className="border-t border-border pt-7">
              <div className="flex items-center justify-between mb-1">
                <div className="text-sm font-semibold">Criteria</div>
                <button
                  onClick={() => setImportOpen((v) => !v)}
                  className="text-xs font-semibold text-accent"
                >
                  Import from paste
                </button>
              </div>
              <div className="text-xs text-muted mb-4 max-w-lg">
                Mark a criterion <strong>facilitator set</strong> when it has
                one objective value — so the room only spends effort on
                genuinely contested criteria.
              </div>

              {importOpen && (
                <div className="mb-6 p-4 bg-background rounded-lg">
                  <div className="text-xs text-muted mb-2">
                    One option per line.
                  </div>
                  <textarea
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    className="w-full min-h-20 rounded-lg border border-border p-2 text-sm outline-none focus:border-accent"
                  />
                  <button
                    onClick={addOptionsFromImport}
                    className="mt-2 h-9 px-4 rounded-lg bg-accent text-white text-xs font-semibold"
                  >
                    Add as options
                  </button>
                </div>
              )}

              <div className="mb-3 text-xs font-semibold text-accent uppercase tracking-wide">
                Impact criteria
              </div>
              <div className="mb-2">
                {impactRows.map((row) => (
                  <CriterionRow
                    key={row.id}
                    row={row}
                    onChange={(patch) => updateRow(row.id, patch)}
                    onRemove={() => removeCriterion(row.id)}
                  />
                ))}
              </div>
              <button
                onClick={() => addCriterion("impact")}
                className="text-xs font-semibold text-accent"
              >
                + Add impact criterion
              </button>

              <div className="mt-8 mb-3 text-xs font-semibold text-accent uppercase tracking-wide">
                Sustainability criteria
              </div>
              <div className="mb-2">
                {sustRows.map((row) => (
                  <CriterionRow
                    key={row.id}
                    row={row}
                    onChange={(patch) => updateRow(row.id, patch)}
                    onRemove={() => removeCriterion(row.id)}
                  />
                ))}
              </div>
              <button
                onClick={() => addCriterion("sustainability")}
                className="text-xs font-semibold text-accent"
              >
                + Add sustainability criterion
              </button>
            </section>

            <section className="border-t border-border pt-7">
              <div className="text-sm font-semibold mb-4">Options</div>
              <div className="flex flex-col gap-2 mb-3">
                {options.map((o) => (
                  <div key={o.id} className="flex items-center gap-2">
                    <input
                      value={o.name}
                      onChange={(e) => updateOptionName(o.id, e.target.value)}
                      placeholder="Option name"
                      className="flex-1 h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-accent"
                    />
                    <button
                      onClick={() => removeOption(o.id)}
                      className="w-8 h-8 text-muted hover:text-red-600"
                      aria-label="remove option"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                onClick={() => addOption()}
                className="text-xs font-semibold text-accent"
              >
                + Add option
              </button>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

function toRowData(c: CriterionData): CriterionRowData {
  return {
    id: c.id,
    category: c.category,
    name: c.name,
    lo_anchor: c.lo_anchor,
    hi_anchor: c.hi_anchor,
    weight: c.weight,
    mode: c.mode,
    facilitator_value: c.facilitator_value,
    inverted: c.inverted,
  };
}

function toCriterionUpdate(patch: Partial<CriterionRowData>) {
  return patch;
}

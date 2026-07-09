"use client";

import { useState } from "react";
import { DecisionPlot } from "@/components/results/DecisionPlot";
import { useResultsGeometry, type OptionResult } from "@/hooks/useResultsGeometry";

export function ResultsView({
  impactStatement,
  defaultSplit,
  floorsOnDefault,
  sustainabilityFloor,
  options,
}: {
  impactStatement: string;
  defaultSplit: number;
  floorsOnDefault: boolean;
  sustainabilityFloor: number;
  options: OptionResult[];
}) {
  const [weight, setWeight] = useState(defaultSplit);
  const [floorsOn, setFloorsOn] = useState(floorsOnDefault);

  const { points, ranked, lowestAlignment } = useResultsGeometry(
    options,
    weight,
    floorsOn,
    sustainabilityFloor,
  );

  return (
    <main className="flex-1 p-6 md:p-12">
      <div className="max-w-3xl mx-auto">
        <div className="text-xs font-semibold tracking-wide text-muted-strong mb-2">
          RESULTS
        </div>

        <div className="bg-surface border border-border rounded-sm shadow-sm">
          <div className="px-8 pt-6 pb-6 border-b border-border">
            <div className="text-xl font-semibold tracking-tight truncate">
              {impactStatement || "Untitled decision"}
            </div>
          </div>

          <div className="px-8 py-8 flex flex-col gap-8">
            <section>
              <div className="flex items-center gap-4 max-w-lg">
                <span className="text-xs text-muted whitespace-nowrap">sustainability</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="wt"
                />
                <span className="text-xs text-muted whitespace-nowrap">impact</span>
              </div>
              <div className="text-sm text-foreground mt-2 tabular-nums">
                Impact {weight}% · Sustainability {100 - weight}%
              </div>

              <button
                onClick={() => setFloorsOn((v) => !v)}
                className={`mt-4 px-4 py-2 rounded-md text-sm font-semibold ${
                  floorsOn ? "bg-accent/10 text-accent" : "bg-background text-muted"
                }`}
              >
                Knockout floors {floorsOn ? "on" : "off"} (sustainability &lt; {sustainabilityFloor})
              </button>
            </section>

            {options.length === 0 ? (
              <p className="text-sm text-muted">No scores were submitted.</p>
            ) : (
              <>
                <DecisionPlot points={points} floorsOn={floorsOn} floor={sustainabilityFloor} weight={weight} />

                {lowestAlignment && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-900">
                    <strong>{lowestAlignment.name}</strong> has the most
                    disagreement in the room ({Math.round(lowestAlignment.alignment * 100)}%
                    {" "}alignment) — worth a conversation even if it isn&apos;t last.
                  </div>
                )}

                <section className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted border-b border-border">
                        <th className="py-2 pr-4">Option</th>
                        <th className="py-2 pr-4">Impact</th>
                        <th className="py-2 pr-4">Sustain</th>
                        <th className="py-2 pr-4">Weighted</th>
                        <th className="py-2 pr-4">Combined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranked.map((o) => (
                        <tr
                          key={o.option_id}
                          className="border-b border-border last:border-0"
                          style={{ opacity: o.belowFloor ? 0.5 : 1 }}
                        >
                          <td className="py-3 pr-4">
                            <div className={o.belowFloor ? "line-through" : ""}>{o.name}</div>
                            <div className="flex gap-1.5 mt-1">
                              {o.isTopPick && !o.belowFloor && (
                                <Badge label="top pick" tone="accent" />
                              )}
                              {o.isLowAlignment && <Badge label="low alignment" tone="amber" />}
                              {o.belowFloor && <Badge label="below floor" tone="muted" />}
                            </div>
                          </td>
                          <td className="py-3 pr-4 tabular-nums">{o.impact_mean.toFixed(0)}</td>
                          <td className="py-3 pr-4 tabular-nums">{o.sustain_mean.toFixed(0)}</td>
                          <td className="py-3 pr-4 w-32">
                            <div className="h-1.5 rounded-full bg-track overflow-hidden">
                              <div
                                className="h-full bg-accent rounded-full"
                                style={{ width: `${Math.max(0, Math.min(100, o.combined))}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 pr-4 tabular-nums font-semibold">
                            {o.combined.toFixed(0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function Badge({ label, tone }: { label: string; tone: "accent" | "amber" | "muted" }) {
  const cls =
    tone === "accent"
      ? "bg-accent/10 text-accent"
      : tone === "amber"
        ? "bg-amber-50 text-amber-900"
        : "bg-background text-muted";
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${cls}`}>
      {label}
    </span>
  );
}

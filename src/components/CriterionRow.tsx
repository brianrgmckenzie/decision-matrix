"use client";

export type CriterionRowData = {
  id: string;
  category: "impact" | "sustainability";
  name: string;
  lo_anchor: string;
  hi_anchor: string;
  weight: number;
  mode: "group" | "facilitator";
  facilitator_value: number | null;
  inverted: boolean;
};

export function CriterionRow({
  row,
  onChange,
  onRemove,
}: {
  row: CriterionRowData;
  onChange: (patch: Partial<CriterionRowData>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="border-b border-border last:border-b-0 py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-6">
        <div className="flex-1 flex flex-col gap-2">
          <input
            value={row.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="Criterion name"
            className="text-base font-semibold outline-none border-b border-transparent focus:border-accent bg-transparent"
          />
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="flex items-center gap-1">
              1 ·
              <input
                value={row.lo_anchor}
                onChange={(e) => onChange({ lo_anchor: e.target.value })}
                placeholder="low anchor"
                className="w-24 outline-none border-b border-transparent focus:border-accent bg-transparent"
              />
            </span>
            <span>→</span>
            <span className="flex items-center gap-1">
              5 ·
              <input
                value={row.hi_anchor}
                onChange={(e) => onChange({ hi_anchor: e.target.value })}
                placeholder="high anchor"
                className="w-24 outline-none border-b border-transparent focus:border-accent bg-transparent"
              />
            </span>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={row.inverted}
                onChange={(e) => onChange({ inverted: e.target.checked })}
              />
              inverted
            </label>
          </div>

          <div className="mt-1">
            <div className="text-xs text-muted mb-1">weight</div>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onChange({ weight: w })}
                  className={`w-8 h-8 rounded-md text-sm font-semibold border ${
                    row.weight === w
                      ? "bg-accent text-white border-accent"
                      : "border-border text-foreground hover:bg-background"
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-3">
          <div className="flex rounded-lg border border-border overflow-hidden text-xs font-semibold">
            <button
              type="button"
              onClick={() => onChange({ mode: "group" })}
              className={`px-3 py-2 ${
                row.mode === "group"
                  ? "bg-accent/10 text-accent"
                  : "text-muted"
              }`}
            >
              group scored
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  mode: "facilitator",
                  facilitator_value: row.facilitator_value ?? 3,
                })
              }
              className={`px-3 py-2 border-l border-border ${
                row.mode === "facilitator"
                  ? "bg-accent/10 text-accent"
                  : "text-muted"
              }`}
            >
              facilitator set
            </button>
          </div>

          {row.mode === "facilitator" && (
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onChange({ facilitator_value: v })}
                  className={`w-7 h-7 rounded-md text-xs font-semibold border ${
                    row.facilitator_value === v
                      ? "bg-accent text-white border-accent"
                      : "border-border text-foreground hover:bg-background"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-muted hover:text-red-600"
          >
            remove
          </button>
        </div>
      </div>
    </div>
  );
}

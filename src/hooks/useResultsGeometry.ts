import { useMemo } from "react";
import type { PlotPoint } from "@/components/results/DecisionPlot";

export type OptionResult = {
  option_id: string;
  name: string;
  impact_mean: number;
  sustain_mean: number;
  alignment: number;
  participant_count: number;
};

export type RankedOption = OptionResult & {
  combined: number;
  belowFloor: boolean;
  isTopPick: boolean;
  isLowAlignment: boolean;
};

const LOW_ALIGNMENT_THRESHOLD = 0.55;

export function useResultsGeometry(
  options: OptionResult[],
  weight: number,
  floorsOn: boolean,
  floor: number,
) {
  const points: PlotPoint[] = useMemo(
    () =>
      options.map((o) => ({
        id: o.option_id,
        name: o.name,
        x: o.impact_mean,
        y: o.sustain_mean,
        disagreement: 1 - o.alignment,
        belowFloor: o.sustain_mean < floor,
      })),
    [options, floor],
  );

  const ranked: RankedOption[] = useMemo(() => {
    const withCombined = options.map((o) => {
      const belowFloor = floorsOn && o.sustain_mean < floor;
      const combined = (weight / 100) * o.impact_mean + (1 - weight / 100) * o.sustain_mean;
      return {
        ...o,
        combined,
        belowFloor,
        isTopPick: false,
        isLowAlignment: o.alignment < LOW_ALIGNMENT_THRESHOLD,
      };
    });

    const sorted = [...withCombined].sort((a, b) => b.combined - a.combined);
    const topEligible = sorted.find((o) => !o.belowFloor) ?? sorted[0];
    if (topEligible) topEligible.isTopPick = true;
    return sorted;
  }, [options, weight, floorsOn, floor]);

  const lowestAlignment = useMemo(
    () =>
      options.length
        ? options.reduce((min, o) => (o.alignment < min.alignment ? o : min), options[0])
        : null,
    [options],
  );

  return { points, ranked, lowestAlignment };
}

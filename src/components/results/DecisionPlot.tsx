"use client";

export type PlotPoint = {
  id: string;
  name: string;
  x: number; // impact_mean, 0-100
  y: number; // sustain_mean, 0-100
  disagreement: number; // 0-1, 1 - alignment
  belowFloor: boolean;
};

// Pure presentational SVG renderer — all geometry/positioning math lives in
// the parent (see useResultsGeometry); this component only draws.
export function DecisionPlot({
  points,
  floorsOn,
  floor,
  weight,
}: {
  points: PlotPoint[];
  floorsOn: boolean;
  floor: number;
  weight: number;
}) {
  const S = 480;
  const pad = 48;
  const plot = S - pad * 2;

  const toPx = (x: number, y: number) => ({
    cx: pad + (x / 100) * plot,
    cy: pad + (1 - y / 100) * plot,
  });

  const floorY = pad + (1 - floor / 100) * plot;
  const arrowAngle = (weight / 100) * 90; // 0 = pure sustainability, 90 = pure impact

  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full h-auto" role="img" aria-label="Impact vs sustainability plot">
      <rect x={pad} y={pad} width={plot} height={plot} fill="none" stroke="var(--border)" />

      {floorsOn && (
        <line
          x1={pad}
          y1={floorY}
          x2={S - pad}
          y2={floorY}
          stroke="var(--muted)"
          strokeDasharray="4 4"
        />
      )}

      {/* quadrant labels */}
      <text x={S - pad - 6} y={pad + 16} textAnchor="end" fontSize="11" fill="var(--accent)" fontWeight={600}>
        greenlight
      </text>
      <text x={pad + 6} y={pad + 16} textAnchor="start" fontSize="11" fill="var(--muted)">
        safe, low impact
      </text>
      <text x={S - pad - 6} y={S - pad - 8} textAnchor="end" fontSize="11" fill="var(--muted)">
        push hard, risky
      </text>
      <text x={pad + 6} y={S - pad - 8} textAnchor="start" fontSize="11" fill="var(--muted)">
        park or drop
      </text>

      {/* weighting arrow, from plot center */}
      <g transform={`translate(${pad + plot / 2}, ${pad + plot / 2}) rotate(${-arrowAngle})`}>
        <line x1={0} y1={0} x2={0} y2={-plot / 2 + 10} stroke="var(--accent)" strokeWidth={1.5} opacity={0.5} markerEnd="url(#arrowhead)" />
      </g>
      <defs>
        <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="var(--accent)" opacity={0.5} />
        </marker>
      </defs>

      {points.map((p) => {
        const { cx, cy } = toPx(p.x, p.y);
        const strokeWidth = 2 + p.disagreement * 6;
        return (
          <g key={p.id} opacity={p.belowFloor && floorsOn ? 0.4 : 1}>
            <circle
              cx={cx}
              cy={cy}
              r={10}
              fill="var(--surface)"
              stroke="var(--accent)"
              strokeWidth={strokeWidth}
            />
            <text x={cx} y={cy - 16} textAnchor="middle" fontSize="11" fontWeight={600} fill="var(--foreground)">
              {p.name}
            </text>
          </g>
        );
      })}

      <text x={S / 2} y={S - 14} textAnchor="middle" fontSize="11" fill="var(--muted)">
        impact →
      </text>
      <text x={16} y={S / 2} textAnchor="middle" fontSize="11" fill="var(--muted)" transform={`rotate(-90 16 ${S / 2})`}>
        sustainability →
      </text>
    </svg>
  );
}

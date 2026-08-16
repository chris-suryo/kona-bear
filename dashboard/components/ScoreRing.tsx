import type { Score } from "@/lib/score";

// Hero meter: today's activity pace vs her own 7-day baseline at this time
// of day. Single-ratio-against-a-limit → meter form (dataviz skill), track
// in the same ramp's lightest step, value arc in the accent.
export default function ScoreRing({ score }: { score: Score }) {
  const r = 62;
  const c = 2 * Math.PI * r;
  const frac = score.value / 100;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <svg width="150" height="150" viewBox="0 0 150 150" role="img"
        aria-label={`Activity score ${score.value} out of 100`}>
        <circle cx="75" cy="75" r={r} fill="none"
          stroke="var(--grid)" strokeWidth="10" />
        <circle cx="75" cy="75" r={r} fill="none"
          stroke="var(--accent)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
          transform="rotate(-90 75 75)" />
        <text x="75" y="72" textAnchor="middle"
          style={{ fontSize: 44, fontWeight: 700, fill: "var(--ink)" }}>
          {score.value}
        </text>
        <text x="75" y="94" textAnchor="middle"
          style={{ fontSize: 12, fill: "var(--muted)" }}>
          of 100
        </text>
      </svg>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Activity score</div>
        <div className="muted" style={{ marginTop: 4, lineHeight: 1.5 }}>
          {Math.round(score.todayWeighted)} weighted active min today
          <br />
          vs {Math.round(score.baselineWeighted)} typical by now
          <br />
          (her own 7-day baseline)
        </div>
      </div>
    </div>
  );
}

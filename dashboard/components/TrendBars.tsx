"use client";

import { useState } from "react";
import type { TrendDay } from "@/lib/types";

// Daily active minutes, one hue, with a hairline at the 7-day average.
// Single series → no legend (the title names it); per-bar hover tooltip.
export default function TrendBars({ trend }: { trend: TrendDay[] }) {
  const [hover, setHover] = useState<TrendDay | null>(null);
  const days = trend.slice(-14);
  const max = Math.max(60, ...days.map((d) => d.active_min));
  const avg7 =
    trend.slice(-8, -1).reduce((s, d) => s + d.active_min, 0) /
    Math.max(1, Math.min(7, trend.length - 1));

  const H = 96;

  return (
    <div>
      <div
        style={{ position: "relative", height: H, display: "flex", gap: 2, alignItems: "flex-end" }}
        onMouseLeave={() => setHover(null)}
      >
        <div
          style={{
            position: "absolute",
            left: 0, right: 0,
            bottom: (avg7 / max) * H,
            borderTop: "1px dashed var(--baseline)",
          }}
          aria-hidden
        />
        {days.map((d) => {
          const isToday = d === days[days.length - 1];
          return (
            <div
              key={d.day}
              onMouseEnter={() => setHover(d)}
              onClick={() => setHover(d)}
              style={{
                flex: 1,
                height: Math.max(3, (d.active_min / max) * H),
                background: isToday ? "var(--accent)" : "var(--act-rest)",
                borderRadius: "4px 4px 0 0",
                outline: hover === d ? "2px solid var(--ink)" : "none",
                outlineOffset: 1,
                cursor: "default",
              }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }} className="muted">
        <span>{days[0]?.day.slice(5)}</span>
        <span>today</span>
      </div>
      <div style={{ marginTop: 6, minHeight: 18, fontSize: 12, color: "var(--ink-2)" }}>
        {hover ? (
          <span>
            {hover.day}: <strong>{hover.active_min}</strong> active min,{" "}
            {hover.light_min} light
          </span>
        ) : (
          <span className="muted">
            dashed line = 7-day avg ({Math.round(avg7)} active min/day)
          </span>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import type { MinuteRow } from "@/lib/types";

// 24h minute strip, one ordinal ramp (rest→light→active = light→dark of one
// hue). Hover/tap shows the minute under the pointer. Rendered as 96
// 15-minute buckets so segments stay touch-sized on a phone.
const BUCKET_MIN = 15;

interface Bucket {
  startMin: number;
  dominant: "rest" | "light" | "active" | "none";
  activeN: number;
  lightN: number;
  restN: number;
}

function bucketize(minutes: MinuteRow[], tz: string): Bucket[] {
  const buckets: Bucket[] = [];
  for (let b = 0; b < 1440 / BUCKET_MIN; b++) {
    buckets.push({ startMin: b * BUCKET_MIN, dominant: "none", activeN: 0, lightN: 0, restN: 0 });
  }
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hour12: false, hour: "numeric", minute: "numeric",
  });
  for (const m of minutes) {
    const parts = fmt.formatToParts(new Date(m.ts));
    const h = Number(parts.find((p) => p.type === "hour")!.value) % 24;
    const min = Number(parts.find((p) => p.type === "minute")!.value);
    const idx = Math.floor((h * 60 + min) / BUCKET_MIN);
    const bucket = buckets[idx];
    if (!bucket) continue;
    if (m.class === "active") bucket.activeN++;
    else if (m.class === "light") bucket.lightN++;
    else bucket.restN++;
  }
  for (const b of buckets) {
    const n = b.activeN + b.lightN + b.restN;
    if (n === 0) continue;
    // a bucket with any meaningful activity shows it — active wins ties so
    // short walks don't disappear into surrounding rest
    if (b.activeN >= 3) b.dominant = "active";
    else if (b.lightN + b.activeN >= 5) b.dominant = "light";
    else b.dominant = "rest";
  }
  return buckets;
}

const FILL: Record<Bucket["dominant"], string> = {
  none: "transparent",
  rest: "var(--act-rest)",
  light: "var(--act-light)",
  active: "var(--act-active)",
};

function fmtStart(startMin: number): string {
  const h = Math.floor(startMin / 60);
  const ampm = h < 12 ? "a" : "p";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(startMin % 60).padStart(2, "0")}${ampm}`;
}

export default function TodayStrip({ minutes, tz }: { minutes: MinuteRow[]; tz: string }) {
  const [hover, setHover] = useState<Bucket | null>(null);
  const buckets = bucketize(minutes, tz);

  return (
    <div>
      <div
        style={{ display: "flex", gap: 1, height: 34, alignItems: "stretch" }}
        onMouseLeave={() => setHover(null)}
      >
        {buckets.map((b) => (
          <div
            key={b.startMin}
            onMouseEnter={() => setHover(b)}
            onClick={() => setHover(b)}
            style={{
              flex: 1,
              background: FILL[b.dominant],
              borderRadius: 2,
              minWidth: 0,
              outline: hover === b ? "2px solid var(--ink)" : "none",
              outlineOffset: 1,
              cursor: "default",
            }}
          />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}
        className="muted">
        <span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span>
      </div>
      <div style={{ marginTop: 8, minHeight: 18, fontSize: 12, color: "var(--ink-2)" }}>
        {hover && hover.dominant !== "none" ? (
          <span>
            {fmtStart(hover.startMin)} — {hover.activeN} active, {hover.lightN} light,{" "}
            {hover.restN} rest min
          </span>
        ) : (
          <span className="muted">tap the strip for details</span>
        )}
      </div>
      <div style={{ display: "flex", gap: 14, marginTop: 6 }}>
        {(["rest", "light", "active"] as const).map((k) => (
          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
            className="muted">
            <span style={{ width: 10, height: 10, borderRadius: 2, background: FILL[k] }} />
            {k}
          </span>
        ))}
      </div>
    </div>
  );
}

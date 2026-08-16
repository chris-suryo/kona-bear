import type { DashboardData, MinuteRow } from "./types";

// Weighted activity minutes: active counts fully, light partially, rest not
// at all. Must match the weighting in the read edge function's baseline
// query — the score is today's pace against her own prior-7-day pace at the
// same time of day, so mornings aren't penalized for being early.
export const LIGHT_WEIGHT = 0.4;

export function weightedMinutes(minutes: MinuteRow[]): number {
  let w = 0;
  for (const m of minutes) {
    if (m.class === "active") w += 1;
    else if (m.class === "light") w += LIGHT_WEIGHT;
  }
  return w;
}

export interface Score {
  value: number; // 0-100, clamped
  todayWeighted: number;
  baselineWeighted: number;
}

export function computeScore(data: DashboardData): Score {
  const todayWeighted = weightedMinutes(data.today);
  const baseline = data.baseline_weighted;
  // A brand-new device has no baseline for 7 days; call pace 100 rather than
  // divide by ~zero.
  const ratio = baseline > 1 ? todayWeighted / baseline : 1;
  return {
    value: Math.max(0, Math.min(100, Math.round(ratio * 100))),
    todayWeighted,
    baselineWeighted: baseline,
  };
}

export function batteryPct(mv: number | null): number | null {
  if (mv == null) return null;
  // Linear LiPo approximation between 3.5V (empty) and 4.15V (full).
  // PLACEHOLDER curve — replace with a measured discharge curve in slice 3.
  return Math.max(0, Math.min(100, Math.round(((mv - 3500) / 650) * 100)));
}

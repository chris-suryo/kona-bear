import type { DashboardData } from "./types";
import { fixtureData } from "./fixture";

// Server-side only. READ_URL/READ_KEY live in the deployment environment and
// are never exposed to the browser (no NEXT_PUBLIC_ prefix anywhere).
export async function getDashboardData(): Promise<{
  data: DashboardData;
  source: "live" | "fixture";
}> {
  const url = process.env.READ_URL;
  const key = process.env.READ_KEY;
  if (!url || !key) {
    return { data: fixtureData(), source: "fixture" };
  }
  const res = await fetch(url, {
    headers: { "x-read-key": key },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`read endpoint ${res.status}: ${await res.text()}`);
  }
  return { data: (await res.json()) as DashboardData, source: "live" };
}

import type { DashboardData, MinuteRow, ActivityClass } from "./types";

// Deterministic synthetic payload for local rendering when READ_URL is not
// configured (the cloud dev container cannot reach supabase.co). Mirrors the
// seed model loosely; NOT used in deployed builds, which always have env set.

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fixtureData(): DashboardData {
  const rand = mulberry32(42);
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);

  const minutes: MinuteRow[] = [];
  const totalMin = Math.floor((now.getTime() - dayStart.getTime()) / 60000);
  for (let m = 0; m < totalMin; m++) {
    const h = m / 60;
    let v: number;
    if (h >= 7.2 && h < 7.95) v = (0.5 + rand() * 0.5) * 1.4;
    else if (h >= 17.6 && h < 18.2) v = (0.5 + rand() * 0.5) * 1.3;
    else if (h >= 12.1 && h < 12.5 && rand() > 0.3) v = 0.3 + rand() * 0.6;
    else if (h >= 18.5 && h < 20) v = 0.03 + rand() * 0.37;
    else if (h >= 6.5 && h < 7.2) v = 0.03 + rand() * 0.17;
    else if (h < 6.5 || h >= 21.5) v = 0.001 + rand() * 0.014;
    else v = rand() > 0.85 ? 0.03 + rand() * 0.12 : 0.002 + rand() * 0.028;
    const cls: ActivityClass = v < 0.04 ? "rest" : v < 0.35 ? "light" : "active";
    minutes.push({
      ts: new Date(dayStart.getTime() + m * 60000).toISOString(),
      var_mag: Number(v.toFixed(4)),
      class: cls,
      battery_mv: 4000 - Math.round(m * 0.02),
    });
  }

  const trend = [];
  for (let d = 29; d >= 0; d--) {
    const day = new Date(dayStart);
    day.setDate(day.getDate() - d);
    const active = 70 + Math.round(rand() * 80);
    const light = 100 + Math.round(rand() * 120);
    trend.push({
      day: day.toISOString().slice(0, 10),
      active_min: active,
      light_min: light,
      rest_min: 1440 - active - light,
    });
  }

  const battery_series = [];
  for (let i = 0; i < 144; i++) {
    battery_series.push({
      ts: new Date(now.getTime() - (144 - i) * 600000).toISOString(),
      battery_mv: 4050 - Math.round(i * 1.2),
    });
  }

  const home = { lat: 42.3736, lon: -71.1097 };
  const breadcrumbs = [];
  let { lat, lon } = home;
  for (let i = 0; i < 20; i++) {
    lat += rand() * 0.0016 - 0.0004;
    lon += rand() * 0.0016 - 0.0004;
    breadcrumbs.push({
      ts: new Date(now.getTime() - (40 - i) * 60000).toISOString(),
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      hdop: Number((0.9 + rand() * 1.9).toFixed(1)),
      source: "gnss" as const,
    });
  }

  return {
    tz: "America/New_York",
    generated_at: now.toISOString(),
    today: minutes,
    trend,
    baseline_weighted: 118,
    latest_heartbeat: {
      ts: new Date(now.getTime() - 4 * 60000).toISOString(),
      rssi: -54,
      battery_mv: 3980,
      fw_version: "fixture-0.1.0",
      wifi_home: true,
    },
    battery_series,
    last_location: {
      ts: new Date(now.getTime() - 22 * 60000).toISOString(),
      ...home,
      hdop: 6,
      source: "wifi",
    },
    breadcrumbs,
    alerts: [
      {
        ts: new Date(now.getTime() - 3 * 86400000).toISOString(),
        kind: "recovered",
        message: "Device back on home WiFi",
        acked_at: null,
      },
      {
        ts: new Date(now.getTime() - 3 * 86400000 - 25 * 60000).toISOString(),
        kind: "escape",
        message: "Home WiFi lost — device reports escape",
        acked_at: null,
      },
    ],
  };
}

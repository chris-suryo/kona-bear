// kona-bear simulator — synthetic Kona, speaking the exact contract the
// firmware will speak.
//
// This is the contract test for the ingest edge function: if this script
// works, the firmware's HTTP layer has a known-good reference. It is a
// deliberate exception to CLAUDE.md's "no scaffold" rule for exactly that
// reason.
//
// Usage:
//   INGEST_URL=https://<ref>.supabase.co/functions/v1/ingest \
//   DEVICE_SECRET=<secret> \
//   npx tsx simulate.ts [--live] [--escape] [--backfill-days N]
//
//   --backfill-days N  generate and upload N days of history ending now
//   --live             post a heartbeat + current minute every 60s, forever
//   --escape           simulate an escape: wifi lost, escape event, GPS
//                      breadcrumbs for ~20 min, then recovery
//
// The activity model, thresholds, and battery curve here are PLACEHOLDERS.
// Real thresholds come from calibration captures on the actual dog
// (see PROJECT.md slice 2); when those exist, update REST_MAX / LIGHT_MAX
// to match the firmware's values.

const INGEST_URL = process.env.INGEST_URL ?? "";
const DEVICE_SECRET = process.env.DEVICE_SECRET ?? "";
if (!INGEST_URL || !DEVICE_SECRET) {
  console.error("set INGEST_URL and DEVICE_SECRET");
  process.exit(1);
}

// Classification thresholds on minute-variance of accel magnitude (g^2).
// PLACEHOLDER values — see header note.
const REST_MAX = 0.04;
const LIGHT_MAX = 0.35;

// Synthetic home. NOT a real address — demo coordinates only (Cambridge, MA
// area). Replace with the real home point when the device exists.
const HOME = { lat: 42.3736, lon: -71.1097 };

type Cls = "rest" | "light" | "active";
type Minute = { ts: string; var_mag: number; class: Cls; battery_mv: number };

function classify(v: number): Cls {
  return v < REST_MAX ? "rest" : v < LIGHT_MAX ? "light" : "active";
}

// Deterministic-ish jitter so reruns look organic but not identical.
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// Expected variance for a minute of the day, local time. Encodes a house
// dog's routine: overnight sleep, morning walk, midday naps, evening walk,
// pre-bed wind-down.
function expectedVar(minuteOfDay: number, dayOfWeek: number): number {
  const h = minuteOfDay / 60;
  const weekend = dayOfWeek === 0 || dayOfWeek === 6;
  const walkShift = weekend ? 1.0 : 0; // sleeps in on weekends

  // walk windows (start hour, duration h, intensity)
  const walks: Array<[number, number, number]> = [
    [7.2 + walkShift, 0.75, 1.4],
    [17.6, weekend ? 1.0 : 0.6, 1.3],
  ];
  for (const [start, dur, intensity] of walks) {
    if (h >= start && h < start + dur) return rand(0.5, 1.0) * intensity;
  }
  // midday play burst, sometimes skipped
  if (h >= 12.1 && h < 12.5 && Math.random() > 0.3) return rand(0.3, 0.9);
  // evening play/company
  if (h >= 18.5 && h < 20.0) return rand(0.03, 0.4);
  // morning stir before walk
  if (h >= 6.5 && h < 7.2 + walkShift) return rand(0.03, 0.2);
  // overnight
  if (h < 6.5 || h >= 21.5) return rand(0.001, 0.015);
  // daytime naps with occasional pottering
  return Math.random() > 0.85 ? rand(0.03, 0.15) : rand(0.002, 0.03);
}

// Battery: sawtooth, charged Sunday nights, ~65mv/day drain. PLACEHOLDER —
// the real curve comes from the multimeter, not from this function.
function batteryMv(t: Date): number {
  const daysSinceCharge = (t.getDay() + 7 - 1) % 7; // charged Sunday night
  const frac = (t.getHours() * 60 + t.getMinutes()) / 1440;
  return Math.round(4150 - (daysSinceCharge + frac) * 65 + rand(-8, 8));
}

function generateDay(dayStart: Date): Minute[] {
  const out: Minute[] = [];
  for (let m = 0; m < 1440; m++) {
    const ts = new Date(dayStart.getTime() + m * 60_000);
    if (ts.getTime() > Date.now()) break;
    const v = Math.max(0.0005, expectedVar(m, dayStart.getDay()) * rand(0.7, 1.3));
    out.push({
      ts: ts.toISOString(),
      var_mag: Number(v.toFixed(4)),
      class: classify(v),
      battery_mv: batteryMv(ts),
    });
  }
  return out;
}

async function post(body: unknown): Promise<void> {
  const res = await fetch(INGEST_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-device-key": DEVICE_SECRET,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`ingest ${res.status}: ${await res.text()}`);
  }
  console.log(`ok: ${await res.text()}`);
}

async function backfill(days: number): Promise<void> {
  for (let d = days - 1; d >= 0; d--) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - d);
    const minutes = generateDay(start);
    // one batch per day — the same shape as the firmware's post-outage resync
    await post({ activity: minutes });
    console.log(`day -${d}: ${minutes.length} minutes`);
  }
}

async function heartbeat(wifiHome: boolean): Promise<void> {
  await post({
    heartbeat: {
      rssi: wifiHome ? Math.round(rand(-62, -48)) : null,
      battery_mv: batteryMv(new Date()),
      fw_version: "sim-0.1.0",
      wifi_home: wifiHome,
    },
  });
}

async function escapeScenario(): Promise<void> {
  console.log("escape: wifi lost, firing escape event");
  await post({ event: "escape", heartbeat: { wifi_home: false, battery_mv: batteryMv(new Date()), fw_version: "sim-0.1.0" } });
  // wander: GPS breadcrumbs drifting away from home, one per "minute"
  let { lat, lon } = HOME;
  const locations = [];
  for (let i = 0; i < 20; i++) {
    lat += rand(-0.0004, 0.0012); // drifts vaguely north-east
    lon += rand(-0.0004, 0.0012);
    locations.push({
      ts: new Date(Date.now() + i * 60_000).toISOString(),
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      hdop: Number(rand(0.9, 2.8).toFixed(1)),
      source: "gnss",
    });
  }
  await post({ locations });
  console.log("escape: 20 breadcrumbs posted; sending recovery");
  await post({ event: "recovered", heartbeat: { wifi_home: true, battery_mv: batteryMv(new Date()), fw_version: "sim-0.1.0" } });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const backfillIdx = args.indexOf("--backfill-days");
  if (backfillIdx >= 0) {
    await backfill(Number(args[backfillIdx + 1] ?? "14"));
  }
  if (args.includes("--escape")) {
    await escapeScenario();
  }
  if (args.includes("--live")) {
    console.log("live mode: heartbeat + current minute every 60s (ctrl-c to stop)");
    // Deliberate busy loop: this is a simulator on a laptop, not firmware.
    for (;;) {
      const now = new Date();
      const v = Math.max(
        0.0005,
        expectedVar(now.getHours() * 60 + now.getMinutes(), now.getDay()) * rand(0.7, 1.3),
      );
      await post({
        heartbeat: { rssi: Math.round(rand(-62, -48)), battery_mv: batteryMv(now), fw_version: "sim-0.1.0", wifi_home: true },
        activity: [{ ts: now.toISOString(), var_mag: Number(v.toFixed(4)), class: classify(v), battery_mv: batteryMv(now) }],
      });
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

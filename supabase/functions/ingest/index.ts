// kona-bear ingest — the one endpoint the collar talks to.
//
// Auth: per-device secret in the `x-device-key` header, validated against a
// sha256 hash in `devices.key_hash`. The device credential can only cause
// inserts through this function; it can never read, update, or delete —
// a collar is a physically recoverable object, so its key must be worthless
// to whoever finds it. All tables are RLS deny-all; this function uses the
// service role.
//
// verify_jwt is disabled: this function implements its own auth (the device
// key). The firmware then needs exactly one secret, not two.
//
// Contract (POST, JSON). Every field group optional so the firmware can send
// whatever it has — a heartbeat alone, a batch of minutes, an escape event:
// {
//   "heartbeat": { "rssi": -55, "battery_mv": 3900, "fw_version": "0.1.0",
//                  "wifi_home": true },
//   "activity":  [ { "ts": "2026-08-16T14:03:00Z", "var_mag": 0.42,
//                    "class": "active", "battery_mv": 3900 }, ... ],
//   "locations": [ { "ts": "...", "lat": 41.1, "lon": -73.4,
//                    "hdop": 1.2, "source": "gnss" }, ... ],
//   "event":     "escape" | "recovered"
// }

import { createClient } from "npm:@supabase/supabase-js@2";

const ACTIVITY_CLASSES = new Set(["rest", "light", "active"]);
const LOCATION_SOURCES = new Set(["gnss", "wifi", "sim"]);
const MAX_BATCH = 2880; // two days of minutes; anything bigger is a bug

async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("method not allowed", { status: 405 });
  }

  const deviceKey = req.headers.get("x-device-key");
  if (!deviceKey) {
    return new Response("missing x-device-key", { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const keyHash = await sha256Hex(deviceKey);
  const { data: device, error: devErr } = await supabase
    .from("devices")
    .select("id")
    .eq("key_hash", keyHash)
    .maybeSingle();
  if (devErr) return new Response("device lookup failed", { status: 500 });
  if (!device) return new Response("unknown device", { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const results: Record<string, number> = {};

  const hb = body.heartbeat as Record<string, unknown> | undefined;
  if (hb) {
    const { error } = await supabase.from("heartbeats").insert({
      device_id: device.id,
      rssi: hb.rssi ?? null,
      battery_mv: hb.battery_mv ?? null,
      fw_version: hb.fw_version ?? null,
      wifi_home: hb.wifi_home ?? true,
    });
    if (error) return new Response(`heartbeat: ${error.message}`, { status: 500 });
    results.heartbeat = 1;
  }

  const activity = body.activity as Record<string, unknown>[] | undefined;
  if (Array.isArray(activity) && activity.length > 0) {
    if (activity.length > MAX_BATCH) {
      return new Response("activity batch too large", { status: 400 });
    }
    const rows = [];
    for (const a of activity) {
      if (!a.ts || typeof a.var_mag !== "number" ||
          !ACTIVITY_CLASSES.has(a.class as string)) {
        return new Response("bad activity row", { status: 400 });
      }
      rows.push({
        device_id: device.id,
        ts: a.ts,
        var_mag: a.var_mag,
        class: a.class,
        battery_mv: a.battery_mv ?? null,
      });
    }
    // upsert: the firmware retries batches after failed WiFi sync, so
    // re-sending an already-stored minute must not error
    const { error } = await supabase
      .from("activity_minutes")
      .upsert(rows, { onConflict: "device_id,ts" });
    if (error) return new Response(`activity: ${error.message}`, { status: 500 });
    results.activity = rows.length;
  }

  const locations = body.locations as Record<string, unknown>[] | undefined;
  if (Array.isArray(locations) && locations.length > 0) {
    if (locations.length > MAX_BATCH) {
      return new Response("locations batch too large", { status: 400 });
    }
    const rows = [];
    for (const l of locations) {
      if (!l.ts || typeof l.lat !== "number" || typeof l.lon !== "number" ||
          !LOCATION_SOURCES.has(l.source as string)) {
        return new Response("bad location row", { status: 400 });
      }
      rows.push({
        device_id: device.id,
        ts: l.ts,
        lat: l.lat,
        lon: l.lon,
        hdop: l.hdop ?? null,
        source: l.source,
      });
    }
    const { error } = await supabase.from("locations").insert(rows);
    if (error) return new Response(`locations: ${error.message}`, { status: 500 });
    results.locations = rows.length;
  }

  const event = body.event as string | undefined;
  if (event === "escape" || event === "recovered") {
    const { error } = await supabase.from("alerts").insert({
      device_id: device.id,
      kind: event,
      message: event === "escape"
        ? "Home WiFi lost — device reports escape"
        : "Device back on home WiFi",
    });
    if (error) return new Response(`event: ${error.message}`, { status: 500 });
    results.event = 1;
  }

  return Response.json({ ok: true, ...results });
});

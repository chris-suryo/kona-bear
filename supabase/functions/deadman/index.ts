// kona-bear dead-man's switch.
//
// Invoked by pg_cron every 5 minutes (see supabase/migrations —
// deadman_schedule). Absence of data is itself a signal: a dead battery, a
// crashed device, or a collar in a pond all look identical from here — no
// heartbeat. This is the only alert path that does not depend on the device
// being alive, which is why it lives server-side.
//
// Auth: x-cron-key checked against read_keys (name 'cron'), same
// hash-a-secret pattern as ingest/read.
//
// SMS: sends via Twilio when TWILIO_* env vars are configured as function
// secrets; until then it only records the alert row (the dashboard banner
// still shows it). Set via:
//   supabase secrets set TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... \
//     TWILIO_FROM=+1... ALERT_PHONES=+1...,+1...

import postgres from "npm:postgres@3.4.5";

const STALE_MINUTES = 30; // seed/simulator heartbeats every 10 min; 3 misses = alert
const REALERT_HOURS = 6;  // don't re-text every 5 minutes for the same outage

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false });

async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sendSms(body: string): Promise<string[]> {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const from = Deno.env.get("TWILIO_FROM");
  const phones = (Deno.env.get("ALERT_PHONES") ?? "").split(",").filter(Boolean);
  if (!sid || !token || !from || phones.length === 0) {
    console.log("SMS stub (no Twilio config):", body);
    return [];
  }
  const delivered: string[] = [];
  for (const to of phones) {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: to, From: from, Body: body }),
      },
    );
    if (res.ok) delivered.push(to);
    else console.error(`twilio ${to}: ${res.status} ${await res.text()}`);
  }
  return delivered;
}

Deno.serve(async (req) => {
  const key = req.headers.get("x-cron-key");
  if (!key) return new Response("missing x-cron-key", { status: 401 });
  const hash = await sha256Hex(key);
  const ok = await sql`
    select 1 from read_keys where key_hash = ${hash} and name = 'cron' limit 1`;
  if (ok.length === 0) return new Response("unknown cron key", { status: 401 });

  // Devices whose latest heartbeat is stale and that don't already have a
  // fresh deadman alert.
  const stale = await sql`
    select d.id, d.name, hb.last_ts
    from devices d
    left join lateral (
      select max(ts) as last_ts from heartbeats where device_id = d.id
    ) hb on true
    where hb.last_ts is not null
      and hb.last_ts < now() - make_interval(mins => ${STALE_MINUTES})
      and not exists (
        select 1 from alerts a
        where a.device_id = d.id and a.kind = 'deadman'
          and a.ts > now() - make_interval(hours => ${REALERT_HOURS})
      )`;

  const fired = [];
  for (const dev of stale) {
    const lastSeen = new Date(dev.last_ts as string);
    const msg =
      `kona-bear: no heartbeat from ${dev.name} since ` +
      `${lastSeen.toLocaleString("en-US", { timeZone: "America/New_York" })} ET. ` +
      `Battery dead, device crashed, or out of WiFi without cellular.`;
    const delivered = await sendSms(msg);
    await sql`
      insert into alerts (device_id, kind, message, delivered_to)
      values (${dev.id}, 'deadman', ${msg}, ${delivered})`;
    fired.push({ device: dev.name, delivered });
  }

  return Response.json({ checked: true, fired });
});

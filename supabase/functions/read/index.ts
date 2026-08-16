// kona-bear read — the dashboard's single data endpoint.
//
// Auth mirrors ingest: x-read-key header, sha256 checked against
// read_keys.key_hash. All tables are RLS deny-all; this function queries with
// the service role and exposes only the fixed aggregate below — the read key
// cannot run arbitrary queries, and the write path (ingest) takes a different
// credential entirely.
//
// GET → one JSON payload with everything the mobile dashboard renders:
//   today's minute strip, 30-day daily aggregates, activity-pace baseline,
//   latest heartbeat + battery series, latest location + breadcrumbs, alerts.
// Timezone for "today" is fixed to the household TZ.

import postgres from "npm:postgres@3.4.5";

const TZ = "America/New_York";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  prepare: false,
});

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
  const key = req.headers.get("x-read-key");
  if (!key) return new Response("missing x-read-key", { status: 401 });
  const hash = await sha256Hex(key);

  const authorized = await sql`
    select 1 from read_keys where key_hash = ${hash} limit 1`;
  if (authorized.length === 0) {
    return new Response("unknown read key", { status: 401 });
  }

  // Weighted activity: active=1.0, light=0.4, rest=0. The score compares
  // today's cumulative weighted minutes against the same-time-of-day average
  // over the prior 7 full days, so a 9am load doesn't score 3/100 just
  // because the day is young.
  const [today, trend, baseline, vitals, batterySeries, location, breadcrumbs, alerts] =
    await Promise.all([
      sql`
        select ts, var_mag, class, battery_mv
        from activity_minutes
        where ts >= date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ}
        order by ts`,
      sql`
        select date(ts at time zone ${TZ}) as day,
               count(*) filter (where class = 'active') as active_min,
               count(*) filter (where class = 'light') as light_min,
               count(*) filter (where class = 'rest') as rest_min
        from activity_minutes
        where ts >= (date_trunc('day', now() at time zone ${TZ}) - interval '29 days') at time zone ${TZ}
        group by 1 order by 1`,
      sql`
        with local_now as (
          select (extract(hour from now() at time zone ${TZ}) * 60
                + extract(minute from now() at time zone ${TZ}))::int as mod
        ),
        prior as (
          select date(ts at time zone ${TZ}) as day,
                 sum(case class when 'active' then 1.0 when 'light' then 0.4 else 0 end) as weighted
          from activity_minutes, local_now
          where ts <  date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ}
            and ts >= (date_trunc('day', now() at time zone ${TZ}) - interval '7 days') at time zone ${TZ}
            and (extract(hour from ts at time zone ${TZ}) * 60
               + extract(minute from ts at time zone ${TZ}))::int <= (select mod from local_now)
          group by 1
        )
        select coalesce(avg(weighted), 0) as baseline_weighted from prior`,
      sql`
        select ts, rssi, battery_mv, fw_version, wifi_home
        from heartbeats order by ts desc limit 1`,
      sql`
        select ts, battery_mv from heartbeats
        where ts >= now() - interval '24 hours' and battery_mv is not null
        order by ts`,
      sql`
        select ts, lat, lon, hdop, source
        from locations order by ts desc limit 1`,
      sql`
        select ts, lat, lon, hdop, source
        from locations where source = 'gnss'
        order by ts desc limit 40`,
      sql`
        select ts, kind, message, acked_at
        from alerts order by ts desc limit 10`,
    ]);

  return Response.json(
    {
      tz: TZ,
      generated_at: new Date().toISOString(),
      today,
      trend,
      baseline_weighted: Number(baseline[0]?.baseline_weighted ?? 0),
      latest_heartbeat: vitals[0] ?? null,
      battery_series: batterySeries,
      last_location: location[0] ?? null,
      breadcrumbs,
      alerts,
    },
    { headers: { "cache-control": "no-store" } },
  );
});

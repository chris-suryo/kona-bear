# Kona simulator

Synthetic Kona. Speaks the exact JSON contract the firmware will speak, so it
doubles as the contract test for the `ingest` edge function and as demo-data
generator for the dashboard.

```sh
INGEST_URL=https://<project-ref>.supabase.co/functions/v1/ingest \
DEVICE_SECRET=<device secret> \
npx tsx simulate.ts --backfill-days 14   # 14 days of history
npx tsx simulate.ts --live               # heartbeat + minute every 60s
npx tsx simulate.ts --escape             # escape event + GPS breadcrumbs + recovery
```

No dependencies beyond `tsx` (uses global `fetch`, Node 18+).

Note: the cloud dev container cannot reach `*.supabase.co` (egress policy),
so run this from a normal machine. The initial 14-day seed was instead loaded
server-side (see `supabase/seed-synthetic.sql` for the same model in SQL).

All thresholds and the battery curve in here are **placeholders** until real
calibration data exists (PROJECT.md slice 2).

-- Synthetic 14-day seed for the kona-collar-dev device.
-- Mirrors the model in tools/simulator/simulate.ts (which is the canonical
-- version — this SQL port exists because the cloud dev container has no
-- egress to supabase.co, so the initial seed had to run inside Postgres).
-- Thresholds are PLACEHOLDERS pending real calibration (PROJECT.md slice 2):
--   rest < 0.04 <= light < 0.35 <= active   (variance of |a|, g^2)
-- Idempotent-ish: deletes prior synthetic data for the device first.

do $$
declare
  dev uuid;
  t timestamptz;
  t_end timestamptz := date_trunc('minute', now());
  lh double precision;   -- local hour, America/New_York
  dow int;
  weekend boolean;
  walk_shift double precision;
  v double precision;
  cls text;
  batt int;
  days_since_charge double precision;
  esc_start timestamptz;
  lat double precision := 42.3736;  -- synthetic home, not a real address
  lon double precision := -71.1097;
  i int;
begin
  select id into dev from devices where name = 'kona-collar-dev';
  if dev is null then
    raise exception 'kona-collar-dev not found';
  end if;

  delete from activity_minutes where device_id = dev;
  delete from heartbeats where device_id = dev;
  delete from locations where device_id = dev;
  delete from alerts where device_id = dev;

  t := t_end - interval '14 days';
  while t < t_end loop
    lh := extract(hour from t at time zone 'America/New_York')
        + extract(minute from t at time zone 'America/New_York') / 60.0;
    dow := extract(dow from t at time zone 'America/New_York');
    weekend := dow = 0 or dow = 6;
    walk_shift := case when weekend then 1.0 else 0 end;

    -- routine model: walks, play bursts, naps, overnight sleep
    if lh >= 7.2 + walk_shift and lh < 7.95 + walk_shift then
      v := (0.5 + random() * 0.5) * 1.4;                       -- morning walk
    elsif lh >= 17.6 and lh < 17.6 + (case when weekend then 1.0 else 0.6 end) then
      v := (0.5 + random() * 0.5) * 1.3;                       -- evening walk
    elsif lh >= 12.1 and lh < 12.5 and random() > 0.3 then
      v := 0.3 + random() * 0.6;                               -- midday play
    elsif lh >= 18.5 and lh < 20.0 then
      v := 0.03 + random() * 0.37;                             -- evening pottering
    elsif lh >= 6.5 and lh < 7.2 + walk_shift then
      v := 0.03 + random() * 0.17;                             -- morning stir
    elsif lh < 6.5 or lh >= 21.5 then
      v := 0.001 + random() * 0.014;                           -- overnight
    elsif random() > 0.85 then
      v := 0.03 + random() * 0.12;                             -- nap-time blip
    else
      v := 0.002 + random() * 0.028;                           -- nap
    end if;
    v := greatest(0.0005, v * (0.7 + random() * 0.6));

    cls := case when v < 0.04 then 'rest'
                when v < 0.35 then 'light'
                else 'active' end;

    days_since_charge := ((dow + 6) % 7) + lh / 24.0;  -- charged Sunday night
    batt := round(4150 - days_since_charge * 65 + (random() * 16 - 8));

    insert into activity_minutes (device_id, ts, var_mag, class, battery_mv)
    values (dev, t, round(v::numeric, 4), cls, batt);

    -- heartbeat every 10 minutes
    if extract(minute from t)::int % 10 = 0 then
      insert into heartbeats (device_id, ts, rssi, battery_mv, fw_version, wifi_home)
      values (dev, t, round(-62 + random() * 14), batt, 'seed-0.1.0', true);
    end if;

    -- a home wifi-derived location fix every 6 hours
    if extract(hour from t)::int % 6 = 0 and extract(minute from t)::int = 0 then
      insert into locations (device_id, ts, lat, lon, hdop, source)
      values (dev, t, lat + (random()-0.5)*0.0002, lon + (random()-0.5)*0.0002, 6.0, 'wifi');
    end if;

    t := t + interval '1 minute';
  end loop;

  -- one historical escape, 3 days ago mid-afternoon: escape alert, 20 GNSS
  -- breadcrumbs drifting away from home, then recovery 25 minutes later
  esc_start := date_trunc('minute', now() - interval '3 days')
             - interval '5 hours';
  insert into alerts (device_id, ts, kind, message)
  values (dev, esc_start, 'escape', 'Home WiFi lost — device reports escape');
  for i in 0..19 loop
    lat := lat + (random() * 0.0016 - 0.0004);
    lon := lon + (random() * 0.0016 - 0.0004);
    insert into locations (device_id, ts, lat, lon, hdop, source)
    values (dev, esc_start + make_interval(mins => i + 1),
            round(lat::numeric, 6), round(lon::numeric, 6),
            round((0.9 + random() * 1.9)::numeric, 1), 'gnss');
  end loop;
  insert into alerts (device_id, ts, kind, message)
  values (dev, esc_start + interval '25 minutes', 'recovered',
          'Device back on home WiFi');
end $$;

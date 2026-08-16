# kona-bear

A DIY wearable for Kona (~17kg / 37lb dog): accelerometer-derived activity and
rest scoring, plus GPS location with escape detection, on a mobile-first web
dashboard.

**Status:** backend + dashboard live on synthetic data; slice-1 firmware
authored, not yet flashed. No hardware exists yet — parts list is in
`docs/shopping-list.md`, awaiting order.

---

## What this is actually for

Two goals, and they are not equally served by the same hardware:

1. **Find Kona if she gets loose.** This is the primary goal. It is a
   real-time requirement — knowing after the fact where she went is close to
   worthless when it matters.
2. **Activity and rest trend.** A Whoop-style daily score. This is the half
   that can't be bought cheaply, and it's what makes the project worth
   building rather than buying.

An AirTag already lives on her collar and **stays there**. It is not
redundant with this device: AirTag depends on other people's iPhones being
nearby (excellent in a suburb, useless in woods or at 3am), while a cellular
GPS tracker depends on tower coverage and battery. They fail under opposite
conditions, so both is the correct answer.

---

## Architecture decision: two power regimes

The core design idea. The device has one expensive capability and one cheap
one, and it only pays for the expensive one during an actual emergency.

| Regime | Trigger | Radios | Est. draw | Est. endurance |
|---|---|---|---|---|
| **Home** | home WiFi visible | WiFi heartbeat only; modem in PSM, GNSS off | ~100 µA avg | weeks |
| **Escaped** | home WiFi lost for N consecutive checks | cellular + GNSS, fix every 30-60s | ~100 mA avg | hours |

All figures above are **estimates pending measurement** (see Risks).

Consequences of this shape:

- Home WiFi is repurposed from *alert channel* to *cheap state detector*. This
  is the salvaged half of the original spec.
- The escape alert fires **at the moment WiFi is lost** — the last act the
  device performs while it still has connectivity. That event is deliverable
  even if cellular later fails.
- A server-side dead-man's switch ("no heartbeat in N minutes") is required
  regardless, because it is the only thing that catches a flat battery, a
  crash, or a collar that fell off. Absence of data is itself a signal.
- Escape-mode endurance, not standby endurance, is the number that matters.
  Target: **10+ hours of continuous tracking**, which sizes the cell at
  1500-2000mAh. At 17kg the weight of that cell is not a constraint.

---

## Hardware

### v1 as originally specced (superseded)

XIAO ESP32C3 + MPU6050 + NEO-6M + 500-1000mAh LiPo, ~$25-35, no cellular.

This was rejected during review because it cannot meet goal 1. Without a radio
that reaches past the house, no firmware can track a dog three streets away.
LoRa was also rejected: it needs a home base station and degrades past ~1km,
which is precisely the range where it stops mattering.

### v1 as revised, second pass (cellular committed, sized against reality)

Hardware research (2026-08-16, sources in `docs/shopping-list.md`) settled
the fit question: the Fi Series 3 is 51 × 28 × **10 mm** and 28g, and any
cellular dev-board build is 5-7× that volume. Weight is irrelevant at 17kg;
**bulk is disqualifying on a flat collar** (swing, throat contact, snag). So
v1 is **two pods**:

**Activity pod (MVP, collar-viable at ~50 × 30 × 15 mm / ~35-40g):**

| Part | Role | Notes |
|---|---|---|
| Adafruit Feather ESP32-S3 | MCU, WiFi/BLE, LiPo charge + fuel gauge | Replaces the XIAO as MVP board: onboard STEMMA QT port and JST battery jack = **zero soldering**. The XIAO's battery pads need underside solder joints — confirmed, and wrong for a first hardware project. |
| SparkFun BMA400 (Qwiic) | accelerometer | <14.5µA, on-chip activity engine + wake-on-motion. Replaces the MPU6050 from the original spec before it was ever bought. |
| 500mAh protected LiPo (JST-PH) | power | 29 × 36 × 4.75 mm, 10.5g. |

**Tracking pod (slice 6, harness-mounted — NOT collar):**

| Part | Role | Notes |
|---|---|---|
| LilyGO T-SIM7080G-S3 | ESP32-S3 + LTE-M/NB-IoT + GNSS + PMU + 18650 holder | One board does modem + GPS + power, no inter-module wiring. **GNSS and LTE are mutually exclusive on SIM7080G** (shared RF chain, confirmed by LilyGO + SIMCom) — firmware serializes fix→upload. |
| Protected 18650 | power | Holder = solder-free. 103450 pouch is the slimming path later. |
| 1NCE SIM | data | $14 / 10 years / 500MB, LTE-M. **Target AT&T LTE-M; never NB-IoT** (no cell handover — wrong for a moving dog; AT&T is sunsetting it anyway). |

A XIAO ESP32C3 rides along in the order as the future miniaturization path
(two solder joints, someday, at a makerspace).

**Interim safety net (bought, not built): Tractive GPS** on Kona now, plus
the existing AirTag. Cancellable the day our tracking pod works; doubles as
the enclosure/mounting reference unit.

---

## The activity score

There is no HRV and no heart rate, so this cannot be Whoop's recovery score
and shouldn't be described as one. What the hardware can actually support:

- Classify each minute as **rest / light / active** from accelerometer
  magnitude variance.
- Daily score = today's active and rest minutes against **Kona's own rolling
  7-day baseline**, not a population norm.

The thresholds separating those buckets are unknown and cannot be guessed —
they depend on the sensor, the mounting, the collar's swing, and the dog.
Deriving them is the entire purpose of slice 1.

---

## Roadmap

Reordered 2026-08-16: the backend and dashboard moved ahead of hardware
because they are fully testable against a synthetic-data simulator that
speaks the exact contract the firmware will speak. Software risk and
hardware risk are now decoupled.

- [x] **Slice 0 — backend + dashboard on synthetic data.** DONE (built and
      verified this session): Supabase schema with RLS deny-all, `ingest` /
      `read` / `deadman` edge functions with hashed per-credential secrets,
      14-day synthetic seed, simulator (`tools/simulator/`), mobile-first
      dashboard on Vercel, dead-man's switch on a 5-minute cron with SMS
      stubbed until Twilio credentials exist.
- [x] **Slice 1 — prove the sensor loop.** Firmware logging raw fixed-rate
      accelerometer samples as CSV over serial. Authored for the original
      XIAO + MPU6050 pairing; **needs porting to Feather ESP32-S3 + BMA400
      when parts arrive** (same direct-register style). Never flashed.
- [ ] **Slice 2 — order + bring-up.** Place the combined order
      (`docs/shopping-list.md`). On arrival: PlatformIO on the Windows box,
      port + flash slice 1, capture labeled calibration sessions on Kona
      (sleeping / walking / playing / car ride).
- [ ] **Slice 3 — duty-cycled sampler.** Wake / burst-sample / reduce /
      store / sleep. **Multimeter gate:** measure real deep-sleep current.
      This gates every battery claim in this document.
- [ ] **Slice 4 — real device replaces simulator.** Thresholds from slice-2
      data, batch upload over WiFi to the existing `ingest` endpoint,
      heartbeats. **Auth gate: before the first real upload, replace the
      open-ish read model with real authentication — a real home's location
      history must not sit behind a static key alone.**
- [ ] **Slice 5 — activity pod enclosure.** Collar-mounted print for
      Feather + BMA400 + 500mAh. Splash-resistant, AirTag slot optional.
- [ ] **Slice 6 — tracking pod.** T-SIM7080G-S3 escape regime: WiFi-loss →
      escape alert while connectivity remains → serialized GNSS/LTE fix loop
      → breadcrumbs → recovery. TinyGSM, never hand-rolled AT commands.
      Harness-mounted enclosure. Gets its own plan when reached.
- [ ] **Slice 7 — hardening.** Gaskets, wear testing, battery curve
      calibration, maybe magnetic pogo charging.

---

## Backend (built)

**Supabase + Vercel**, live. Project ref `pfaliygypoxcocdevwaa`.

- **Every table is RLS deny-all.** The anon key can read nothing and write
  nothing (verified: SELECT returns `[]`, INSERT throws an RLS violation).
- **`ingest` edge function** — the one endpoint the collar talks to.
  Authenticates a per-device secret (`x-device-key`, sha256 vs
  `devices.key_hash`) and can only cause inserts. A found collar's
  credential is worthless for reading history.
- **`read` edge function** — the dashboard's single data endpoint
  (`x-read-key`, same hash pattern, `read_keys` table). Serves one fixed
  aggregate payload; cannot run arbitrary queries.
- **`deadman` edge function** — pg_cron hits it every 5 minutes; no
  heartbeat for 30 min → alert row + SMS (Twilio via function secrets; a
  logged stub until those are set). Absence of data is itself a signal —
  this is the only alert that doesn't require the device to be alive.
- **Simulator** (`tools/simulator/`) speaks the identical ingest contract
  the firmware will; a 14-day synthetic seed (same model in SQL,
  `supabase/seed-synthetic.sql`) backs the dashboard until real data exists.
- Secrets live outside git (session-local + deployment env). Rotating a
  credential = update one hash row.

Dashboard: Next.js on Vercel, mobile-first, server-side reads only (the read
key never reaches the browser). Charts follow the dataviz-skill method with
the validated ordinal ramp for rest/light/active.

---

## Explicitly not in scope

Native phone app · heart rate · bark detection · temperature sensing ·
custom PCB.

Note that **cellular has moved from "out of scope" to "required"** as a direct
result of goal 1. This is the one item from the original exclusion list that
did not survive review.

---

## Risks and open questions

1. **Every power figure here is an estimate.** The XIAO ESP32C3 is spec'd at
   ~44µA deep sleep, but a real board's power LED and charge IC can put it
   into the milliamp range. One multimeter reading gates the entire project's
   viability. Do this early.
2. **LTE-M coverage is not uniform.** AT&T and Verizon carry LTE-M; T-Mobile
   is NB-IoT. Confirm coverage at the house and on usual walking routes, and
   verify current IoT SIM pricing, *before* buying the modem.
3. **GNSS antenna orientation is uncontrolled** on a collar that swings. Patch
   antennas want sky view. Expect degraded fix quality and longer TTFF than
   any datasheet suggests.
4. **LiPo on a live animal** is a genuine safety issue — puncture or crush
   risks thermal runaway. Protected cell, hard shell, no charging while worn.
5. **FDM prints are not waterproof by default.** IP65 needs a designed gasket
   groove and a sealed or plugged USB port. Kona drinks, swims, and gets
   rained on.
6. **Clone accelerometers are rampant.** Slice 1 reports `WHO_AM_I` and reads
   back its own config precisely because a clone that silently ignores a
   config write would poison the threshold calibration invisibly.

---

## Development environment

Authored in a remote cloud session; **flashed and run on a Windows box over
USB**. Compiling is possible in the cloud, flashing is not, and nothing is
called "working" until it has been observed on real hardware.

Toolchain is PlatformIO with pinned dependencies (`firmware/platformio.ini`).

⚠️ **This environment's network policy blocks the PlatformIO package registry**
(`api.registry.platformio.org` returns 403 at the proxy), so the ESP32
toolchain cannot be downloaded and full target builds cannot run here. Slice 1
was instead verified by compiling `main.cpp` against stub Arduino headers with
`g++ -Wall -Wextra` — that catches syntax and type errors but proves nothing
about the board target. Allowing `*.registry.platformio.org` in the
environment's network policy would restore real compile verification.

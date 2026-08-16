# kona-bear

A DIY wearable for Kona (~17kg / 37lb dog): accelerometer-derived activity and
rest scoring, plus GPS location with escape detection, on a mobile-first web
dashboard.

**Status:** slice 1 authored, not yet flashed. No hardware has run this code.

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

### v1 as revised (pending sign-off on the modem)

| Part | Role | Notes |
|---|---|---|
| Seeed XIAO ESP32C3 | MCU, WiFi/BLE, LiPo charging | Kept. Lower deep-sleep draw than S3. |
| **LTE-M modem w/ GNSS** (SIM7080G class) | tracking + escape reporting | **Replaces the NEO-6M outright.** |
| MPU6050 | accelerometer | Breadboard only — see below. |
| 1500-2000mAh LiPo | power | Protected cell, hard shell, never charge while worn. |
| 3D-printed enclosure | housing | IP65 needs a gasket groove; USB port is the leak path. |

Rough cost ~$55-65 plus a prepaid IoT SIM. Still under half a Fi collar's
hardware with no annual subscription.

**Why the modem replaces rather than supplements the GPS:** the SIM7080G class
has GNSS built in, so one module does both jobs. It also eliminates the
NEO-6M's worst property — you sequence its power over AT commands instead of
trying to gate a 45mA load off a GPIO that cannot legally drive it.

### Known-bad parts to replace before the enclosure is finalized

- **MPU6050** is a 2011-era part, not recommended for new designs: ~3.9mA
  active, no onboard activity engine, 1024-byte FIFO. Fine for slice 1
  because it's cheap and already in hand. Swap to **BMA400** (~14µA, onboard
  activity detection) or LIS3DH before committing enclosure geometry.
- **NEO-6M** — dropped entirely, see above.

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

- [x] **Slice 1 — prove the sensor loop.** XIAO + MPU6050 on a breadboard,
      firmware logging raw fixed-rate accelerometer samples as CSV over
      serial. Authored; awaiting flash.
- [ ] **Slice 2 — calibration.** Capture real sessions on Kona (sleeping,
      walking, playing, car ride) and derive the rest/light/active thresholds
      from that data.
- [ ] **Slice 3 — duty-cycled sampler.** Convert continuous logging to
      wake / burst-sample / reduce / store / sleep. Measure real deep-sleep
      current. This is the gate on every battery claim in this document.
- [ ] **Slice 4 — WiFi + backend.** Heartbeat to Supabase, insert-only RLS
      policy, dead-man's switch.
- [ ] **Slice 5 — dashboard.** Mobile-first, on Vercel. Daily trend plus
      last-known-location and boundary status.
- [ ] **Slice 6 — cellular + GNSS.** Escape regime, alert on WiFi loss,
      live tracking.
- [ ] **Slice 7 — enclosure.** Gasketed IP65 print, antenna orientation,
      wear testing.

---

## Backend

**Supabase + Vercel** (decided). ESP32 POSTs directly to the Supabase REST API
using an **insert-only RLS policy** — the device key must not be able to read
history or delete rows, because a collar is a physically recoverable object.
Dashboard deploys to Vercel.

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

# Shopping list — one combined order

Researched 2026-08-16 (web search; vendor sites were partly unreachable from
the dev environment, so items marked **UNVERIFIED** need a 30-second check at
the listing before you click buy). Prices move; treat all of them as ±20%.

## The decision this list encodes

- **Two builds, not one.** A slim **activity pod** (collar-viable, ~35g) and a
  **tracking pod** (harness-mounted — a cellular dev-board build is 5-7× the
  volume of a Fi Series 3 and physically does not belong on a flat collar).
- **Zero soldering.** Every connection is a plug: STEMMA QT/Qwiic for the
  sensor, JST-PH for the battery, 18650 holder for the tracking board.
- Fi Series 3 benchmark for reference: **51 × 28 × 10 mm, 28 g** ([spec](https://support.tryfi.com/hc/en-us/articles/360056034694-Fi-Series-2-Vs-Fi-Series-3-Collars)).

## Activity build (MVP — build first)

| # | Part | ~Price | Where | Notes |
|---|------|--------|-------|-------|
| 1 | **Adafruit Feather ESP32-S3** (PID 5477 or 5323) | ~$18 | adafruit.com | STEMMA QT port + JST-PH 2.0 battery jack + charger + fuel gauge onboard. **Verify current PID/price — recommended from model knowledge, not the research sweep.** |
| 2 | **SparkFun BMA400 Qwiic** (SEN-21207) | $10.50 | [sparkfun.com](https://www.sparkfun.com/products/21207) | <14.5µA, on-chip activity engine + wake-on-motion interrupt. The right part for a wearable. |
| 3 | **STEMMA QT / Qwiic cable** (100mm, PRT-14427 or Adafruit 4210) | ~$1.50 | either store | JST-SH 4-pin both ends. Qwiic ≡ STEMMA QT. |
| 4 | **LiPo 500mAh w/ JST-PH 2.0 + protection** (Adafruit 1578) | $7.95 | [adafruit.com](https://www.adafruit.com/product/1578) | 29 × 36 × 4.75 mm, 10.5g. Plugs straight into the Feather. |

Activity pod stack-up estimate: **~50 × 30 × 15 mm, ~35-40g** — genuinely
collar-viable. (Fi is 10mm thick; we're ~15mm. Close enough for v1.)

## Tracking build (buy now, build in slice 6)

| # | Part | ~Price | Where | Notes |
|---|------|--------|-------|-------|
| 5 | **LilyGO T-SIM7080G-S3** | $18-40 | [Amazon](https://www.amazon.com/LILYGO-ESP32-S3-T-SIM7080G-S3-Development-Supports/dp/B0BW3NN54L) (faster) or [AliExpress official](https://www.aliexpress.com/item/1005005188988179.html) ($17.06) | ESP32-S3 + LTE-M/NB-IoT + GNSS + PMU + solar input + **18650 holder** (= solder-free power). LTE + GPS antennas included. Get the **with-PMU** variant. |
| 6 | **Protected 18650 cell** (e.g. NCR18650B w/ protection) | ~$8-10 | Amazon/18650batterystore | 45-50g. Protection circuit is mandatory — this rides a dog. |
| 7 | **1NCE IoT SIM** | $14 one-time | [1nce.com](https://www.1nce.com/en-us/1nce-connect/pricing) | 10 years / 500MB / LTE-M. No monthly bill — beats Hologram (~$140/10yr) and KORE (~$300/10yr) at our volume. |
| 8 | **Seeed XIAO ESP32C3** | $4.99 | [seeedstudio.com](https://www.seeedstudio.com/Seeed-XIAO-ESP32C3-p-5431.html) | Future miniaturization path only. Its battery pads need two solder joints (underside — confirmed); park it in the drawer. |

## Safety net

| # | Part | ~Price | Notes |
|---|------|--------|-------|
| 9 | **Tractive GPS Dog** | ~$36 + ~$8-13/mo | Kona's real safety while we build. Cancellable. Also our enclosure/mounting reference unit — study how it clips before designing ours. |

**Total: ~$105-125 in parts + Tractive.**

## Gotchas (carry into the build)

1. **SIM7080G cannot run GNSS and LTE simultaneously** — confirmed by
   [LilyGO's own README](https://github.com/Xinyuan-LilyGo/LilyGo-T-SIM7080G)
   and SIMCom's app note (shared RF chain). Firmware must serialize:
   radio off → fix → radio on → upload. Ignore this and the modem hangs.
2. **LilyGO's battery jack is JST 1.25, not JST-PH 2.0** — hobby LiPos won't
   plug in. The 18650 holder sidesteps it entirely; that's why it's the pick.
3. **Two USB ports on the LilyGO board do different jobs**: USB-C programs
   the ESP32-S3; micro-USB is only for modem firmware. Classic first-hour trap.
4. **US carriers: target LTE-M on AT&T.** Verizon wants device certification;
   T-Mobile is NB-IoT-first, and NB-IoT has no cell handover — wrong for a
   moving dog. AT&T is [sunsetting NB-IoT](https://www.business.att.com/products/lpwa.html)
   but committed to LTE-M.
5. **LiPo charge window is 0-45°C.** Sun + dog + black enclosure exceeds it.
   Never charge while worn; the firmware should gate charging on temperature
   when we get there.
6. **Measure every board with calipers on arrival** before designing the
   enclosure. Published dimension data in this category is unreliable — the
   T-SIM7080G-S3's PCB footprint could not be verified from any source
   (≥70 × 25 mm derived from the 18650 holder; UNVERIFIED).
7. **Chew risk is a fire risk.** Punctured LiPo → thermal runaway. Hard-shell
   enclosure, and don't leave the pod where a bored dog can get it.

## Rejected alternatives (so we don't re-litigate)

- **Walter (ESP32-S3 + Sequans GM02SP)**, €50: concurrent GNSS+LTE (no mutex),
  55 × 24.8 mm. The escape hatch if the SIM7080G mutex ever becomes
  intolerable. Not picked: pricier, smaller community, and our duty cycle
  tolerates the mutex.
- **Blues Notecard Cellular**, $49 incl. 10yr data: friendliest developer
  experience (JSON API, no SIM management) but needs a Notecarrier + host
  board — total cost higher, and it hides exactly the layer we want to learn.
- **LilyGO T-A7670G**: LTE Cat-1, not Cat-M — wrong power class for a collar.
- **MPU6050 + NEO-6M** (original spec): superseded — see PROJECT.md.

# kona-bear

A DIY activity + GPS wearable for Kona, a 37lb dog.

Accelerometer-derived activity/rest scoring, plus real-time location tracking
when she gets loose. Mobile-first web dashboard.

- **[PROJECT.md](PROJECT.md)** — goals, architecture, hardware, roadmap, risks
- **[CLAUDE.md](CLAUDE.md)** — working conventions for this repo
- **[docs/shopping-list.md](docs/shopping-list.md)** — the parts order
- **[firmware/](firmware/)** — ESP32 firmware (PlatformIO)
- **[dashboard/](dashboard/)** — mobile-first Next.js dashboard (Vercel)
- **[supabase/](supabase/)** — schema, seed, and edge functions (ingest/read/deadman)
- **[tools/simulator/](tools/simulator/)** — synthetic Kona; the firmware's contract test

**Status:** backend + dashboard live on 14 days of synthetic data; slice-1
firmware authored, never flashed. No hardware exists yet.

## Flashing (Windows box)

The board is not present in the development environment. To run slice 1:

```
cd firmware
pio run -e seeed_xiao_esp32c3 -t upload
pio device monitor -b 115200
```

Wiring — XIAO ESP32C3 to MPU6050:

| XIAO | MPU6050 |
|---|---|
| 3V3 | VCC |
| GND | GND |
| D4 (GPIO6) | SDA |
| D5 (GPIO7) | SCL |

Output is CSV on stdout. Capture it to a file and keep the `#` comment lines
with it — they record the range and sample rate the data was taken at.

```
pio device monitor -b 115200 > kona-session-01.csv
```

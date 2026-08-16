# kona-bear

A DIY activity + GPS wearable for Kona, a 37lb dog.

Accelerometer-derived activity/rest scoring, plus real-time location tracking
when she gets loose. Mobile-first web dashboard.

- **[PROJECT.md](PROJECT.md)** — goals, architecture, hardware, roadmap, risks
- **[CLAUDE.md](CLAUDE.md)** — working conventions for this repo
- **[firmware/](firmware/)** — ESP32-C3 firmware (PlatformIO)

**Status:** slice 1 (raw accelerometer capture) authored, not yet flashed to
hardware.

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

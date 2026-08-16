# CLAUDE.md — kona-bear

Working notes for agents and humans in this repo. Read `PROJECT.md` for what
we're building and why; this file is about *how we work here*.

## What this project is

A DIY wearable for a dog (Kona, ~17kg / 37lb): accelerometer-derived
activity/rest scoring plus GPS location with escape detection, surfaced on a
mobile-first web dashboard.

## Shape

Minimal. Two deliverables, no more:

- `firmware/` — ESP32-C3 firmware (PlatformIO, C++/Arduino framework)
- `dashboard/` — mobile-first web dashboard (not yet created)

There is deliberately **no Python scaffold**, no notebooks, no analysis
package. If a one-off computation is needed, do it inline and throw it away.

## Hard constraint: the board is not here

This repo is developed in a remote cloud session. **Compiling is possible
here; flashing and running are not.** The physical XIAO ESP32C3, the
breadboard, and Kona all live on a Windows box connected over USB.

That means:

- Firmware can be **compile-verified** in the cloud session
  (`pio run -e seeed_xiao_esp32c3`) and that is expected before commit.
- Firmware is **never** claimed to work until it has been flashed and observed
  on real hardware. "Compiles" and "works" are different claims — say which
  one you mean.
- Anything requiring a serial port, a real IMU reading, a GPS fix, or a live
  dog is a task for the Windows box. Flag it explicitly; never fake it.

## Toolchain

- **PlatformIO** (not Arduino IDE) — dependencies pinned in
  `firmware/platformio.ini` so cloud builds and local builds match.
- Board: `seeed_xiao_esp32c3`, framework `arduino`.
- Windows flashing: VS Code + PlatformIO extension, or `pio run -t upload`.

## Firmware conventions

- **Direct register access over `Wire` for the IMU, no vendor library.** This
  is a calibration instrument first; hiding scale factors behind a library
  abstraction defeats the purpose. Register addresses get a named constant and
  a datasheet-matching comment.
- Power budget is the project's binding constraint. Any code that keeps the
  MCU awake, holds a radio on, or polls in a busy loop needs a comment
  justifying it. Default posture is asleep.
- Serial output that is meant to be captured is **CSV with a header line**, so
  it drops straight into a spreadsheet or a plot without reshaping.
- Prefer explicit GPIO numbers with a comment naming the silkscreen pin
  (`// GPIO6 == D4 == SDA on XIAO ESP32C3`) over relying on board defaults.

## Claims and honesty

Battery-life numbers, range numbers, and fix-time numbers are **measured or
labelled as estimates** — never stated flatly from a datasheet. The datasheet
deep-sleep figure for this board and the figure you get on a real board with
its power LED populated are not the same number, and the whole project's
viability rides on that gap.

## Git

- Branch: `claude/kona-bear-dog-wearable-es976j`
- Commit messages: imperative subject, body explaining *why* when the reason
  isn't obvious from the diff.
- Do not open a PR unless asked.

## Note on provenance

This file was authored in a Claude Code session that did **not** have the
user's DeveloperOS `/grill` and `/plan` skills installed, so it does not
follow that template. Reconcile against the standard template when those
skills are available.

# Documentation screenshots — capture workflow

> Status: **implemented, not tested on hardware** (2026-11-11).
> Scope: **dev builds only** — `[ESP216]` exists only with
> `ESP3D_SNAPSHOT_FEATURE`, which `cmake/dev_tools.cmake` forces to 0 in
> `PROD_BUILD`.

## 1. Goal

The number of screens × views × button levels × firmwares × resolutions makes
the screenshots of the user documentation hard to keep up to date. The goal is
a repeatable session that produces every file with its **final name**, so that
the documentation does not change.

## 2. Chosen design: user-driven, script-guided

The firmware does not navigate by itself: **the user sets the pendant in each
state**, the PC script only names and triggers the captures.

1. `tools/user-docs/snapshot_capture.py` prints the next entry of
   `tools/user-docs/screenshots.json` (file name + description).
2. The user puts the pendant on that screen / view / button level and presses
   Enter.
3. The script sends `[ESP216]SNAP name=<name> json=yes`, waits for the answer,
   then shows the next entry (`s` skip, `r` retake previous, `q` quit,
   `--start <name>` to resume).

Firmware impact: one optional parameter on `[ESP216]` (§3). No change to the
screens, the screen manager or the gcode host.

Usage: [tools.md — `tools/user-docs/`](../guides/tools.md#toolsuser-docs).

## 3. `[ESP216]` `name=` parameter

```
[ESP216]SNAP [name=<file>] json=<no> pwd=<user/admin password>
```

- `name=` present → `/screenshots/<file>.raw` on the SD card (folder created
  when missing, existing file overwritten so a capture can be retaken).
- `name=` value: letters, digits, `_`, `-`, 1–64 characters (no path, no
  extension) — anything else is rejected with an error, so the file always
  lands in `/screenshots/`.
- `name=` absent → unchanged behavior, `/snapshot<millis>.raw`.
- The capture is synchronous: the answer is sent once the file is written,
  which is what the script waits for.

## 4. Transport

Use the link that is **not** the CNC link:

- CNC on serial (default SKU: serial CNC + WiFi remote) → telnet.
- CNC on WiFi → the serial port (UART0 is free), or USB-CDC on S2/S3.

Screens that only exist with one transport (WiFi scan, server scan, BT scan,
output selector variants) are captured in a second session on the other
variant; skip them with `s` in the first one.

## 5. `screenshots.json`

Initial content generated from the images referenced by
`docs/user documentation/user_doc/user_documentation.md` (order of the
document, description = section heading + alt text), plus the new captures
listed in [a14_user_doc_screenshots.md](a14_user_doc_screenshots.md). The
descriptions are meant to be edited by hand (what to show, which view, which
button level, lock state…).

Not in the list: `status_screen_workspace` (obsolete) and the files of
`images/screens/` that the document does not reference.

## 6. Rejected alternative (kept for reference)

A fully automatic run (`[ESP216]` with `screen=` / `view=` / `buttons=` /
`wait=`, scenario file streamed by `[ESP700]`) was studied: it needs an
asynchronous capture on the LVGL task, a new wait state in the gcode host (the
host task also processes CNC RX and polling, so `[ESP216]` must not block it),
and a preset function per multi-state screen (like
`statusScreen::setInitialState()`). Rejected for now: large firmware impact,
and flow-driven screens (probe, change tool) or popups could not be reached
anyway. The user-driven workflow covers every screen with a one-parameter
change.

# TS35 mobile host screen: design spec

A phone version of the JZ-TS35 3D-printer touch-screen UI. The design source is the canvas
[TS35 mobile printer screens](https://claude.ai/artifact/RM8bjQU3H44PedduDEBsS4) (private to you).
This folder is a copy you can implement from:

| Path | What it is |
|---|---|
| `DESIGN.md` | This spec: findings, rules, tokens, components, every screen, navigation, printer commands |
| `tokens.css` / `tokens.json` | Design tokens (colors, type, spacing, radii, sizes) |
| `screens/*.dc.html` | Source of each screen: plain HTML with inline styles and a small JS class holding the state logic |
| `screens/canvas.json` | Canvas index: frame positions, titles, row grouping |

> The `.dc.html` files are the design editor's format. Their markup and inline styles are normal HTML/CSS you can copy
> straight across. `{{ name }}` is a value from the `renderVals()` method at the bottom of the file.
> `<sc-for list>` is a loop and `<sc-if value>` is a condition. They do not open on their own in a browser
> (they need the editor's `support.js`), so look at them in the canvas and read them as reference code.

---

## 1. Findings: the original TS35 UI

Source: `JZ-TS35_40_480X320Screenshots/2.ui_english/2-*.png` (40 screens, 480×320 landscape, English theme;
folders `0`–`11` are the same screens in other themes and languages) and `Introduction/Screensnap/*.png`.

| TS35 screen | Screenshot | What it does | Mobile screen |
|---|---|---|---|
| Home | 2-0 | 6 coloured tiles: Preheat, Motion, Change Filament, Tools, Print, WIFI. E0/E1/Bed temps shown in the corner of the Preheat tile | `Main` |
| Preheat | 2-1 | ABS/PLA presets, temperature graph, Nozzle and Bed on/off switches with −/+ and value; extruder switch in the header | `Preheat` |
| Number keypad | 2-2 | Full-screen value entry: −1/+1/−10/+10, digits, ±, ., backspace, confirm | `Keypad` |
| Motion | 2-3 | Round jog wheel ±X/±Y/±Z, centre Home XYZ, step 0.1/1/10/50 mm, home X/Y/Z, motors off | `Motion` |
| Extruder | 2-5 | Low/Medium/High speed, 10 mm length, extrude/retract, fast load/unload, switch extruder | `Filament` |
| WLAN list / Networking | 2-30, 2-32 | Scan for networks; when connected: "manage remotely", local IP, SN | `Network` |
| File list | 7Filelist, 2-7 | 2×2 tiles (folders/files, NEW badge), SD/USB, left/right paging | `Files` |
| Confirm print | 2-33 | "Are you sure to print?", file name, Ending Sound switch, Delete, Reservation, Yes | `Confirm` |
| Printing | 2-4, 2-36 | Status, timer, Z, file name, %, bed/E0/E1 with −/+, speed/flow/fan %, play/pause/stop, tuning; AutoOff/AutoSave indicators | `Printing` |
| Tuning | 7Tuning | Tiles: Custom, Temp, Motion, AutoOff, Exchange, Gcode, Extruder, AutoSave | `Tuning` |
| Print finished | 2-29 | File name, elapsed time, "Yes to hold on heating", Again, Delete | `Finished` |
| Recovery | 2-12 | "There's an unfinished task", file, Z/X/Y, fan/speed/flow, temps; Drop / Back / Recovery | `Recovery` |
| Tools | 2-28 | Offline, Endstop, Leveling, PowerOff, Setting, Gcode Group, Gcode, Back, About, Printer firmware | `Tools` |
| Leveling guide | 2-13, 2-14 | Bed points, "tool will move along points", next, home Z, settings | `Leveling` |
| Endstop monitor | 2-20 | X/Y/Z MIN/MAX Open/Triggered, filament runout sensors 1 and 2, auto refresh every second | `Endstops` |
| G-code echo | 8gcode-echo, 9gcode-echo-keyboard | Command field, scrolling log of sent commands and replies | `Console` |
| Control / settings | 2-8, 2-16, 2-17, 2-19, 2-21, 2-23, 2-25, 2-35 | Warning/Ending sound, AutoSave, AutoOff, Reservation, Exchange, Gcode group, endstop MIN/MAX setup, build size, delta?, language (11), screen calibration, save to EEPROM/revert | `Settings` |
| About | 2-10 | Model JZ-TS35, maker, Ver V3.0.0, SN, upgrade link | `About` |
| SD removed | 2-6 | Message only | Not drawn. Use a toast or banner |

Other facts from the repo:
- Firmware: Marlin and Repetier (README). The mobile UI assumes **Marlin** G-code.
- Update: copy `UPDATE.BIN` to an SD card, insert it into the screen, restart (`how-to-update.txt`).
- Two extruders (E0/E1) and one bed everywhere; two filament runout sensors.
- Thumbnails of G-code files are supported (`thumbnail.jpg`, `JZViewer_Thumbnails_View`).
- A Cura plugin, "WiFi Helper", sends files over Wi-Fi.
- 11 languages: 简体中文, 繁體中文, English, Русский, Español, Français, Português, Deutsch, 日本語, 한국어, Turkish.

## 2. What changed from TS35 and why

1. **Portrait phone, no scrolling.** Every screen is exactly one viewport tall. Long content is paged (files) or
   clipped to the newest lines (console log), never scrolled.
2. **One header pattern.** Back button (44×44) + title + at most one action on the right.
3. **Print comes first.** On Home, Print is the large red card. Temperatures are a readable card, not tiny corner text.
   Quick actions (Home all, Cool down, Motors off) are on Home.
4. **Tuning works while printing.** The TS35 tile menu becomes −/+ rows that apply straight away: speed, flow, fan,
   nozzle, bed, and **Z offset (babystep)**, which is new.
5. **The status of things is shown in words.** "Heating, extrusion unlocks at 180°", "Hot enough to extrude",
   "Live · 1 s", "Connected · remote control on".
6. **Leveling is guided.** A bed diagram with 5 numbered points, progress dots, and an instruction for the current corner.
7. **Endstops are easy to diagnose.** Triggered = solid orange, Open = outlined, with a tip for testing by hand.
8. **Touch targets are ≥44 px.** Main actions are 56–64 px tall and sit at the bottom, within thumb reach.
9. **Dark theme.** It keeps TS35's four tile colours as category accents (green, orange, blue, red).

## 3. Layout rules (all screens)

- Design frame **390 × 844** (iPhone 12–15). Root: `height: 100dvh; overflow: hidden; display: flex; flex-direction: column; gap: 14px`.
- Padding: **52 px top** (status bar / safe area), **16 px sides**, **28 px bottom** (home indicator).
  In code use `env(safe-area-inset-top/bottom)` with these as minimums.
- **Exactly one block per screen is flexible** (`flex: 1; min-height: 0`) and takes whatever height is left:
  the Home tile grid, the Preheat chart, the Motion jog pad, the file list, the print progress card, and so on.
  This is how each screen fits any phone height without scrolling.
- Inside the flexible block use `grid-template-rows: repeat(N, minmax(0, 1fr))` so rows shrink evenly.
- Smaller phones (≤ 667 px tall): the flexible blocks shrink first. If that is not enough, drop the secondary
  sub-labels (12 px grey lines) under tiles.
- Gaps: 14 px between sections, 8 px inside groups, 12 px between tiles.

## 4. Tokens

See `tokens.css`. Summary:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0B0D11` | Page background |
| `--surface` | `#151920` | Cards |
| `--surface-2` | `#171B22` | Header buttons, secondary buttons |
| `--surface-3` | `#22272F` | Stepper buttons, progress tracks |
| `--line` | `#252A33` / `#2A3039` | Dividers / outlines, switch off |
| `--text` | `#EEF1F5` | Primary text |
| `--text-2` | `#C9D0DA` | Body text in cards |
| `--muted` | `#98A2B3` | Labels, sub-labels (≥ 4.5:1 on `--bg` and `--surface`) |
| `--green` | `#34C77B` | OK, connected, on, Preheat/Wi-Fi/Settings, X axis |
| `--orange` | `#F5A524` | Nozzle/hot, warnings, triggered, Motion, Y axis, main heat action |
| `--blue` | `#5B9BFF` | Bed, filament, info, Z axis |
| `--red` | `#FF5D57` | Print, stop, delete, danger |
| On-accent text | green `#07160E`, orange `#1C1302`, blue `#06101F`, red `#1A0807` | Dark text on solid accent fills |
| Tint | accent at 13–16 % opacity | Tile and chip backgrounds |

Type: **Inter** (UI) 400/500/600/700, **JetBrains Mono** 500/700 (every number: temps, coordinates, times, %, G-code).

| Role | Size / weight |
|---|---|
| Screen title (h1) | 22 / 700 (Home 24 / 700) |
| Big value | 26–28 mono 700; hero values 52 (progress) / 80 (keypad) |
| Tile label | 16–17 / 600 |
| Body / row label | 15 / 400–600 |
| Button | 15–17 / 600–700 |
| Sub-label / caption | 12 / 400, `--muted` |
| Micro label | 10–11 / 400–600 |

Radii: 9–11 (segment items, chips), 14 (header buttons, inputs, small cells), 16–18 (buttons, rows), 20–24 (cards).

Sizes: header button 44, stepper button 46–48, primary button 56, print controls 64, switch 52×30 (48×28 in lists).

## 5. Components

| Component | Spec |
|---|---|
| **Header** | 48 px tall row: back `<a>` 44×44 `--surface-2` r14 with chevron-left icon · `h1` flex 1 · optional right action (44 px tall icon or text button) |
| **Card** | `--surface`, r20, padding 14–16 |
| **Tile** (Home, Tools) | Accent tint background, r20, padding 14. Icon chip 36–40 solid accent, r11–12, dark icon. Label 16–17/600, sub 12 muted. Icon top, text at the bottom (`justify-content: space-between`) |
| **Primary button** | 56 h, r18, solid accent, on-accent text 16–17/700, optional 20 px icon |
| **Secondary button** | 52–56 h, r16–18, `--surface-2` or 1 px `--line` outline |
| **Stepper** | `[−] value [+]`: buttons 46–48 square r13–14 `--surface-3`; value 18–20 mono 700. Preheat value is an outlined box 92×48 labelled TARGET that opens the keypad |
| **Segmented control** | Track `--surface` or `--bg`, r12–14, padding 4. Item 36–44 h, r9–11; selected = `--text` background with `--bg` text; others muted |
| **Switch** | 52×30 track r15, padding 3, knob 24 white; on = green, off = `#2A3039`. Use `role="switch"` / `aria-pressed` |
| **Stat cell** | small label 11 muted over a 16 mono 700 value; `--surface` (or `--bg` inside a card) r14, padding 10×12 |
| **List row** | 50–56 h, divider `#222730`, label left, value plus chevron right |
| **Status pill** | 30 h, r10, 12/600, icon 14 or 8 px dot |
| **Progress bar** | 8 h, r4, `--surface-3` track, accent fill |
| **Progress ring** | 200 px SVG, stroke 14, track `--surface-3`; green while printing, orange when paused |

Icons are 24-grid outline icons, `stroke-width: 2`, round caps and joins, `currentColor` (Lucide style). Any Lucide-compatible
set will match: chevron-left/right, thermometer, move, disc (spool), wrench, wifi, sliders-horizontal, printer, home,
snowflake, power, play, pause, square, plus, minus, check, x, refresh-cw, history, folder, box (3D file), trash,
bell, save, terminal, layers, send, lock, zap, info, droplet, fan, gauge, clock, arrow-up/down, shuffle.

## 6. Screens

All values are example data unless they are marked as coming from TS35.

### Main (Home)
- Header: "JZ-TS35 · Marlin" caption + **h1 printer state** ("Ready to print" / "Printing 62%" / "Heating"). Right: Wi-Fi button (green when connected) → Network.
- Temperature card (whole card → Preheat): Nozzle 1, Nozzle 2, Bed. Each shows current temp (28 mono, orange for nozzles, blue for bed) and target ("target off" / "→ 200°").
- Print card: red, 80 h, "Print", "Choose a file from SD or USB" → Files. While a print is running, replace it with a mini progress card → Printing.
- 2×3 tile grid (flexible): Preheat, Motion, Filament, Tools, Wi-Fi, Settings.
- Quick actions row: Home all (`G28`), Cool down (`M104 S0` + `M140 S0`), Motors off (`M84`).

### Preheat
- Header action: Cool down.
- Presets (3 equal buttons, the active one solid orange): PLA 200/60, PETG 235/80, ABS 240/100. TS35 had ABS and PLA. Picking a preset sets both targets and turns both heaters on.
- Chart card (flexible): last 5 minutes, nozzle (orange) and bed (blue) lines, dashed target lines.
- Nozzle card: E1/E2 segmented control, on/off switch, "Now" temp, −/+ in steps of 5, target box → Keypad.
- Bed card: same, without the extruder control.
- Primary: "Heating to 200° / 60°" or "Start heating".
- Limits: nozzle 0–300, bed 0–120.

### Keypad (Set value)
- Header: × cancel, title names the value ("Nozzle 1 target").
- Display card (flexible): "Currently 26° · target 200°", value 80 mono orange + unit, range hint (turns red when above the limit).
- Nudge row: −10, −1, +1, +10.
- 3×4 keypad of 64 px keys: 1–9, `.`, 0, ⌫ (TS35's ± key was dropped because temperatures are never negative). At most 5 digits.
- Primary: "Set target". Reuse the same screen for every numeric setting (build size, Z offset, and so on).

### Motion
- Position card: X (green) / Y (orange) / Z (blue), mono 24.
- Step segmented control: 0.1 / 1 / 10 / 50 mm (as on TS35).
- Jog area (flexible): 3×3 XY pad (+Y top, −X left, Home XY centre, +X right, −Y bottom) + 84 px Z column (+Z, Home Z, −Z).
- Bottom: Home all (red primary) + Motors off.
- Commands: `G91` + `G1 X±step F…` + `G90`; `G28 X Y`, `G28 Z`, `G28`; `M84`.

### Filament
- Header: E1/E2 extruder control.
- Temperature card: "Nozzle 1 198° / 200°", progress bar, status text: green "Hot enough to extrude" or orange "Heating — extrusion unlocks at 180°". Use the firmware's `EXTRUDE_MINTEMP`.
- Two large buttons (flexible): **Load** (solid blue, feeds 100 mm) and **Unload** (retracts 100 mm): `M701` / `M702`, or `G1 E±100` relative.
- Manual extrude card: length 1/5/10/50 mm; speed Slow/Normal/Fast (TS35: Low/Medium/High); Retract / Extrude buttons; running "Extruded this session" counter.
- Disable Load, Unload and Extrude while the nozzle is below the minimum temperature.

### Network (Wi-Fi)
- Header action: rescan.
- Connected card (green outline): SSID, "Connected · remote control on", Local IP and Serial number cells.
- "Available networks" list (flexible, at most 5 rows of 56 px, strongest first): signal icon, name, quality/"Connected", lock. Tapping a row opens the password keyboard (not drawn).
- Hint card: send prints from Cura with the **WiFi Helper** plugin.
- States still to draw: scanning ("Scanning available WLAN…"), not connected, wrong password.

### Files (Print)
- Header action: history icon → Recovery / last job.
- Source control: SD card / USB drive.
- List (flexible, **6 rows per page**, rows share the height equally): folder rows (orange icon, "Folder · N files", chevron) and file rows (3D-box icon or thumbnail, name with ellipsis, "size · estimated time", red **NEW** badge). The last printed file is outlined in red with a play icon.
- Pager: previous / dots + "Page 1 of 3 · 16 items" / next. Swiping left/right also changes page.
- SD card removed: show an inline empty state, "SD card removed — insert a card" (TS35 2-6).

### Confirm print
- Header: back + "Start print?" + delete (red tint) → ask for confirmation, then delete.
- Preview card (flexible): the slicer thumbnail from the G-code (fallback: 3D-box drawing) with a "Slicer preview" tag.
- File name 20/700 + 3 stat cells: Est. time, Filament, Size.
- Options card: "Sound when finished" (TS35 Ending Sound), "Power off after cool-down" (TS35 AutoOff).
- Buttons: **Schedule** (TS35 Reservation) + **Start print** (red primary) → Printing.

### Printing
- Header: state line (green "Printing" / orange "Paused") + file name; Autosave and Auto-off pills.
- Progress card (flexible): ring with % and "Layer 21 of 48"; Elapsed / Remaining (green) / Z height.
- Temps row (→ Tuning): Nozzle 1, Nozzle 2, Bed. Each shows current and "of target"; an unused heater shows "off" in grey.
- Rates row (→ Tuning): Speed, Flow, Fan %.
- Controls: Stop 64×64 (red tint, **must ask for confirmation**) · Pause/Resume (flexible, white → green when paused) · Tune 64×64.
- Commands: pause `M25` (or `M0` / `M125` / `M600` depending on firmware), resume `M24`, stop `M524`.

### Tuning
- Header: "Tune print", "Applies live · 62% done", Reset.
- 6 stepper rows (62 h, coloured dot):

| Row | Step | Range | Command |
|---|---|---|---|
| Print speed | 5 % | 10–300 % | `M220 S` |
| Flow | 1 % | 50–200 % | `M221 S` |
| Part fan | 10 % | 0–100 % | `M106 S(0–255)` |
| Nozzle 1 | 5° | 0–300° | `M104 S` |
| Bed | 5° | 0–120° | `M140 S` |
| Z offset | 0.02 mm | ±2 mm | `M290 Z` (babystep) |

- 2×2 tiles (flexible): Swap filament (`M600`, TS35 Exchange), G-code → Console, Auto-off switch ("Needs power module"), Autosave switch ("Resume after outage", `M413 S1`).

### Finished
- Header: Delete file only.
- Centre (flexible): 112 px green check circle, "Print finished", file name.
- Stat cells: Total time, Filament, Layers.
- "Keep heaters on" switch (TS35 "Yes to hold on heating").
- Buttons: Print again (outline) + Done (green) → Home (heaters off unless the switch is on).

### Recovery (power loss)
- Centre block: orange lightning icon, "Unfinished print found", explanation.
- Card: file name + 62 % bar; 3×3 cells X, Y, Z, Nozzle, Bed, Fan, Speed, Flow, Elapsed (TS35 2-12 fields).
- Primary: Resume print (orange, `M1000`) · Not now · Discard (red tint, `M1000 C` / clear the recovery file).

### Tools
- 2×4 tiles (flexible): Leveling, Endstops, G-code (console), G-code groups (saved macros), Offline mode (print from the screen's own SD), Settings, About ("Screen V3.1 · Marlin"), Power off (red, "After nozzle cools").

### Leveling guide
- Header action: settings (points, Z hop, inset).
- Progress dots (current = wide orange, done = green) + "Point 2 of 5".
- Bed square (flexible, 1:1): dashed inset outline; points back-left, back-right, front-right, front-left, centre. Current = 64 px orange with a halo, done = green ✓, pending = outlined grey. "Front" tag on the bottom edge.
- Instruction card: "Slide a sheet of paper under the nozzle. Turn the knob under **the back-right corner** until the paper drags slightly."
- Buttons: Previous + Next point (the last one reads "Finish").
- Each point: `G28` once, then `G1 Z5` → `G1 X Y` → `G1 Z0`.

### Endstops
- Header pill: green "Live · 1 s" (poll `M119` every second).
- Axis card: columns MIN / MAX; rows X, Y, Z in axis colours. Triggered = solid orange box, open = outlined box with grey dot.
- Runout card: Sensor 1, Sensor 2.
- Tip card (flexible area): how to test by hand.
- Button → Settings endstop setup (MIN/MAX per axis, TS35 2-16).

### Console (G-code)
- Header action: Clear.
- Log (flexible): black panel, mono 13/1.6; **only the newest lines show** (`justify-content: flex-end; overflow: hidden`), with no scrolling. Sent commands in orange with a `>>>` prefix, replies in light green, warnings (TRIGGERED, errors) in light red. Keep the last 18 lines.
- Quick chips 3×2: G28 Home all, M114 Position, M105 Temps, M119 Endstops, M503 Settings, M115 Firmware.
- Input row: `>` prompt + text field (mono, placeholder "Type a command, e.g. G28") + orange send button. Upper-case the command before sending.

### Settings
- "Screen" group card: Warning sound, Finish sound, Autosave, Auto power off (switches with sub-labels) + Language ▸ (opens a list of the 11 languages).
- "Machine" group card: Build size ▸ (X×Y×Z, opens the keypad), Kinematics ▸ (Cartesian / Delta, TS35 2-35), Endstops ▸ (→ Endstops screen / MIN/MAX setup), Touch calibration ▸.
- Footer: "Saving needs EEPROM_SETTINGS enabled in firmware" (TS35 2-17) + Revert (`M501`) + **Save to EEPROM** (green, `M500`).

### About
- Device block: JZ-TS35, "JZ 3DP Touch Screen".
- Info rows: Screen version V3.0.0, Printer firmware Marlin, Serial number, Maker (ShenZhen JiZhi Technology), Updates (github.com/miblooming): values from TS35 2-10.
- "How to update" steps 1–3 (from `how-to-update.txt`).
- Button: Restart screen.

## 7. Navigation map

```
Main ─┬─ Preheat ── Keypad
      ├─ Motion
      ├─ Filament
      ├─ Network
      ├─ Settings ── Endstops
      ├─ Tools ─┬─ Leveling
      │         ├─ Endstops ── Settings
      │         ├─ Console
      │         ├─ Settings
      │         └─ About
      └─ Files ─┬─ Confirm ── Printing ─┬─ Tuning ── Console
                └─ Recovery ── Printing └─ (Stop) Finished ── Main / Printing (again)
On power-up with a saved job → Recovery.
```

Back always goes to the parent shown in each screen's header link.

## 8. Example data used in the mockups

These are placeholders to replace with live printer data: temperatures, positions, times, file sizes and durations,
Wi-Fi names ("Workshop", "Home-2.4G", …), IP 192.168.1.57, build size 220×220×250, PETG preset,
the console log. File names come from TS35 screenshots: Marble Machine, Iron Man MK6 Suit, Soldering Fingers.gcode,
OTTO_head_v3.gcode, model.gcode. SN 123456 and V3.0.0 come from TS35 2-10.

## 9. Not drawn yet

Wi-Fi password keyboard; scanning / not-connected states; language list; build size, kinematics and endstop
setup screens; G-code groups (macro editor); offline mode; Stop and Delete confirmation dialogs; SD removed toast;
Heating state on Home; light theme.

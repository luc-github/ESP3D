# Small display dashboard (172x320) and UI tiers study

**Date:** 2026-10-30
**Status:** study agreed with the user; no implementation yet
**Related:** `usb_device_cdc_client_study.md` (same first test board), `docs/architecture/screens_architecture.md`, `docs/architecture/display_drivers.md`, `docs/ui_resources/development.md`

## 1. Goal

Support 1.47" 172x320 displays as an **informative dashboard**, not as an interactive pendant.

Target product: a **WiFi bridge** to the CNC controller. Remote control and SD file streaming
go through the WebUI; the display shows what is happening. Touch is a **bonus**: the dashboard
must be 100% usable without it.

## 2. Boards

Two separate board directories are required: different display controllers and different pinouts.

| Board | Display | Touch | Board directory |
|---|---|---|---|
| Waveshare ESP32-S3-Touch-LCD-1.47 | JD9853, SPI (CLK 38, DIN 39, CS 21, DC 45, RST 40, BL 46) | AXS5106L, I2C (SDA 42, SCL 41, RST 47, INT 48) | `boards/ESP32_S3_TOUCH_LCD_1_47` (exists, headless today) |
| Waveshare ESP32-S3-LCD-1.47B | ST7789 (not named on the schematic, to confirm), SPI | none | `boards/ESP32_S3_LCD_1_47B` (created 2026-10-31, headless + `16mb_wifi_fluidnc_display_test`, driver `hardware/common/drivers/disp_st7789` = SPI wrapper around ESP-IDF `esp_lcd_new_panel_st7789`). Confirmed on hardware 2026-11-04 with the replacement unit: display test (colors, inversion ON, 34 px offset, vertical alignment, backlight 48; row 0 = side opposite the USB-C), small UI tier dashboard (same LVGL wiring as the Touch board, no touch, BOOT = page button), USB CDC device, WiFi AP, SD 4-bit at 20 MHz. The first unit was probably not dead: after an esptool flash over native USB the chip can stay in download mode until RESET is pressed. The `_display_test` variants of both 1.47 boards were removed after validation; the `BOARD_DISPLAY_TEST` code stays in `board_init.c` (build with `-D BOARD_DISPLAY_TEST=ON` to run it again) |

Touch-LCD-1.47 pins come from the existing `board_config.h` header comment (ESP3D 3.x platformio
env `waveshare_s3_touch_lcd147`, tested on hardware). No JD9853 or AXS5106L driver exists in the
repository: both are new.

### 2.1 ESP32-S3-LCD-1.47B pinout (from `to_port/1.47inch_Touch_LCD_Demo_ESP32/ESP32-S3-LCD-1.47B_schematic_diagram.pdf`)

| Function | GPIO |
|---|---|
| LCD RST / CLK / DC / CS / DIN | 39 / 40 / 41 / 42 / 45 |
| LCD backlight (MOSFET, PWM capable) | 46 on the schematic, **48 on the user's board** (board pinmap, 2026-10-31: 46 does not light it; the schematic may be another revision). 48 matches the Waveshare ESP32-S3-LCD-1.47 wiki and is confirmed on hardware (2026-11-04) |
| SD 4-bit SDIO: CLK / CMD / D0 / D1 / D2 / D3 | 14 / 15 / 16 / 18 / 17 / 21 |
| UART TX / RX | 43 / 44 |
| WS2812B RGB LED | 38 |
| QMI8658 IMU SDA / SCL / INT1 / INT2 | 48 / 47 / 13 / 12 |
| Battery ADC (ETA6098 charger on board) | 1 |
| BOOT key | 0 |
| Native USB D- / D+ | 19 / 20 |

USB-C VBUS feeds the board through diode D1 (MBR230) to VSYS. The board most likely **cannot output
5 V on VBUS** for a USB host role (to confirm, see §3).

### 2.2 Reference driver code (`to_port/1.47inch_Touch_LCD_Demo_ESP32/`)

The demo targets the **bare "1.47inch Touch LCD" module** wired to a generic ESP32-S3 (demo pins:
LCD SCLK 1, MOSI 2, CS 39, DC 41, RST 40, BL 6; touch SDA 15, SCL 7, RST 16, INT 17; 2 MB flash).
Its pins are NOT the integrated board pins; only the driver logic is reused.

- **JD9853** (`esp_lcd_jd9853`): standard `esp_lcd` panel driver (Espressif template) with a
  vendor init sequence. Settings used by the demo in portrait: `set_gap(34, 0)`, color inversion ON,
  RGB element order, 16 bpp, LVGL byte swap, SPI 80 MHz. Implemented as
  `hardware/common/drivers/disp_jd9853` with the `disp_st7796` layout (panel file + SPI wrapper +
  config header). The vendor init sequence and the orientation table (mirror bits, RAM offset
  moving to Y when X/Y are swapped) are kept from the Waveshare reference; the offset is a config
  field (`display.col_offset`, 34 for 172x320). Only RGB565 is supported (the vendor sequence forces
  COLMOD 0x05).
- **AXS5106L** (`esp_lcd_touch_axs5106`), I2C address 0x63, no init and no firmware upload, only a
  reset pulse on RST. Read 14 bytes from register 0x01: `points = data[1] & 0x0F`,
  `x = (data[2] & 0x0F) << 8 | data[3]`, `y = (data[4] & 0x0F) << 8 | data[5]`. Portrait needs
  `mirror_x`.
  Implemented as `hardware/common/drivers/touch_axs5106` (same public API shape as
  `touch_ft6336u`) on the **new** I2C master API, without the `esp_lcd_touch` component: the board
  creates the bus and passes the handle in the config. The rest of the repository still uses the
  legacy API and both cannot be linked in one firmware, see
  `docs/roadmap/i2c_new_api_migration.md`. Demo defects not copied: the write function returns
  nothing, I2C errors are ignored, the device handle is a global.
  The register write and the data read must be two transactions (STOP in between, as in the
  demo): with `i2c_master_transmit_receive` (repeated start) the touch did not work.

**Hardware bring-up (2026-10-31, 1.47 touch board, `BOARD_DISPLAY_TEST` variant):** confirmed
LCD pins (CLK 38, DIN 39, CS 21, DC 45, RST 40, BL 46), colors and inversion, 34 px column offset,
vertical alignment, touch wiring SDA 42 / SCL 41 / RST 47 (INT 48 not used, polling). The glass
corners are rounded: corner pixels are not visible. Touch-to-display mapping in portrait confirmed
(`invert_x` only, as in the demo).

Known trap for 172-pixel-wide panels: a column offset (typically 34 px on ST7789 172x320) must be
applied in the driver, otherwise the image is shifted or shows garbage.

The BOOT button (GPIO0) is usable as an input once the board has booted: it gives a minimal
interaction (page change) on both boards, including the one without touch.

## 3. Open hardware point: USB role

The ESP32-S3 has a single USB OTG controller, so the native USB-C port has **one role per build
variant**:

- **USB host** to the CNC controller (WiFi bridge use case, `USB_SERIAL_SERVICE`), or
- **USB device** to a PC (`USB_CDC_DEVICE_SERVICE`, see the USB CDC study).

The current `board_config.cmake` forces `USB_SERIAL_SERVICE OFF` (device role only). The host
variant must be added as an alternative, not mixed with the device role.

To verify on the Waveshare schematic: many CNC boards power their USB-UART bridge (CH340, CP2102)
from the cable VBUS. The ESP32 board must then **output 5 V on VBUS**, or a powered OTG adapter is
needed.

## 4. UI tiers architecture

### 4.1 Principle

The **UI tier** (layout philosophy) is separated from the **resolution** (pixel assets and
positions). Three mutually exclusive tiers:

| Flag | Directory | Target |
|---|---|---|
| `ESP3D_UI_SMALL` | `small_ui/` | 1.47" dashboard (172x320), informative |
| `ESP3D_UI_MEDIUM` | `medium_ui/` | current pendant UI (320x240 to 800x480) |
| `ESP3D_UI_BIG` | `big_ui/` | future UI adapted to 7" displays |

### 4.2 The tier is chosen by the board, not derived from the resolution

Four boards share `res_800_480`: esp32s3_8048s043c (4.3"), esp32s3_8048s050c (5"),
esp32s3_8048s070c and esp32s3_8048_touch_lcd_7 (7"). Only the 7" ones are meant to get the big UI.
Therefore:

- each `board_config.cmake` sets the tier, as it sets `RESOLUTION_SCREEN` today;
- resolution directories live **under each tier** (a big 800x480 layout differs from a medium one);
- `cmake/sanity_check.cmake` enforces exactly one tier with `check_single_selection` (same pattern
  as `FIRMWARES_LIST`), and checks that the tier + resolution combination exists.

### 4.3 The tier applies at every display level

`main/CMakeLists.txt` assembles the UI on three levels, each with `components/`, `screens/` and
`res_XXX/`: common (`display/`), family (`display/cnc/`) and firmware (`display/cnc/fluidnc/`).
The pendant screens (status, jog, probe, ...) live in the family and firmware levels, so the tier
split must exist at every level:

```
display/medium_ui/{components,screens}
display/cnc/medium_ui/{components,screens,res_320_240,...}
display/cnc/fluidnc/medium_ui/{components,screens,res_...}
display/small_ui/{components,screens}
display/cnc/small_ui/{screens,res_172_320}   (likely one CNC screen, no per-firmware code)
```

Tier-independent code stays at the root of `display/`: `esp3d_ui.cpp`, styles, translations,
`ui_resources` access, `critical_alert`, and the screen transition engine.

### 4.4 Couplings to cut

Code outside the screens includes screen headers directly:

- `main/display/esp3d_x_ui.cpp:41` includes `screens/update_screen.h`;
- `main/core/esp3d_x.cpp:49` includes `screens/update_screen.h`.

Each tier must provide the same entry points (splash, update screen, switch to main screen).

### 4.5 Impact on ui_resources tooling (deferred to the big UI)

The kit, UI Studio and `generate_resources.py` are keyed by resolution today. With
`big_ui/res_800_480` next to `medium_ui/res_800_480`, the key becomes tier + resolution. This is the
widest impact; it is done when the big UI starts, not before.

## 5. Small UI dashboard content

### 5.1 Base features (no touch)

| Area | Content |
|---|---|
| Network | STA/AP mode, SSID, RSSI bars, **IP in large font**, hostname / mDNS name |
| CNC link | Connection status (U/T/C/?/A), transport (USB / serial), detected firmware (FluidNC / grblHAL) |
| Machine state | Idle/Run/Hold/Alarm/Door/Home with color coding, alarm code |
| Activity | Streamed file name, progress %, elapsed / remaining time; or "WebUI client connected" |
| Last message | Last error / alarm as a temporary banner |
| QR code | WebUI URL; in AP mode, **WiFi join QR code** (needs `LV_USE_QRCODE 1` in the board `lv_conf.h`) |
| Pages | Status / Positions (WPos XYZ, feed, spindle) / Network; BOOT button cycles pages, optional auto-rotation |

Backlight timeout reuses `activity_monitoring`.

### 5.2 Bonus features (touch boards only)

- Swipe between pages, tap to show the QR code, brightness setting.
- Job control: Pause / Resume (`!` / `~`); **Stop only with hold-to-confirm** (accidental touches
  are frequent on a 1.47" screen).
- `$X` unlock and soft reset with the same hold-to-confirm.
- Possibly "restart last file". A full SD file list stays in the WebUI (too narrow at 172 px).
- **No jog**, on purpose: too small, safety risk, no handwheel.

### 5.3 Rules

- All data comes from `ESP3DValues` observers (change-only notifications), with throttled updates.
- The small UI reuses theme tokens, fonts and icons from the `ui_resources` partition.
- Both boards have 8 MB PSRAM, but any shared code added must stay valid for the worst memory
  configuration (see `CLAUDE.md`, memory constraints).

## 6. Implementation plan

1. **Display driver bring-up** (JD9853) and LVGL showing a label.
   Check: correct rendering on hardware, no color drift, no offset.
2. **Tier flags + small UI only**: new `small_ui/` directories; the medium tier keeps its current
   paths (no file moved).
   Check: all existing boards build unchanged; ESP32_S3_TOUCH_LCD_1_47 builds with the dashboard.
3. **Read-only status screen** wired on `ESP3DValues`, throttled.
   Check: network, CNC link and machine state displayed correctly on hardware.
4. **Pages, BOOT button, QR codes.**
5. **Touch driver** (AXS5106L) and touch actions with hold-to-confirm.
6. **Second board** ESP32-S3-LCD-1.47B (ST7789, no touch).
7. **Move the medium UI into `medium_ui/`**, pure move with no code change.
   Check: every board rebuilds identically. (Use `git mv` on the user side to keep history.)
8. **Big UI** later, together with the ui_resources tooling change (§4.5).

### 6.1 Small tier wiring as implemented (2026-10-31, steps 1-2, label screen confirmed on hardware)

Decision: the small tier uses **built-in LVGL fonts (Montserrat) and LVGL symbols only**, no
`ui_resources` partition (a boot splash is the only foreseeable image). Consequences:

- The board selects the tier in `board_config.cmake` with `set(UI_TIER "SMALL")` (plus
  `TFT_UI_SERVICE ON`). Unset = current pendant UI, unchanged. `cmake/sanity_check.cmake` rejects any
  other value and SMALL without `TFT_UI_SERVICE`.
- `cmake/features.cmake` defines `ESP3D_UI_SMALL` (and `ESP3D_TOUCH_FEATURE` if touch) but **not**
  `ESP3D_DISPLAY_FEATURE`: in core code that macro means "pendant UI" (translations, update screen,
  screen commands, ~40 files), so a small-tier board is headless for the core (log-only update
  callback). No medium flag exists yet; it comes with step 7.
- `main/CMakeLists.txt` compiles only `display/small_ui` for the small tier (no translations, no
  rendering client, no pendant screens).
- `main/core/esp3d_x.cpp` starts `esp3dSmallUi.begin()` where the pendant UI starts `esp3dXui`.
- `display/small_ui/esp3d_small_ui.cpp`: one LVGL task (core 1) that also runs
  `esp3dXValues.handle()`, so value callbacks run in the LVGL context, as in the pendant UI.
- The BSP initializes the panel, touch and LVGL (`board_init()`), and exposes `get_lvgl_display()`
  and `get_lvgl_lock()`. Board files: `lv_conf.h` (Montserrat 14 default + 28, `LV_MEM_SIZE` 32 KB),
  `CONFIG_LV_CONF_SKIP=n` in the board sdkconfig (LVGL 9.6 ignores `lv_conf.h` otherwise).
- `BOARD_DISPLAY_TEST` turns the UI off (it drives the LCD itself).

### 6.2 Dashboard content as decided with the user (2026-10-31, steps 3-4)

Replaces the §5.1 wish list for the 1.47 boards:

- Fonts: Montserrat 20 minimum (14 is barely readable on the 1.47" glass), 28 for large values.
- **Page 1**: top-left icon = remote access available to reach the board (`LV_SYMBOL_WIFI` = STA
  connected, text "AP" = own access point, `BLUETOOTH`; radio access has priority since the board
  can be reached that way), `LV_SYMBOL_USB` = USB CDC client connected, shown only without radio
  access, `LV_SYMBOL_WARNING` if none; top-right = network state: STA → `LV_SYMBOL_OK` / `LV_SYMBOL_CLOSE`,
  AP → number of connected stations (`esp_wifi_ap_get_sta_list`, orange if 0 = setup state, not an
  error, green otherwise);
  IP below (shown as soon as the AP runs, even without station).
  Activity: job (`job_status`/`job_progress`/`job_filename`) or update (`update_progress`/
  `update_status`, has priority) as title + arc with the % in the center; idle shows name + version.
- **No machine / firmware state** (no interaction possible) and no CNC link indicator: the core
  connection tracking stays display-only (`ESP3D_DISPLAY_FEATURE`), no core change.
- **Page 2**: SD card accessible and network name (SSID from `esp_wifi_get_config`). SD state from
  `sd.getState()`, which is not a passive read (it remounts the card unless busy): queried only on
  page entry, outside the LVGL lock. `busy` is shown as accessible (mounted, in use by another task,
  e.g. the SD log backend of dev builds writes every 200 ms).
- **Page 3**: TBD, optional; the page button cycles back to page 1 meanwhile.
- Page button: BOOT key (`UI_PAGE_BUTTON_PIN` in the board `board_config.h`, GPIO0), polled and
  debounced in the UI task.
- Findings: `current_ip` is declared but never set (IP read from `esp3dNetwork`); link / network
  state has no value notification (polled every 1 s with change detection); the headless update
  callback in `esp3d_x.cpp` also sets `update_progress` / `update_status` for the small tier.

Documentation is updated at each step: `screens_architecture.md`, `display_drivers.md`,
`ui_resources/development.md`, `CLAUDE.md` documentation index.

## 7. Open questions

- USB role of the bridge variant (host to CNC) and VBUS 5 V output (§3).
- ~~ST7789 1.47B pinout to be confirmed from the Waveshare documentation.~~ Done 2026-11-04: the
  Waveshare ESP32-S3-LCD-1.47 wiki gives the LCD and SD pins of §2.1 (BL 48), all confirmed on
  hardware.

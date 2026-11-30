# ESP3D Arduino → ESP3D-X IDF: porting analysis

> Generated: 2026-05-29  
> Source: ESP3D Arduino (`ESP3D/esp3d/`) vs ESP3D-X IDF (`Luc-ESP3D-X/`)  
> Out of scope: ESP8266 / ESP8285 (separate architecture, not targeted)

---

## 1. Chip coverage

| SoC | Arduino ESP3D | IDF ESP3D-X | Notes |
|-----|:---:|:---:|---|
| ESP32 (classic) | ✅ | ✅ | PiBot V1 (`pibot_pendant_v1_0` board) |
| ESP32-S2 | ✅ | ❌ | Native USB CDC; missing from IDF |
| ESP32-S3 | ✅ | ✅ | `ESP32_S3_WROOM_CAM`, `FYSETC_WIFI_PRO` boards |
| ESP32-C3 | ✅ | ✅ | `ESP32_C3_BARE` board |
| ESP32-C6 | ❓ partial | ❌ | Depends on Arduino version used |
| ESP32-H2 | ❌ | ❌ | BLE 5 only, no WiFi |

**Priority missing chip: ESP32-S2** — the only SoC with native USB CDC absent from IDF.

---

## 2. Features — porting status

### 2.1 Ported features ✅

| Arduino feature | IDF CMake | Notes |
|---|---|---|
| `WIFI_FEATURE` | `WIFI_SERVICE` | |
| `BLUETOOTH_FEATURE` (SPP) | `BT_SERVICE` (SPP + **BLE GATT**) | Extended: BLE absent in Arduino |
| `HTTP_FEATURE` | `WEB_SERVICES` / `WEBUI_SERVER` | |
| `WS_DATA_FEATURE` | `WS_SERVER_SERVICE` | opt, default OFF on PiBot |
| `MDNS_FEATURE` | `MDNS_SERVICE` | Enhanced: `_device-info` TXT records |
| `SSDP_FEATURE` | `SSDP_SERVICE` | |
| `NOTIFICATION_FEATURE` | `NOTIFICATIONS_SERVICE` | Email, Pushover, IFTTT, Telegram, HA, WhatsApp |
| `FILESYSTEM_FEATURE` | LittleFS + `USE_FAT_INSTEAD_OF_LITTLEFS` | |
| `SD_DEVICE_CONNECTION` | `SD_CARD_SERVICE` + `SD_SHARED_SERVICE` | |
| `GLOBAL_FILESYSTEM_FEATURE` | GlobalFS (WebDAV union) | |
| `WEBDAV_FEATURE` | `WEBDAV_SERVICES` | |
| `WEB_UPDATE_FEATURE` + `OTA_FEATURE` + `SD_UPDATE_FEATURE` | `UPDATE_SERVICE` (unified) | |
| `AUTHENTICATION_FEATURE` | `ESP3D_AUTHENTICATION` | HTTP session management |
| `GCODE_HOST_FEATURE` | `gcode_host/` | ✅ In progress — ACK/resend state machine |
| `ESP_LUA_INTERPRETER_FEATURE` | `LUA_INTERPRETER_SERVICE` | Native Lua 5.4 (Arduino used Lua 5.3) |
| `SENSOR_DEVICE` | `SENSOR_SERVICE` (DHT/BMP280/Analog) | |
| `BUZZER_DEVICE` | `BUZZER_SERVICE` | |
| `CAMERA_DEVICE` | `CAMERA_SERVICE` | opt, requires S3+PSRAM |
| `USB_SERIAL_FEATURE` | `USB_SERIAL_SERVICE` | opt, native USB MCU (S3/S2) |
| `DISPLAY_DEVICE` (OLED) | Full TFT/LVGL multi-resolution | Far beyond original: LVGL, multi-SKU |
| `TELNET_FEATURE` | `SOCKET_SERVER_SERVICE` | ⚠️ Renamed — raw TCP socket = functional telnet |
| `PIN_RESET_FEATURE` | *(recovery — to implement)* | See §4.5 |
| `TIME_SERVICE` / NTP | `TIME_SERVICE` | Partial: timezone edge cases, HW RTC missing |

### 2.2 Missing features ❌

| Arduino feature | IDF status | Related commands |
|---|---|---|
| `ETH_FEATURE` | ❌ Not targeted on V1 hardware | ESP116, ESP117, ESP118 |
| `CAPTIVE_PORTAL_FEATURE` | ❌ Not ported | *(no dedicated command)* |
| `FILESYSTEM_TIMESTAMP_FEATURE` | ❌ Not ported | — |
| `SD_TIMESTAMP_FEATURE` | ❌ Not ported | — |
| `DIRECT_PIN_FEATURE` | ❌ Not ported | ESP201 |
| `ESP_ACCESS_CONTROL_ALLOW_ORIGIN` (CORS) | ❌ Not ported | *(HTTP config)* |
| `ESP_GOT_IP_HOOK` | ❌ No explicit hook | ESP212 (printer side) |
| `ESP_GOT_DATE_TIME_HOOK` | ❌ No explicit hook | — |
| `ESP_AUTOSTART_SCRIPT` | 📋 Planned (backlog §9) | `ESP3D_LUA_AUTOSTART_SCRIPT` |
| `PRINTER_HAS_DISPLAY` | 🚫 N/A for pendant — **required for full Arduino port** | ESP212 |
| `OLED` (`DISPLAY_DEVICE OLED_*`) | ❌ Not ported (matrix `—`) | — |
| `PIN_RESET_FEATURE` *(recovery)* | ❌ Not ported (matrix `—`) | — |

### 2.3 Intentionally not ported 🚫

| Arduino feature | IDF decision | Reason |
|---|---|---|
| `FTP_FEATURE` | Not planned | Superseded by WebDAV + WS data channel |
| `COMMUNICATION_PROTOCOL MKS_SERIAL` | Not targeted | MakerBase protocol, out of pendant scope |
| `ESP_SERIAL_BRIDGE_OUTPUT` — **Serial bridge** | Not targeted | Bridges two physical UARTs (main ↔ secondary); pendant does not expose a secondary UART for bridging (ESP930, ESP931) |
| `serial2socket` module | ⏳ Undetermined — see §2.5 | Used by **ESP3DLib** (ESP3D embedded inside another firmware e.g. Marlin); not a standalone feature |

### 2.4 New features in IDF (absent from Arduino)

| IDF feature | Description |
|---|---|
| `BT_SERVICE` BLE GATT | Bluetooth Low Energy in addition to classic SPP |
| `WS_CLIENT_SERVICE` | Outgoing WebSocket **client** toward FluidNC/grblHAL |
| Hardware inputs (encoder, buttons, switch, pot) | Full physical input system |
| `TFT_BRIGHTNESS_CONTROL` | PWM backlight control |
| `UART_EXT_SERVICE` | Second external UART |
| Multiple CNC targets | FluidNC (default), grblHAL, GRBL, Marlin, Repetier, Smoothieware |
| LVGL multi-resolution | 320×240, 480×272, 480×320, 800×480 |
| `HTTPS_SERVICE` | TLS over HTTP (requires PSRAM) |
| `SENSOR_ANALOG` | Analog sensor (absent from Arduino sensor module) |

### 2.5 ESP3DLib — undetermined use case

**ESP3DLib** is an Arduino library variant of ESP3D designed to be **embedded inside another firmware** (e.g. Marlin, Repetier) rather than running as a standalone application. In this mode, the host firmware retains control of the main loop and serial port; ESP3D runs as a subsystem alongside it. The `serial2socket` module exists specifically to bridge the host firmware's serial stream to the TCP layer in this embedded context.

The IDF equivalent would be **"ESP3D-X as an IDF component"** — embedding the ESP3D-X subsystem into a larger IDF project (e.g. a CNC controller firmware that also hosts a WiFi/WebUI stack). This is technically possible with ESP-IDF's component model (`idf_component.yml`), but the approach has **not yet been evaluated** for ESP3D-X.

**Open questions:**
- Is there a concrete need for an IDF component variant (which host firmware would consume it)?
- Would the IDF component expose the same `serial2socket`-style bridge, or a different API?
- Memory budget: embedding ESP3D-X alongside a full CNC firmware on an ESP32 without PSRAM is likely infeasible; S3+PSRAM is probably the minimum viable target.

**Status: ⏳ Not yet decided** — track this separately once a target host firmware is identified.

---

## 3. ESP commands — comparison

### 3.1 Present in Arduino, missing in IDF

| Command | Function | Feature | IDF status |
|---|---|---|---|
| `ESP116` | ETH STA IP config (DHCP/STATIC) | `ETH_FEATURE` | 🚫 Not targeted |
| `ESP117` | ETH STA IP/Mask/GW | `ETH_FEATURE` | 🚫 Not targeted |
| `ESP118` | ETH fallback mode (BT/WIFI-SETUP/OFF) | `ETH_FEATURE` | 🚫 Not targeted |
| `ESP150` | Boot delay + verbose boot | none | ❌ To implement |
| `ESP161` | WebSocket `/wsdata` port | `WS_DATA_FEATURE` | ❓ Is port configurable? |
| `ESP180` | FTP state (ON/OFF/CLOSE) | `FTP_FEATURE` | 🚫 Intentional decision |
| `ESP181` | FTP ports | `FTP_FEATURE` | 🚫 Intentional decision |
| `ESP191` | WebDAV port | `WEBDAV_FEATURE` | ❓ Is port configurable? |
| `ESP201` | Get/Set GPIO pin value | `DIRECT_PIN_FEATURE` | ❌ To implement |
| `ESP212` | Output to printer screen | `PRINTER_HAS_DISPLAY` | 🚫 N/A pendant / required for full port |
| `ESP215` | Touch calibration | `DISPLAY_DEVICE` + touch | ❓ Different approach in LVGL? |
| `ESP220` | Display pin definitions | none | ❌ To implement |
| `ESP620` | Notification via encoded URL | `NOTIFICATION_FEATURE` | ❓ Covered by ESP610? |
| `ESP715` | Format SD card | `SD_DEVICE` | ❌ To implement |
| `ESP930` | Serial bridge state (ON/OFF/CLOSE) | `ESP_SERIAL_BRIDGE_OUTPUT` | 🚫 Not targeted |
| `ESP931` | Serial bridge baudrate | `ESP_SERIAL_BRIDGE_OUTPUT` | 🚫 Not targeted |
| `ESP999` | Quiet boot (strapping pin) | ESP32-S2/S3/C3 | ❓ Relevant for S3/C3 builds |

### 3.2 Present in IDF, absent from Arduino (new commands)

| IDF command | Likely description |
|---|---|
| `ESP132` | IDF-specific setting |
| `ESP133` | IDF-specific setting |
| `ESP134` | IDF-specific setting |
| `ESP135` | IDF-specific setting |
| `ESP216` | IDF-specific network service |
| `ESP270` | CNC/pendant specific |
| `ESP280` | CNC/pendant specific |
| `ESP281` | CNC/pendant specific |
| `ESP300` | Lua: execute script |
| `ESP301` | Lua: interpreter state |
| `ESP455` | UI/TFT specific |
| `ESP460` | UI/TFT specific |
| `ESP702` | Filesystem specific |

---

## 4. Work items by missing feature

Each section lists: CMake option, ESP commands, NVS settings, and integration points.

---

### 4.1 `DIRECT_PIN_FEATURE` — Direct GPIO control

**Use case:** direct read/write of a GPIO pin via command. Required for Lua macros and GPIO automation.

**To do:**
- [ ] CMake: add `DIRECT_PIN_FEATURE` option in `CMakeLists.txt` and `cmake/features.cmake`
- [ ] Command: implement `main/core/commands/esp201.cpp`
  - `[ESP201]` → GET: return state of all defined pins
  - `[ESP201] P=<pin> V=<0|1>` → SET: force pin value
  - `[ESP201] P=<pin> PULLUP=<0|1> MODE=<INPUT|OUTPUT|INPUT_PULLUP>` → pin configuration
- [ ] Safety: define allowed pin list in BSP (`board_config.cmake`) to avoid conflicts with LVGL/SPI/I2C
- [ ] Sanity check: exclude reserved pins (SD, TFT SPI, encoder, etc.)

---

### 4.2 `CAPTIVE_PORTAL_FEATURE` — Captive portal in AP mode

**Use case:** automatic redirect to WebUI when a device connects to the ESP3D-X access point.  
**Active only in WiFi AP mode** — must not start in STA mode or when WiFi is off.

**To do:**
- [ ] CMake: add `CAPTIVE_PORTAL_SERVICE` option (depends on `WIFI_SERVICE` + `WEB_SERVICES`; runtime guard: AP mode only)
  - Without `WEB_SERVICES` the DNS redirect reaches the AP IP but the HTTP connection is refused — the OS cannot detect the portal and the user gets an error
- [ ] Create `main/modules/captive_portal/esp3d_captive_portal.cpp/.h`
  - Minimal UDP DNS server on port 53: respond to all queries with the AP IP (A record, TTL 0)
  - Static 256 B buffer — no dynamic allocation
  - Dedicated FreeRTOS task (~2 KB stack)
- [ ] Start/stop tied strictly to AP mode events in `main/modules/wifi/esp3d_wifi_ap.cpp`:
  - `WIFI_EVENT_AP_START` → `esp3dCaptivePortal.start(ap_ip)`
  - `WIFI_EVENT_AP_STOP` → `esp3dCaptivePortal.stop()`
  - **Never start in STA mode**
- [ ] HTTP catch-all handler in `main/modules/http/`: return `302 → http://<AP_IP>/` for any unknown URI
- [ ] No dedicated ESP command — activated automatically when AP mode starts
- [ ] Sanity check: requires `WIFI_SERVICE=ON` + `WEB_SERVICES=ON` + WiFi configured in AP or STA+AP mode at runtime — must not compile if either `WIFI_SERVICE` or `WEB_SERVICES` is OFF; must not start outside AP mode; disable if `SOCKET_CLIENT_SERVICE=ON` (memory pressure, and `WEB_SERVICES` is already forbidden with it)
- [ ] Reference: `$IDF_PATH/examples/protocols/http_server/captive_portal/` as implementation base

---

### 4.3 File timestamps — `FILESYSTEM_TIMESTAMP_FEATURE` / `SD_TIMESTAMP_FEATURE`

**Use case:** timestamp files created/modified on flash and SD card using NTP time.

**To do:**
- [ ] CMake: add `FILESYSTEM_TIMESTAMP_FEATURE` and `SD_TIMESTAMP_FEATURE` (depend on `TIME_SERVICE`)
- [ ] Integration in `main/modules/filesystem/`: LittleFS timestamp callback or VFS hook
- [ ] Integration in `main/modules/filesystem/` SD: `ff_diskio_t` timestamp callback
- [ ] Implicit dependency: enable `TIMESTAMP_FEATURE` if either is ON (mirrors Arduino `sanity.h` logic)
- [ ] No dedicated ESP commands needed (transparent to the user)

---

### 4.4 Event hooks — `ESP_GOT_IP_HOOK` / `ESP_GOT_DATE_TIME_HOOK`

**Use case:** automatically execute a G-code or ESP command when the IP is obtained or NTP time is synchronized.

**To do:**
- [ ] NVS settings: add `ESP_GOT_IP_HOOK` and `ESP_GOT_DATE_TIME_HOOK` as configurable string settings in `esp3d_settings.h`
- [ ] IP hook: call the command dispatcher from `esp3d_wifi_sta.cpp` on `IP_EVENT_STA_GOT_IP`
- [ ] DateTime hook: call the dispatcher from `main/modules/time/` once NTP is synchronized
- [ ] Settings: add corresponding NVS IDs in `esp3d_settings.h`
- [ ] Configuration interface: settings screen or dedicated ESP commands

---

### 4.5 `PIN_RESET_FEATURE` — Settings reset via physical pin (recovery)

**Use case:** holding a pin LOW for more than 1 s at boot clears all NVS settings (factory reset).

**To do:**
- [ ] CMake: add `PIN_RESET_FEATURE` option in `CMakeLists.txt`
- [ ] BSP: add `ESP3D_RESET_PIN` in `board_config.cmake` (`-1` = disabled)
- [ ] Implement in `main/core/esp3d_x.cpp` or `main/main.cpp`: read pin at boot before NVS init
- [ ] Logic: if pin is LOW for > 1 s → erase NVS → reboot
- [ ] Optional: buzzer feedback + log output

---

### 4.6 `ESP150` — Boot delay + verbose boot

**Use case:** configurable startup delay (give the printer time to boot), verbose console mode.

**To do:**
- [ ] NVS setting: `BOOT_DELAY_MS` (0 = disabled)
- [ ] Command: implement `main/core/commands/esp150.cpp`
  - `[ESP150]` → GET: display current delay
  - `[ESP150] T=<ms>` → SET: configure delay
  - `[ESP150] V=<0|1>` → SET: enable/disable verbose boot
- [ ] Integration: add pause in `ESP3DX::begin()` if setting > 0

---

### 4.7 `ESP715` — Format SD card

**Use case:** format the SD card as FAT32 from an ESP command.

**To do:**
- [ ] Command: implement `main/core/commands/esp715.cpp`
  - `[ESP715]` → format SD partition as FAT32
  - Protection: SD must be mounted; require `FORMAT=YES` confirmation
- [ ] Integration with `SD_CARD_SERVICE`: unmount, format, remount
- [ ] Response: progress feedback / confirmation

---

### 4.8 `ESP220` — Display pin definitions

**Use case:** return the list of pins configured for the current board (debug, documentation).

**To do:**
- [ ] Command: implement `main/core/commands/esp220.cpp`
  - `[ESP220]` → list all pins defined in the active BSP
- [ ] Read `#define` values from `board_config.cmake` → generated in `esp3d_board_config.h`

---

### 4.9 `PRINTER_HAS_DISPLAY` + `ESP212` — Full Arduino port (non-pendant use case)

> This feature is **not applicable** for the PiBot pendant, but **required** if ESP3D-X IDF is meant to cover the classic Arduino use case (ESP3D as serial bridge for printers with their own display).

**To do (full Arduino port):**
- [ ] CMake: add `PRINTER_HAS_DISPLAY` option
- [ ] Command: implement `main/core/commands/esp212.cpp`
  - `[ESP212] <message>` → send message to the printer screen via UART
- [ ] Integration: dispatch to the active transport client (serial / BT / socket)
- [ ] Hook: `ESP_GOT_IP_HOOK` typically points to `[ESP212]IP:%ESP_IP%`

---

### 4.10 ESP32-S2 board support

**Use case:** native USB CDC on S2 without an external UART chip; boards: ESP32-S2-Saola, etc.

**To do:**
- [ ] Create `boards/esp32_s2_bare/` with `board_config.cmake` (USB D+/D- pins)
- [ ] Enable `USB_SERIAL_SERVICE` on S2 (already conditional in code)
- [ ] Verify S2 memory constraints (320 KB DRAM, no PSRAM on low-end boards)
- [ ] Build script `boards/esp32_s2_bare/build_scripts/variants.py`
- [ ] Sanity check: no Bluetooth on S2 (no BT controller)

---

### 4.11 `ESP999` — Quiet boot (strapping pin)

**Use case:** suppress bootloader log output when the strapping pin is HIGH at boot (S2/S3/C3).

**To do:**
- [ ] Command: implement `main/core/commands/esp999.cpp`
  - `[ESP999]` → GET: current quiet boot state
  - `[ESP999] V=<0|1>` → SET: enable/disable
- [ ] Conditional: `#if defined(CONFIG_IDF_TARGET_ESP32S3) || defined(CONFIG_IDF_TARGET_ESP32C3)`
- [ ] Mechanism: write via `esp_efuse_set_rom_log_scheme()` or equivalent

---

### 4.12 Items requiring verification (❓ commands)

These need a code check in IDF before deciding whether they are missing or already covered:

| Item | Question | Files to check |
|---|---|---|
| `ESP161` WS port | Is the `/wsdata` port configurable in IDF? | `esp3d_settings.h`, `esp161.cpp` absent → create? |
| `ESP191` WebDAV port | Is the WebDAV port hardcoded or in NVS? | `esp3d_settings.h`, WebDAV handler |
| `ESP620` notification URL | Does `ESP610` cover encoded-URL notification? | `esp610.cpp` vs Arduino `ESP620.cpp` |
| `ESP215` touch calib | Is LVGL touch calibration already in IDF? | `display/`, touch driver, settings |
| CORS HTTP | Is CORS handled in the HTTP handler? | `main/modules/http/` |

---

## 5. Priority summary

### High priority (missing functionality with significant impact)
1. ~~**`GCODE_HOST_FEATURE`**~~ — ✅ In progress
2. **`CAPTIVE_PORTAL_FEATURE`** — AP mode UX severely degraded without it
3. **`PIN_RESET_FEATURE`** (recovery) — field safety and maintenance
4. **`DIRECT_PIN_FEATURE`** / `ESP201` — required for Lua GPIO macros
5. **File timestamps** — expected by users migrating from Arduino

### Medium priority (improvement or comfort)
6. **Event hooks** (`ESP_GOT_IP_HOOK`, `ESP_GOT_DATE_TIME_HOOK`) — expected Arduino behavior
7. **`ESP150`** — boot delay, useful for compatibility with slow-starting printers
8. **`ESP715`** — SD format, common maintenance operation
9. **`ESP220`** — pin display, helps debugging
10. **Verify `ESP161`, `ESP191`, `ESP620`, `ESP215`** — resolve the ❓ items

### Low priority (not targeted or non-blocking)
11. **ESP32-S2 board** — only if an S2 board is targeted
12. **`PRINTER_HAS_DISPLAY` / `ESP212`** — only if a full Arduino port is planned
13. **`ESP999`** — quiet boot, comfort for S3/C3 builds
14. **CORS (`ESP_ACCESS_CONTROL_ALLOW_ORIGIN`)** — cross-origin camera use case

### Definitive decisions (do not implement)
- **FTP** → WebDAV + WebSocket data channel
- **MKS Serial** → not targeted for pendant
- **Serial bridge** → not targeted for pendant
- **Ethernet** → not targeted on V1 hardware (revisit if an Ethernet board is added)

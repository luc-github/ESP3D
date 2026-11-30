# Native USB CDC device client and log backend study

**Date:** 2026-10-29  
**Status:** Phases 1–4 and 6 coded (Phases 2+3 confirmed on hardware 2026-10-30, Phases 4 and 6 not yet), `[ESP935]` added 2026-10-30; Phases 5 and 7 open (see §11)  
**Software baseline:** ESP-IDF 5.4.3 and the current ESP3D clients  
**Canonical document:** this file supersedes the earlier French and English drafts

## 1. Executive decision

The recommended solution is a **native TinyUSB dual CDC-ACM device** with two equally important application features:

| USB interface | Purpose | Importance in the MVP |
|---|---|---|
| CDC #0 | ESP3D commands, G-code input, command responses and CNC monitoring | **Core feature** |
| CDC #1 | Application diagnostics through a new `esp3d_log` backend | **Core feature** |

The two streams must never be mixed. In particular, no debug line may be emitted on CDC #0, even when no command session is active.

For the MVP, CDC #0 is a **PC command and monitoring channel**, modeled on `socket_server`, not merely a debug accessory and not a new CNC output client. The existing CNC link remains Serial, UART extension, WiFi, BLE, USB host, or another already supported output.

The **CNC output-client role** (USB CDC selectable as the CNC link) was confirmed as equally important by the user on 2026-10-29. It is a **planned phase right after the MVP** (§6.5, Phase 6), built on the same driver and client, not an optional idea.

The first test board is the available **Waveshare ESP32-S3-Touch-LCD-1.47**, initially running headless. Small ESP32-S3 and ESP32-S2 boards without a USB-UART bridge remain important product targets after the software prototype.

**Recommendation: conditional go**, provided that the peer is a USB host, the board USB connector reaches the native USB controller, BOOT/RESET recovery works, and the dual CDC transport passes the command, logging, hot-plug and non-regression tests in this study.

## 2. Functional scope and USB roles

### 2.1 The peer must be a USB host

The ESP32 becomes a USB device. The peer can be a PC, Raspberry Pi, or a CNC controller with a real USB host port.

Two USB devices cannot communicate directly. If a FluidNC, grblHAL, or other controller exposes only a USB device interface, this new client is not the right link; the existing USB host path must be used or extended instead (§2.4).

### 2.2 Possible use cases

| Case | Purpose | Decision |
|---|---|---|
| A | USB CDC is the CNC output link to a USB host acting as the machine side (PC software acting as controller, grbl / grblHAL simulator, Raspberry Pi bridge) | **Planned phase after the MVP** (§6.5) |
| B | A PC sends ESP3D commands/G-code and receives responses/monitoring | **MVP, core feature** |
| C | Both A and B | Result of the output phase: command channel unchanged when USB is not the selected output |
| Debug | Application logs on a second USB CDC port | **MVP, core feature** |

Case B is not a reduced diagnostic mode. It must provide the same command-path care as the other ESP3D input clients: authentication, bounded queues, response routing, monitoring, and immediate handling of safety real-time commands.

### 2.3 Do not confuse the existing USB paths

| Path | ESP32 role | Current or proposed use |
|---|---|---|
| Existing `USB_SERIAL_SERVICE` | USB OTG host | Opens CH34x, CP210x, FTDI, PL2303, CH9102, STM32 VCP and similar devices |
| New `USB_CDC_DEVICE_SERVICE` | USB OTG device | Exposes command/monitoring and log ports to a USB host |
| USB Serial/JTAG | Fixed-function device | Console/JTAG on supported SoCs; optional separate backend, not the dual CDC MVP |

The existing host client uses `usb/cdc_acm_host.h`, `usb/vcp.hpp`, `VCP::open()`, `line_coding_set()` and `tx_blocking()`. Its driver selects `USB_OTG_MODE_HOST`. The new device client must therefore have an explicit name and must not reuse the `usb_serial` identity or its settings.

### 2.4 ESP32 pendant ↔ screenless controller (host path, separate work item)

A screenless CNC / 3D controller (FluidNC, grblHAL, Marlin — confirmed targets, user 2026-10-29) is always a USB **device**, through a bridge chip or its native USB. In that topology the pendant must be the **host**, i.e. the **existing** `usb_serial` client, not the new device client.

Gap found in the existing host client: it opens devices with `esp_usb::VCP::open()`, which only matches the registered drivers (`hardware/drivers_usb_otg/usb_serial/usb_serial.cpp`: FT23x, CP210x, CH34x, PL2303, CH9102, STM32 VCP). A controller exposing a **generic CDC-ACM** interface is very likely not opened today.

| Controller hardware | USB on the controller side | Host client today |
|---|---|---|
| ESP32 classic (FluidNC, grblHAL, Marlin e.g. MKS TinyBee) | CH340 / CP2102 bridge | supported |
| ESP32-S3 / S2 native USB (FluidNC 4.x on S3, grblHAL) | generic CDC-ACM, VID `303a` | gap |
| STM32 native USB (grblHAL, Marlin) | ST VCP `0483:xxxx` | supported if the PID is in `vcp_stm32.hpp` |
| RP2040, Teensy 4.x, LPC176x (grblHAL, Marlin SKR 1.x) | generic CDC-ACM, vendor VIDs | gap |

Exact VID/PIDs to confirm on real boards. Proposed fix (small, in the host client, independent of this study's MVP): fall back to a generic `cdc_acm_host_open()` (any VID/PID) when no VCP driver matches, to verify against the `usb_host_vcp` version in use. In host mode the pendant must also **supply 5 V on VBUS** to the controller's USB side (board-level check).

## 3. Supported chips and board policy

### 3.1 Chip support

| SoC | Native programmable USB OTG | TinyUSB CDC-ACM | Decision |
|---|---:|---:|---|
| ESP32-S3 | Yes, one controller | Yes | **Prototype and first product target** |
| ESP32-S2 | Yes, one controller | Yes | Second product target; single-core port required |
| ESP32-P4 | Yes, two controllers | Yes | Future extension with a real BSP |
| ESP32 classic | No | No | Excluded |
| ESP32-C3 | No | No for this client | Optional future USB Serial/JTAG design only |
| ESP32-C6 | No | No for this client | Optional future USB Serial/JTAG design only |
| ESP32-H2 | No | No for this client | Optional future USB Serial/JTAG design only |

ESP-IDF 5.4.3 documents TinyUSB CDC-ACM on S2, S3 and P4, and native USB on GPIO19/GPIO20 for S2/S3. [Espressif — ESP32-S3 USB Device Stack](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/api-reference/peripherals/usb_device.html "citation"), [Espressif — ESP32-S2 USB Device Stack](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s2/api-reference/peripherals/usb_device.html "citation"), [Espressif — ESP32-P4 USB Device Stack](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32p4/api-reference/peripherals/usb_device.html "citation")

USB Serial/JTAG on S3, C3, C6 and H2 does not replace the programmable OTG controller needed by this dual CDC design. A later single-port USJ command client would need a separate log-mixing policy and is outside this MVP. [Espressif — USB Serial/JTAG Controller](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/api-guides/usb-serial-jtag-console.html "citation")

### 3.2 Board opt-in is mandatory

SoC support is not sufficient. A board is eligible only when:

- its USB connector is wired to native USB GPIO19/GPIO20 on S2/S3;
- those pins are not used by the display, touch controller, or another peripheral;
- VBUS and self-powered behavior are understood;
- the BSP explicitly enables the service;
- enumeration and ROM recovery have been tested on that board.

| Board | Assessment | Planned use |
|---|---|---|
| Waveshare `ESP32-S3-Touch-LCD-1.47` | Available; native USB-C, BOOT/RESET, SD; headless BSP created (Phase 1) | **First headless prototype** |
| Mini ESP32-S3 without USB-UART bridge | Exact model still to identify | First small/headless product validation |
| Mini ESP32-S2 without USB-UART bridge | Exact model and memory still to identify | Second target, with single-core adaptations |
| `ESP32_S3_WROOM_CAM` | Existing USB host integration | Secondary development vehicle with host mode disabled |
| `esp32s3_8048_touch_lcd_7` | GPIO19/20 free in the current BSP | Candidate only after schematic and connector checks |
| `esp32s3_hmi43v3`, `esp32s3_zx3d50ce02s_usrc_4832`, `esp32s3_bzm_tft35_gt911` | GPIO19/20 free in current BSP data | Candidates only after schematic checks |
| `esp32s3_4827s043c`, `esp32s3_8048s043c`, `esp32s3_8048s050c`, `esp32s3_8048s070c` | Touch/I2C uses GPIO19/GPIO20 | Excluded without hardware changes |

## 4. First prototype: Waveshare ESP32-S3-Touch-LCD-1.47

### 4.1 Verified board data

- ESP32-S3R8 dual-core module, 16 MB flash and 8 MB octal PSRAM (GPIO35-37).
- USB-C for power, USB communication and firmware download, on native USB GPIO19 (`USB_N`) / GPIO20 (`USB_P`).
- JD9853 SPI LCD, 172 × 320: CLK GPIO38, DIN GPIO39, CS GPIO21, DC GPIO45, RST GPIO40 and backlight GPIO46.
- AXS5106L capacitive touch on I2C: SDA GPIO42, SCL GPIO41, RST GPIO47, INT GPIO48.
- TF card in four-bit SDMMC mode: CMD GPIO15, CLK GPIO16, D0 GPIO17, D1 GPIO18, D2 GPIO13 and D3 GPIO14.
- Header: TXD GPIO43 / RXD GPIO44 (UART0), GPIO1-11, GPIO41/42 (I2C), VBUS, VBAT, 3V3, GND.

Source: Waveshare product pin definition (`to_port/pinout.png`, `to_port/lcd-specs.png`) and the ESP3D 3.x PlatformIO environment `waveshare_s3_touch_lcd147`, already tested on hardware (it also uses `USB_CDC_CLIENT_FEATURE`). **Not** the `ESP32-S3-LCD-1.47B` (ST7789, no touch): its wiki and schematic describe a different pinout and must not be used for this board.

GPIO19/GPIO20 do not conflict with the LCD, touch or SD pins. The stock firmware enumeration should still be recorded before replacing it; any observed VID/PID is test evidence, not a value to copy into the new product descriptors.

### 4.2 Headless BSP decision

Create a provisional BSP named `ESP32_S3_TOUCH_LCD_1_47` with:

- `TFT_UI_SERVICE=OFF`;
- `TFT_TOUCH_SERVICE=OFF`;
- a suitable 16 MB partition table;
- SD support enabled only after its BSP integration is validated;
- WiFi/WebUI available for baseline and command-path tests;
- native USB device support opt-in.

The headless model can follow the existing `fysetc_wifi_pro` approach. The 172 × 320 UI port is a separate project and must not delay or obscure USB validation.

The SD card can provide a fallback diagnostic path after validation. Because this board can run from a battery, self-powered USB behavior and VBUS monitoring must be checked before battery-powered hot-plug tests.

## 5. TinyUSB dual CDC architecture

### 5.1 Naming and identity

Proposed identifiers:

- CMake option: `USB_CDC_DEVICE_SERVICE`, default `OFF`;
- compile macro: `ESP3D_USB_CDC_DEVICE_FEATURE`;
- low-level driver: `hardware/drivers_usb_device/usb_cdc_device/`;
- command client: `main/modules/usb_cdc_device/`;
- class: `ESP3DUsbCdcDeviceClient`;
- instance: `usbCdcDeviceClient`;
- client type: `ESP3DClientType::usb_cdc_device = 18`;
- log backend: `ESP3D_LOG_BACKEND_USB_CDC = 5`.

The value `18` is appended after `uart_ext = 16` and `lua_script = 17`. Existing client values must not change. Although this type identifies the command origin, it is **not** added to `esp3d_output_client` in the MVP.

### 5.2 TinyUSB dependency and dual descriptors

`dependencies.lock` currently selects ESP-IDF 5.4.3 and does not yet include `espressif/esp_tinyusb`. The new driver must declare a compatible dependency and freeze the resolved version. The official IDF 5.4.3 example uses `espressif/esp_tinyusb: "^1"` and `idf: "^5.0"`. [Espressif — CDC example manifest](https://raw.githubusercontent.com/espressif/esp-idf/v5.4.3/examples/peripherals/usb/device/tusb_serial_device/main/idf_component.yml "citation")

The dual CDC configuration must exist from the first USB skeleton, with `CONFIG_TINYUSB_CDC_COUNT=2`, rather than adding the second interface after the command protocol is complete. The official example supports more than one CDC interface. [Espressif — TinyUSB serial device example](https://raw.githubusercontent.com/espressif/esp-idf/v5.4.3/examples/peripherals/usb/device/tusb_serial_device/main/tusb_serial_device_main.c "citation")

Relevant APIs include:

- `tinyusb_driver_install()`;
- `tusb_cdc_acm_init()`;
- `tinyusb_cdcacm_read()`;
- `tinyusb_cdcacm_write_queue()`;
- `tinyusb_cdcacm_write_flush()`;
- RX, DTR/RTS and line-coding callbacks.

The BSP must provide explicit descriptor and device configuration: VID/PID policy, product strings, power mode, VBUS monitor where applicable, buffer sizes and task parameters. VID/PID values must not be copied arbitrarily from another product.

### 5.3 Three ownership layers

1. **USB device driver** — sole owner of TinyUSB, descriptors, VBUS configuration, CDC interfaces, callbacks and low-level RX/TX primitives.
2. **Command client** — owns CDC #0 message queues, command/G-code parsing, authentication context, response routing and monitoring backpressure.
3. **Log backend** — owns only the CDC #1 log buffer and writer; it does not install TinyUSB or manipulate callbacks directly.

TinyUSB has a **global service lifecycle**. It starts when the command client or USB log backend requires it and is not uninstalled when the active CNC output changes. A full driver stop requires coordinated shutdown of both users.

### 5.4 Host/device exclusion and target guards

On S2 and S3, the same OTG controller cannot run the existing host client and the new device client simultaneously. CMake must reject:

```text
USB_SERIAL_SERVICE=ON
USB_CDC_DEVICE_SERVICE=ON
```

The configuration must also:

- reject targets other than `esp32s2` and `esp32s3` (no P4 BSP exists; extend the guard only when one is added);
- retain a C++ guard based on `SOC_USB_OTG_SUPPORTED`;
- require an explicit board BSP;
- reject log backend 5 when `USB_CDC_DEVICE_SERVICE=OFF`.

## 6. CDC #0: command and monitoring client

### 6.1 MVP behavior

The command client follows the `socket_server` model:

- the PC can send ESP3D commands and G-code;
- incoming messages use `ESP3DClientType::usb_cdc_device` as their origin and target the normal command/G-code stream;
- direct command responses return to that origin;
- relevant `all_clients` broadcasts are copied to the USB client while its port is open;
- messages whose origin is the USB client are not echoed back to it by the broadcast path;
- the existing authentication and admission rules are reused;
- monitoring backpressure is bounded and must never block CNC processing.

The current `socket_server` broadcast branch in `esp3d_commands.cpp` provides the reference pattern, including its `isConnected()` guard and origin exclusion.

### 6.2 Deliberately excluded from the MVP

Because CDC #0 is not the CNC output client, the MVP does not add:

- an output-selector entry;
- an `esp3d_output_client` setting or `[ESP950]` token;
- CNC `sendInitCommand()` or welcome sequencing;
- CNC ping/inactivity handling;
- CNC connection-status characters;
- a physical baudrate setting or `[ESP902]` behavior.

DTR indicates a USB terminal session, not a CNC connection. The case A/C implementation (§6.5) must design the output-client behavior separately rather than accidentally inheriting it from the command channel.

### 6.3 RX path

The TinyUSB callback must only:

1. read a bounded number of bytes with `tinyusb_cdcacm_read()`;
2. copy them into a static bounded ring buffer or queue;
3. notify the owning task;
4. count overruns without allocation or heavy logging.

Parsing and message allocation happen in application context. The client must reuse `ESP3DClient::rxAdmit()`, `esp3d_rx_line_lost()` and the existing authentication/session model.

The parser must handle fragmented lines, multiple lines per USB packet, incomplete-line flush and overlong lines. Safety real-time bytes such as `?`, `!`, `~`, Ctrl-X and jog cancel must be extracted immediately and must not wait for a newline.

### 6.4 TX path and connection state

The TX path must:

- split data into bounded chunks;
- use `tinyusb_cdcacm_write_queue()` and bounded `tinyusb_cdcacm_write_flush()` calls;
- serialize producers where necessary;
- stop or drop according to a documented policy when DTR is inactive or the host stops reading;
- invalidate the session on close, detach, suspend, or error;
- never allow monitoring traffic to grow memory without limit or stall CNC work.

The initial policy is to accept command traffic only when CDC #0 is configured and DTR is active. This must be tested with every supported terminal because host terminal behavior varies.

Driver installation, VBUS presence, enumeration, DTR and an active application protocol are separate states and must not be conflated.

### 6.4.1 `[ESP935]` client control (ported from ESP3D 3.x, 2026-10-30)

`[ESP935]<ENABLE/DISABLE/CLOSE> json=<no> pwd=<admin password>`, same syntax and answers as ESP3D 3.x `[ESP935]`:

| Parameter | Effect |
|---|---|
| none | `ENABLED` / `DISABLED` (setting) + ` - Connected` / ` - Not connected` (terminal session, §6.4); guest rejected, user and admin can read |
| `ENABLE` | Writes `esp3d_usb_cdc_on = 1` and starts the client if it is stopped (admin) |
| `DISABLE` | Writes `esp3d_usb_cdc_on = 0`; applied at next boot, or use `CLOSE` (admin) |
| `CLOSE` | Stops the client until next boot or `ENABLE` (admin); the answer is sent first, so a terminal on CDC #0 itself gets it (`end()` supports the call from its own task) |

Setting `esp3d_usb_cdc_on` (NVS `usb_cdc_on`, INI `services/USB_CDC_active`, default ON; `[ESP400]` `service/usb_cdc` "enable"). At boot (`esp3d_x.cpp`) the client starts only when it is ON; when it is OFF the TinyUSB driver is still installed (`usb_cdc_device_init()`), because the CDC #1 log backend never installs it (§7) and the board would not enumerate otherwise.

`[ESP420]` reports `usb_cdc`: `ON (connected)`, `ON (not connected)` or `OFF`. mDNS `_device-info._tcp` carries `usb-cdc=enabled` (`docs/features/mdns.md`).

### 6.5 CNC output-client role (planned phase after the MVP)

When the user selects USB CDC as the CNC output, CDC #0 becomes the CNC link with the same contract as `serial` / `uart_ext` / `usb_serial`: output-selector entry, `esp3d_output_client` value, `[ESP950]USB-CDC` token (the USB host client is `USB-OTG` since 2026-10-30), init / welcome / startup commands, 10 s ping and 30 s inactivity timeout, connection-status characters, stream `begin/handle/end`, `ok`-paced streaming. When USB is not the selected output, the §6.1 command-channel behavior is unchanged.

Only useful when the machine side is a **USB host** (§2.2 case A); for a pendant facing a screenless controller, see §2.4.

Files concerned by this phase: `main/modules/gcode_host/esp3d_x_stream.cpp`, the three `main/target/cnc/*/esp3d_gcode_handler_service.cpp` (and the 3D-printer targets if needed), `esp400.cpp` (output list built from the compiled services, NVS values kept), `esp950.cpp`, `esp3d_settings_defs.inc` (allowed output values), output-selector, connection-status, information and settings screens, `esp3d_update_service.cpp`. `[ESP902]` / baud settings stay host-client only (§8.3).

## 7. CDC #1: application log backend

### 7.1 Backend selection

Add `ESP3D_LOG_BACKEND_USB_CDC = 5` without changing existing backend values 0–4. It is selected with `ESP3D_LOG_BACKEND_DEV 5` or `-DESP3D_LOG_BACKEND=5` and depends on `USB_CDC_DEVICE_SERVICE=ON`.

Proposed implementation file:

```text
main/modules/log/usb_cdc/esp3d_log_usb_cdc_backend.cpp
```

### 7.2 Non-blocking contract

The backend is an observer and must never stall CNC work:

- `init()` creates a bounded static ring buffer immediately, before TinyUSB installation;
- `write()` copies a line and returns without waiting for VBUS, enumeration, DTR, or flush;
- an independent writer drains CDC #1 in small bounded chunks;
- CDC #0 and CDC #1 maintain independent DTR/session states;
- a reentrancy guard prevents USB writer errors from recursively logging into the same backend;
- a full buffer, closed port, or stopped reader causes the backend to drop its own lines and count the losses;
- after saturation, a bounded message reports dropped lines without recursively calling `esp3d_log`;
- pre-open boot logs survive only within the buffer limit, with an explicit overwrite/drop policy;
- closing the log port or changing the CNC output does not uninstall TinyUSB or reboot the device.

The log backend must work while Serial, WiFi, BLE, or another client provides the CNC link.

### 7.3 Boot, ROM and panic limits

This backend covers application logs emitted after `esp3d_log` initialization. It does **not** guarantee ROM/bootloader output or the final messages from a panic/reset.

ROM and early USB behavior must be checked on the generated configuration and real board. No irreversible eFuse change is proposed. Core dump, validated SD logging, or an optional external UART adapter remains necessary for those diagnostics.

## 8. Console, flashing and line coding

### 8.1 Console configuration

The USB device build must explicitly choose its console configuration rather than relying on short board defaults:

- set `CONFIG_ESP_CONSOLE_SECONDARY_NONE=y` after verifying the generated `sdkconfig`;
- keep the primary console on UART or none, according to the BSP;
- disable incompatible `CONFIG_ESP_CONSOLE_USB_CDC` use;
- do not call `esp_tusb_init_console()`;
- never redirect `stdout`/`stderr` into CDC #0.

The generated `sdkconfig` is authoritative. Why the secondary-console setting matters: all board sdkconfig files are short defaults files, so on S3 the IDF default `CONFIG_ESP_CONSOLE_SECONDARY_USB_SERIAL_JTAG=y` applies. This **cannot** inject log text into CDC #0: before TinyUSB starts, USJ output goes to a **different** USB function (the "USB JTAG/serial debug unit" COM port, which disappears at re-enumeration); after TinyUSB switches the PHY to OTG, USJ output no longer reaches the cable. The setting is still required to avoid a useless console path, possible write timeouts on a disconnected USJ, and confusion about where early logs go. `boards/ESP32_S3_WROOM_CAM/save/sdkconfig` shows the secondary console enabled. [Espressif — USB OTG Console](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/api-guides/usb-otg-console.html "citation")

### 8.2 Flashing and recovery

Do not assume that esptool auto-reset still works after TinyUSB replaces the stock USB function. Mandatory recovery for the prototype is native USB ROM download using BOOT/RESET.

A later ESP command or documented reset-to-download mechanism may restore flashing convenience, but it is not an MVP dependency. The exact recovery procedure must be tested before and after TinyUSB integration.

### 8.3 No physical baudrate

The host-provided CDC line coding is session information; it does not configure a physical UART between the ESP32 and PC. It may be recorded for diagnostics, but the command client exposes no baudrate selector and does not reuse the USB host client's `[ESP902]` setting.

## 9. Power and hot-plug behavior

A battery-powered pendant is a self-powered USB device. It must monitor VBUS and configure `self_powered` / `vbus_monitor_io` correctly. VBUS must not be applied directly to a GPIO without suitable hardware. [Espressif — USB Device Stack, Self-Powered Device](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/api-reference/peripherals/usb_device.html "citation")

For the Waveshare prototype:

1. begin with USB-powered tests;
2. review the schematic for usable VBUS detection;
3. validate detach/suspend behavior on USB power;
4. test battery-powered hot-plug only after the self-powered configuration is understood.

If the hardware cannot provide suitable detection, the limitation must be documented rather than claiming USB compliance by default.

## 10. Implementation map

### 10.1 New files

| File | Responsibility |
|---|---|
| `hardware/drivers_usb_device/usb_cdc_device/idf_component.yml` | TinyUSB dependency |
| `hardware/drivers_usb_device/usb_cdc_device/usb_cdc_device.h` | Low-level device API |
| `hardware/drivers_usb_device/usb_cdc_device/usb_cdc_device.cpp` | Descriptors, callbacks, dual CDC RX/TX and state |
| `main/modules/usb_cdc_device/esp3d_usb_cdc_device_client.h` | Command client declaration |
| `main/modules/usb_cdc_device/esp3d_usb_cdc_device_client.cpp` | Parsing, authentication, queues, response routing and monitoring |
| `main/modules/log/usb_cdc/esp3d_log_usb_cdc_backend.cpp` | Backend 5, bounded buffer and CDC #1 writer |
| `boards/ESP32_S3_TOUCH_LCD_1_47/` | Headless Waveshare BSP, partitions and USB configuration |

### 10.2 Build, core and routing changes

- `CMakeLists.txt`: add `USB_CDC_DEVICE_SERVICE`;
- `main/CMakeLists.txt`: conditionally add the command client and USB log backend;
- `cmake/features.cmake`: feature macro and configuration summary;
- `cmake/dev_tools.cmake`: backend 5 and the 0–5 documentation range;
- `cmake/sanity_check.cmake`: target, BSP, host/device and log dependency checks;
- `components/esp3d_log/esp3d_log.h`: backend constant 5;
- `components/esp3d_log/CMakeLists.txt`: accept backend 5 while retaining `-u esp3d_log_get_backend`;
- `main/core/includes/esp3d_client_types.h`: append type 18;
- `main/core/esp3d_client.cpp`: client name and related dispatch support;
- `main/core/esp3d_commands.cpp/.h`: direct dispatch and `all_clients` monitoring branch with connection and origin guards;
- `main/core/esp3d_x.cpp`: initialize log buffering, global USB service and command client in a coordinated order;
- board `board_config.cmake`, BSP headers and `sdkconfig` defaults;
- `dependencies.lock`: generated by the dependency tool, never hand-edited;
- `docs/guides/esp3d_log_guide.md`, `connection_management.md`, `features.md` and `feature_resource_matrix.md`: document the new command and log paths.

Output-selector, CNC ping/init, `[ESP950]` and CNC connection-status files are not part of the MVP implementation map; they belong to the output-client phase (§6.5). `[ESP902]` is never touched.

## 11. Delivery phases

### Phase 0 — lock the use case and hardware baseline

- Confirm a PC/USB host as the peer and command/monitoring as a core requirement.
- Record stock Waveshare USB enumeration.
- Validate BOOT/RESET ROM recovery before replacing the firmware.
- Review VBUS and battery behavior.
- Define supported-terminal DTR expectations.

### Phase 1 — headless Waveshare BSP

- Create `ESP32_S3_TOUCH_LCD_1_47`, 16 MB partitions and headless feature settings.
- Validate feature-OFF build, WiFi/WebUI and SD independently.
- Inspect the generated console configuration.
- Repeat native USB flashing and ROM recovery.

Status (2026-10-30): BSP created in `boards/ESP32_S3_TOUCH_LCD_1_47/` (root option `ESP32_S3_TOUCH_LCD_1_47`, variant `16mb_wifi_fluidnc`: UART0 CNC + WiFi/WebUI + SD 4-bit SDMMC, no USB host, no HTTPS). Build OK, not yet tested on hardware. Generated console: primary UART0, secondary USB-Serial-JTAG (kept on purpose until Phase 2, see the board sdkconfig comment).

### Phase 2 — global TinyUSB dual CDC skeleton

- Install the global driver with two CDC interfaces from the start.
- Implement descriptors, bounded RX/TX primitives, DTR, detach and re-enumeration.
- Verify two stable ports on Windows and Linux before adding application protocols.

### Phase 3 — full CDC #0 command and monitoring client

- Add type 18, parsing, authentication and normal command dispatch.
- Validate ESP3D commands, G-code, direct responses and `all_clients` monitoring.
- Validate real-time bytes, backpressure and operation with Serial and WiFi CNC links.
- Add no CNC output-selector behavior.

Status Phases 2+3 (2026-10-30, done together on user request): coded and built (`16mb_wifi_fluidnc` now has `USB_CDC_DEVICE_SERVICE=ON`), **not yet tested on hardware**. As built:

- Driver `hardware/drivers_usb_device/usb_cdc_device/` (`espressif/esp_tinyusb` ^1, resolved 1.7.6): Kconfig default descriptors (Espressif VID, TinyUSB PID scheme, strings "ESP3D" / "ESP3D-X"), bus powered (no VBUS monitoring), TinyUSB task on core 0. RX: callback copies CDC #0 bytes into a static 1 KB stream buffer (overruns counted), CDC #1 input drained and dropped. TX: `write_queue` + non-blocking flush, bounded by a caller timeout. Connected = `tud_ready() && tud_cdc_n_connected()` (enumerated, not suspended, DTR).
- Board opt-in: `BOARD_USB_CDC_DEVICE_SUPPORTED` in `board_config.cmake`, which also adds the driver directory and appends `sdkconfig.usb_cdc_device` (console secondary NONE, `CONFIG_TINYUSB_CDC_COUNT=2`). `sanity_check.cmake` enforces S2/S3 target, board opt-in and host/device exclusion.
- Client `main/modules/usb_cdc_device/` (type 18, name "USB CDC"): socket_server model — own task (`ESP3D_USB_CDC_DEVICE_TASK_*` in the board `tasks_def.h`), line assembly in a static buffer, 1.5 s partial-line flush, safety realtime byte (`esp3d_rx_is_safety_realtime()`) sent at once **only at the start of a line** (inside a line it stays data: passwords / ESP commands may contain `!` or `?`), welcome message on DTR up, session reset (half line, TX queue, authentication) on DTR down / unplug / suspend. Authentication: same rule as Serial (`DISABLE_SERIAL_AUTHENTICATION` → admin), otherwise the first line of each session must carry `pwd=`. Monitoring copy of `all_clients` messages with origin exclusion (`esp3d_commands.cpp`); TX drop on overflow with a rate-limited warning (observer policy).
- Started in `ESP3DX::begin()` after the G-code stream; a failure does not fail the boot.

### Phase 4 — full CDC #1 log backend

- Add backend 5, boot buffer, independent writer, loss counters and reentrancy guard.
- Verify that no log reaches CDC #0.
- Validate closed-port, stopped-reader, saturation and hot-plug behavior.

Status Phase 4 (2026-10-30): coded and built with `-DESP3D_LOG_BACKEND=5` (dev), backend symbols verified in the ELF, **not yet tested on hardware**. As built (`main/modules/log/usb_cdc/`, documented in `docs/guides/esp3d_log_guide.md` §4): SD-backend design — static 4 KB stream buffer (whole line or dropped + counted), static writer task (core 0, idle+1) draining to CDC #1 only while DTR is set, session marker on each open, drop count written directly. Boot lines kept up to the buffer size. No reentrancy guard needed: neither `write()` nor the USB write path logs. Never installs TinyUSB (`sanity_check.cmake` requires `USB_CDC_DEVICE_SERVICE`). CDC #0 never receives logs (separate port, the command client does not mirror `esp3d_log`).

### Phase 5 — hardening

- Measure memory, stacks and real-time latency under command, monitoring and log load.

### Phase 6 — CNC output-client role (§6.5)

- Add the output selection, init / ping / status cycle and stream integration.
- Validate with a grbl / grblHAL simulator on the PC acting as the machine; check that the command channel is unchanged when USB is not the selected output.

Status Phase 6 (2026-10-31): coded and built, **not yet tested on hardware**; user documentation deferred (a15). As built: `[ESP950]USB-CDC` and INI `system/output = USB-CDC` select `usb_cdc_device` as the output client; the stream starts the client whatever `[ESP935]` says. In that role the CDC #0 client (`esp3d_usb_cdc_device_client.cpp`) follows the usb_serial contract: DTR up = transport `"C"` + init command, DTR down = `"?"`, data re-arms the init, 10 s ping / 30 s inactivity (display builds only, as serial / usb_serial), no authentication, no realtime extraction, no welcome, RX target `all_clients`, TX never dropped by the observer policy, partial write or full TX queue = lines to CNC not sent (S21, post-mortem §14); no monitoring copy to it (`esp3d_commands.cpp`). grblHAL treats it like serial (no welcome on port open). The machine-side host must assert DTR. Not done: TFT output selector entry (no display board with USB CDC yet), `[ESP400]` output list (USB-OTG builds only).

### Phase 7 — extension

- Validate the mini S3 product board.
- Port to the mini S2: single core (`SOC_CPU_CORES_NUM = 1`), so every task pinned to core 1 (`LVGL_TASK_CORE`, `ESP3D_*_TASK_CORE`, `TASKCORE` in the `esp3d_task_create_pinned()` callers, defined in each BSP `tasks_def.h`) must map to core 0 or be unpinned; no Bluetooth; no `board_config.cmake` selects `esp32s2` today, so this is a board port, not just enabling the client.
- Consider the 172 × 320 UI or a separate USJ design only after the dual CDC MVP is stable.

### Separate item — generic CDC-ACM in the USB host client (§2.4)

Independent of these phases; prioritized separately.

## 12. Validation plan

### 12.1 Build and non-regression matrix

| Variant | Expected result |
|---|---|
| Waveshare headless, USB service OFF | 16 MB baseline build; SD and WebUI work; no LCD initialization |
| S3, device ON + host OFF | TinyUSB dual CDC build and link succeed |
| S3, host ON + device OFF | Existing host behavior remains unchanged |
| S3, host ON + device ON | Explicit CMake failure |
| S3, log backend 5 + USB service OFF | Explicit dependency failure |
| S3, log backends 0, 1, 2, 3 and 4 | Existing builds and behavior remain unchanged |
| ESP32/C3/C6/H2, TinyUSB device ON | Explicit CMake failure |
| S3, Serial/WiFi CNC + USB command client | CNC output remains independent; USB commands and monitoring work |
| S2, device ON + backend 5 | No incompatible pin or core-1 assignment |

Use a fresh configuration/build after changing the client enum or log backend to detect stale objects and cached configuration.

### 12.2 USB system tests

- Record the stock Waveshare enumeration, then demonstrate two BOOT/RESET recovery cycles before TinyUSB integration.
- Windows: two identifiable COM ports, open/close/reopen and re-enumeration.
- Linux: two identifiable `/dev/ttyACM*` ports, permissions, open/close and unplug.
- Independent DTR behavior: opening CDC #1 does not activate CDC #0; closing CDC #0 does not stop logs.
- Hot-plug during idle, RX, TX, command bursts, monitoring and log bursts without crashes or stale callbacks.
- USB-powered tests first; battery tests only after VBUS validation.

### 12.3 Command-path tests

- ESP3D command request/response returns to the USB origin and is not duplicated back by `all_clients`.
- G-code input follows the normal command stream with authentication preserved.
- Monitoring is received while the CNC uses Serial, then WiFi; closing the USB port never changes the CNC output.
- Fragmented input one byte at a time and multiple lines in one packet.
- Exact buffer-length and overlong lines.
- `?`, hold/resume, Ctrl-X and jog cancel interleaved with traffic without waiting for `\n`.
- Direct responses, broadcasts and high-frequency monitoring do not create unbounded queues or block CNC processing.
- No init, ping, output-selector or baudrate behavior appears in the MVP.

### 12.4 Log-path tests

- No application log, boot message handled by the backend, or USB error message appears on CDC #0.
- Opening CDC #1 after boot returns only lines retained by the bounded buffer, then live logs.
- Closing the log port, stopping reads and saturating the buffer never block the CNC.
- Dropped lines are counted and reported without recursion.
- Logs continue while another client provides the CNC link and while that output changes.
- ROM/bootloader/panic limitations are confirmed and the SD/core-dump fallback is tested where available.

### 12.5 Resource and exit criteria

Measure internal heap, largest free block, PSRAM and stack high-water marks before/after repeated hot-plug and load tests. Measure real-time command latency during UI/WebUI/WiFi activity plus monitoring and log saturation.

The MVP exits prototype status only when:

1. the USB host role and board wiring are confirmed;
2. both CDC ports enumerate and reopen reliably on Windows and Linux;
3. command, response, monitoring and real-time tests pass;
4. log saturation and hot-plug never block the CNC or mix streams;
5. ROM recovery is documented and repeatedly successful;
6. memory/stack measurements show no leak or unbounded blocking;
7. host, Serial/WiFi CNC, log backends 0–4 and feature-OFF builds remain functional.

## 13. Main risks and mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Two USB devices connected face to face | Blocking | Confirm a real USB host before product use |
| Connector not wired to native USB or GPIO19/20 conflict | Blocking per board | BSP opt-in, schematic review and enumeration test |
| Command channel accidentally implemented as CNC output | High functional | Follow `socket_server`; exclude output-selector and CNC ping/init from MVP |
| Logs mixed into CDC #0 | Blocking functional | Two interfaces, backend restricted to CDC #1 and explicit stream-separation tests |
| Monitoring or log backpressure stalls CNC | High | Bounded queues, DTR/session checks, drop policies and latency tests |
| Secondary console injects USJ output into commands | High | Explicit `CONFIG_ESP_CONSOLE_SECONDARY_NONE=y` and generated-`sdkconfig` inspection |
| ROM/bootloader/panic messages unavailable on CDC #1 | High for diagnostics | Document limits; retain core dump, SD or optional external UART |
| Flashing convenience lost after TinyUSB starts | High for development | Mandatory BOOT/RESET recovery tests; optional reset-to-download later |
| Battery-powered hot-plug without validated VBUS detection | High | USB-powered prototype first, then self-powered review and tests |
| Reentrant USB log failures | High | Reentrancy guard and counter-based reporting |
| Heavy work in USB callbacks | High | Static rings and application-context parsing |
| Extra TinyUSB RAM/flash cost | Medium/high | Measure under WiFi/WebUI and command/log load |
| S2 single-core regressions | Medium | S2-specific task mapping and latency tests |
| Confusion with existing USB host settings | Medium | Explicit `USB_CDC_DEVICE` naming and no physical baudrate setting |

## 14. Final recommendation

Proceed with the Waveshare headless prototype using **one global TinyUSB driver and two CDC interfaces from the first implementation step**.

CDC #0 must be implemented as a complete, authenticated **PC command and monitoring client**, modeled on `socket_server`. CDC #1 must be implemented as a complete non-blocking **application log backend**. Neither feature is an afterthought, and neither may compromise CNC real-time behavior.

The MVP does not make USB the CNC output; that role is the planned phase right after it (§6.5, Phase 6). The next hardware milestones are a precisely identified mini S3 product board and then a mini S2 with its single-core port. Generic CDC-ACM support in the existing USB host client (§2.4) is a separate item for pendants facing screenless controllers.

**Study limits:** no firmware code has been changed, no build has been run and no hardware test has yet been performed. VBUS behavior, terminal DTR behavior, ROM recovery and actual resource costs remain to be validated on the prototype.

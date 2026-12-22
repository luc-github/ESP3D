# MKS serial protocol — audit results and roadmap

Status: draft (2026-12-22). Source of the audit: `docs/Transfer protocal  between ESP and MCU.pdf` (V1.0)
and the Marlin MCU side (`Marlin/src/lcd/extui/mks_ui/wifi_module.cpp`, `draw_set.cpp`, 2.1.x).
Phases 1-4 are done (state in each phase); each step below is a separate change, built with
`python tools/build_variants/build_variants.py --docker esp8266-mks esp32-mks`.

PlatformIO envs `esp8266-mks` and `esp32-mks` (2026-12-22): options in
`platformIO/configurations/<env>.h` (only the differences from `configuration.h`), applied by
`platformIO/extra_script.py`; both build (native). Kept for MKS only: the other board envs keep
their `-D` flags (variants and `--coverage` read them).

Left: hardware tests (`fw_simulator.py marlin --mks` on ESP8266 and ESP32, then a real MKS board;
1958400 baud on S2/S3/C3/C6), then the ESP3D-Configurator note (flag pins, ESP32 support) and the
3.2 release notes entry.

## Reference: where the PDF is wrong (Marlin is the reference)

| Item | PDF V1.0 | Marlin / ESP3D |
|---|---|---|
| Scan request MCU → ESP | type 0x06 | **0x07** (`draw_set.cpp`: `{0xA5, 0x07, 0x00, 0x00, 0xFC}`) |
| Last fragment flag | "15th bit" | **bit 31** (`FRAG_MASK ~_BV32(31)`) |
| Exception frame 0x03 | sent by MCU | defined in Marlin, **never sent** |
| `fileLen` of first fragment | — | read by Marlin, **not used** |
| Handshake | wait IO4 low | Marlin drives `WIFI_IO1` low when ready (= ESP IO4); ESP IO0 not used by Marlin |
| Upload frames | 1024 bytes padded | required: Marlin receives by DMA in fixed 1024-byte blocks at `WIFI_UPLOAD_BAUDRATE` |

Cloud (types 0x04, 0x05, cloud fields of frame 0x00) is MKS-only and is deliberately not supported
(never tested). It stays out of scope.

Corrected and annotated protocol: `docs/mks_protocol.md`. Marlin limits found while writing it:
- first fragment: Marlin copies the name into a 30-byte buffer without bound, so path + name must
  be <= 29 bytes (applied: `MKS_FILENAME_MAX_SIZE` 29);
- G-code: Marlin drops lines >= 99 bytes without reply and a 98-byte line is left unterminated in
  its buffer, so a command line must be <= 97 bytes (applied: `MKS_GCODE_LINE_MAX_SIZE` 97). A
  frame could hold several lines, but Marlin queues them in a 288-byte FIFO and drops a line that
  does not fit without "ok": ESP3D keeps one line per frame;
- network frame: Id_string is read only if its length is 20, Ver_string only if < 20, SSID only
  if < 32, password only if < 64;
- Marlin resets the ESP (reset pin) after 120 s without any byte from it, so the network frame is
  also the link keep-alive (see phase 3 item 2).

## Phase 1 — ESP32 support (missing since the 3.0 code base)

**State (2026-12-22): code done, builds OK (`esp8266-mks`, `esp32-mks`, native build: Docker was
not running), not tested on hardware.**
- Items 1-5 done: `MKSService::decodeByte()` / `resetDecoder()` / `queueFrame()` /
  `handlePendingFrames()`; `ESP3DSerialService::pushMKSByte()` (both arches); pending frames
  drained from `esp3d_serial_service.handle()`; mutex + decoder reset in `updateBaudRate()`;
  `ESP3D_MKS_ESP_FLAG_PIN` / `ESP3D_MKS_BOARD_FLAG_PIN` (`configuration.h`, `esp3d_pins.h`,
  `esp3d_sanity.h`, coverage option "MKS flag pins", `esp32-mks` uses 32/33).
- Item 6: `tools/fw_simulator/mks.py` + `fw_simulator.py marlin --mks` (`--mks-scan`); tie the
  board flag pin to GND. Left: run it on ESP8266 and ESP32, then a real MKS board test;
  1958400 baud on S2/S3/C3/C6 still unchecked (no hardware).
- Pending-frame queue: 2 slots × 128 bytes; larger non-text frames (cloud) are dropped.

Today `esp32-mks` builds, but `serial_service_esp32.cpp` reads the controller as plain text:
MCU frames are never decoded (replies reach clients with `A5 02 LL LL … FC` around them; network
config 0x00, scan 0x07, Wi-Fi control 0x09 and exceptions are never handled), and the realtime
command split is applied to controller data because `_origin` (`serial`) differs from the output
client (`mks_serial`).

1. **One shared frame decoder in `MKSService`**, used by both architectures (remove the copy in
   `serial_service_esp8266.cpp` `push2buffer()`):
   - byte state machine: `WAIT_HEAD → TYPE → LEN_L → LEN_H → DATA (exactly DataLen bytes) → TAIL`;
   - the tail is checked at `4 + DataLen` (as Marlin does), not found by value, so a `0xFC` in the
     data no longer cuts the frame;
   - reject `DataLen > MKS_FRAME_SIZE - 5` (1019); a bad tail or type resets to `WAIT_HEAD` and
     re-checks the current byte as a possible head (a broken frame no longer eats the next one);
   - frame timeout (e.g. 500 ms between bytes) resets the decoder; never flush a partial frame as
     text (today ESP8266 `handle()` does after `TIMEOUT_SERIAL_FLUSH`, and leaves
     `isFrameStarted` true).
   - result: type 0x02 → text message to clients (same as now); other types → `handleFrame()`.
2. **ESP32 threading**: `receiveCb()` runs in the UART event task. Type 0x02 data can go to the
   existing `_messagesInFIFO`. Other frames (Wi-Fi config, scan, `NetConfig::begin/end`, settings
   writes) must not run there: copy them into a small pending-frame queue in `MKSService` and
   process it from the main loop. Drain it from `esp3d_serial_service.handle()`, not from
   `MKSService::handle()`, because that one only runs while network services are started and
   0x09 "connect" must work when the network is stopped (ESP8266 behaves this way today).
3. **Serial service in MKS mode**: no realtime command split on the controller link
   (`isTextClient` must be false when the output client is `mks_serial`; same fix for ESP8266
   path consistency).
4. **Flag pins**: `ESP_FLAG_PIN 0` / `BOARD_FLAG_PIN 4` are hard-coded in `mks_service.cpp`.
   Move them to `configuration.h` (e.g. `ESP3D_MKS_ESP_FLAG_PIN`, `ESP3D_MKS_BOARD_FLAG_PIN`,
   defaults 0 and 4), check them in `esp3d_sanity.h` (pins that exist on the target, not used by
   the serial RX/TX pins), add them to `variant_coverage.py` and document them.
5. **Baud switch on ESP32**: `uploadMode()` / `commandMode()` call `updateBaudRate()` from the
   HTTP handler while `receiveCb()` may run: take the serial mutex around the change, and drop
   any partial frame on each switch. Check that 1958400 baud is accepted on S2/S3/C3/C6 UARTs.
6. Test with `tools/fw_simulator/`: add an MKS mode (frame encoder/decoder, IO4 handshake can be
   ignored or simulated) so both arches can be checked without an MKS board; then a real
   MKS Robin / TFT test on ESP8266 and on one ESP32 board.

## Phase 2 — safety fixes (both arches)

**State (2026-12-22): code done, builds OK (`esp8266-mks`, `esp32-mks`, native build), not tested
on hardware.**
- Item 1: `sendGcodeFrame(cmd, len)` (dispatch passes the message size); lines split on `\r` / `\n`,
  empty lines skipped, one frame per line (`sendCommandLine()`); a line over
  `MKS_GCODE_LINE_MAX_SIZE` (97, Marlin limit) rejects the whole message before anything is sent.
- Item 2: name length 1..`MKS_FILENAME_MAX_SIZE` (29, Marlin buffer), `memcpy` into `_frame`.
- Item 3: `MKSFileupload()` marks the upload failed (HTTP 500) when the first fragment fails.
- Item 4: lengths checked against `dataSize` (`3 + ssid_len + key_len`); values checked with
  `isValidStringSetting()` (so passwords are empty or >= 8 characters, AP and STA) and must not
  hold a 0x00 byte; nothing is written if a check fails.
- Item 5: "forget" clears `ESP_STA_SSID` / `ESP_STA_PASSWORD` only (network still stopped).

1. `sendGcodeFrame()`: bound the command length (`MKS_FRAME_SIZE - 7`), reject or split longer
   messages; split multi-line messages into one frame per line; strip `\r\n` as well as `\n`.
2. `sendFirstFragment()`: reject file names longer than 255 bytes (Marlin drops the frame when
   `msgLen != fileNameLen + 5`) and bound the copy into `_frame`.
3. `MKSFileupload()`: if `sendFirstFragment()` fails, mark the upload failed (today fragments are
   still sent, at command baud rate, and HTTP may answer 200).
4. `messageWiFiConfig()`: check `3 + ssid_len + key_len <= dataSize`; validate values with the
   settings checks (`isValidStringSetting`, AP password >= 8 characters).
5. Wi-Fi control 0x09 / 0x03 "forget password": clear only `ESP_STA_SSID` / `ESP_STA_PASSWORD`
   instead of `ESP3DSettings::reset(true)` (which resets all network settings).

## Phase 3 — protocol behaviour

**State (2026-12-22): code done, builds OK (`esp8266-mks`, `esp32-mks`, native build), not tested
on hardware.**
- Item 1: 0x04 always sent (N = 0 when nothing is found or the scan fails); up to 19 hotspots;
  hidden SSIDs and names >= 32 bytes skipped; scan also works with the network stopped (STA mode
  for the scan).
- Item 2: `MKSService::begin()` / `handle()` / `end()` moved to `Esp3D` (after the serial
  service), so the network frame is sent from boot, network started or not. `NetServices`
  begin/end and frames 0x00 / 0x09 call `requestNetworkFrame()` (frame at the next loop). Stopped
  network: IP 0.0.0.0, state `0x05`, mode and SSID/password of the saved radio mode.
  Side effect: the board no longer resets the ESP after 120 s while the network is stopped or
  failed to start (that reset used to retry the network start).
- Item 3: Marlin check: IO4 is **not** driven high while the board waits 1 s and opens the file,
  so ESP3D waits `MKS_FIRST_FRAGMENT_DELAY` (2 s) after switching to upload baud rate. After the
  last fragment `endUploadMode()`: command baud rate, `MKS_UPLOAD_END_DELAY` (2 s, Marlin needs
  ~1.7 s and drives IO4 high only 200 ms after the end), then up to 2 s for IO4, then a network
  frame. `canSendFrame()` logs an error naming the pin on timeout.
- Item 4: size from `filename + "S"`, else `"s" + filename`, else 0; `Content-Length` no longer
  used.
- Item 5: `canSendFrame(timeout)`: 500 ms for G-code and network frames, 2 s for upload fragments
  and the hotspot list (no command queue).

1. Scan reply: always send a 0x04 frame, with 0 hotspots when nothing is found (Marlin waits for
   it after sending 0x07); allow up to 19 hotspots (Marlin ignores the whole list when N >= 20,
   despite the PDF "no more than 20"; code allows 16); skip hidden SSIDs.
2. Network frame 0x00: send it once right after the network starts and after any change made by
   0x00 / 0x09, not only every 10 s. Keep sending it (state "link fail") when the network is
   stopped by 0x09 / 0x02, so the MCU display does not keep a stale state (today
   `NetConfig::end()` also stops `MKSService`).
3. Upload result: the MCU gives no feedback (no exception frame in Marlin). Keep the HTTP result
   based on the ESP side, but make the first-fragment wait longer than Marlin's 1 s delay plus
   file opening (today 2 s per frame), and log clearly when IO4 never goes low.
4. Upload size argument: accept `filename + "S"` (name used by the other upload handlers) as well
   as `"s" + filename`; do not use `Content-Length` (multipart size) as the file size.
5. `canSendFrame()` busy-waits up to 2 s per frame in the main loop: reduce it for G-code frames
   or queue commands while the board is busy.

## Phase 4 — clean-up

**State (2026-12-22): code done, not tested on hardware.**
- Item 1: MAC read as bytes, `esp_read_mac(ESP_MAC_WIFI_STA)` on ESP32 (since phase 3
  `begin()` runs at boot, before the Wi-Fi: `WiFi.macAddress(mac)` of core 3.x returns NULL
  without the station netif), `WiFi.macAddress(mac)` on ESP8266; `snprintf`, 20 characters.
- Item 2: rule `ESP3DCommands::isFromOutputClient(origin)`: origin equal to the output client, or
  in MKS mode origin `serial` (the serial service carries only the board link). Used for Lua,
  `PRINTER_HAS_DISPLAY` and `DISPLAY_DEVICE`: board replies now reach Lua scripts, are no longer
  rendered on the ESP3D display, and are no longer sent back to the board as `M117` (that was a
  possible reply loop).
- Item 3: `case MKS_TYPE_UNBIND` (logged, ignored), default logs the type; `DISCONNECT_STA` text
  was fixed in phase 2; `MKS_FRAME_CLOUD_NOT_BINDED_STATE` = 0x11 (unused, cloud disabled).
- Item 4: done in phase 2 (`docs/mks_protocol.md`).

- Module ID: built from `WiFi.macAddress()` indexed as a `String` (ASCII of `"AA:BB:"`); use the
  `uint8_t mac[6]` overload.
- Lua scripts never see MCU replies in MKS mode (`msg->origin == getOutputClient()` compares
  `serial` with `mks_serial`); with `DISPLAY_DEVICE` the replies are rendered as client messages.
  Decide one rule (e.g. treat origin `serial` as the output when protocol is MKS).
- Explicit `case` for 0x05 (unbind, ignored) instead of the "Unknow type" error log; fix the
  `DISCONNECT_STA` log text; constant `MKS_FRAME_CLOUD_NOT_BINDED_STATE` is 0x11 in the PDF.
- Document the MKS protocol support (Marlin as reference, the table above, unsupported cloud) in
  `docs/`; the PDF stays as the original vendor document.

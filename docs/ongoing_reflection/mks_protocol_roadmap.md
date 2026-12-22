# MKS serial protocol — audit results and roadmap

Status: draft (2026-12-22). Source of the audit: `docs/Transfer protocal  between ESP and MCU.pdf` (V1.0)
and the Marlin MCU side (`Marlin/src/lcd/extui/mks_ui/wifi_module.cpp`, `draw_set.cpp`, 2.1.x).
Nothing is changed yet; each step below is a separate change, built with
`python tools/build_variants/build_variants.py --docker esp8266-mks esp32-mks`.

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

1. Scan reply: always send a 0x04 frame, with 0 hotspots when nothing is found (Marlin waits for
   it after sending 0x07); allow up to 20 hotspots (PDF limit; code allows 16); skip hidden SSIDs.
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

- Module ID: built from `WiFi.macAddress()` indexed as a `String` (ASCII of `"AA:BB:"`); use the
  `uint8_t mac[6]` overload.
- Lua scripts never see MCU replies in MKS mode (`msg->origin == getOutputClient()` compares
  `serial` with `mks_serial`); with `DISPLAY_DEVICE` the replies are rendered as client messages.
  Decide one rule (e.g. treat origin `serial` as the output when protocol is MKS).
- Explicit `case` for 0x05 (unbind, ignored) instead of the "Unknow type" error log; fix the
  `DISCONNECT_STA` log text; constant `MKS_FRAME_CLOUD_NOT_BINDED_STATE` is 0x11 in the PDF.
- Document the MKS protocol support (Marlin as reference, the table above, unsupported cloud) in
  `docs/`; the PDF stays as the original vendor document.

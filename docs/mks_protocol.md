# MKS Wi-Fi serial protocol (ESP ↔ MCU) — corrected and annotated

This is the MKS vendor document `Transfer protocal  between ESP and MCU.pdf` (V1.0), rewritten with
the corrections found by reading the MCU side and with notes on what ESP3D does.

- **Reference**: when the PDF and Marlin disagree, Marlin is right. Marlin code read:
  `Marlin/src/lcd/extui/mks_ui/wifi_module.cpp` (+ `draw_set.cpp`, `draw_wifi.cpp`,
  `draw_keyboard.cpp`, `draw_cloud_bind.cpp`), in 2.1.2.5 and in the 2.1.3 development branch
  (2025-11). Both versions behave the same for everything below.
- **ESP3D**: `esp3d/src/modules/mks/mks_service.cpp`, `esp3d/src/modules/http/handlers/upload-mks-files.cpp`,
  enabled with `COMMUNICATION_PROTOCOL == MKS_SERIAL`. Planned changes are in
  `docs/ongoing_reflection/mks_protocol_roadmap.md`.
- **MKS cloud** (types 0x04 and 0x05, cloud fields of frame 0x00) is described for completeness
  but is **not supported by ESP3D** and has never been tested.
- The original PDF stays in `docs/` as the vendor document.

Notes are marked:

> **Correction**: the PDF is wrong or incomplete; the text above already gives the right value.
>
> **Marlin**: how the MCU side really behaves (limits, things it ignores).
>
> **ESP3D**: what ESP3D sends or does.

## 1. Frame format

All data between the ESP module and the MCU board travels in frames, in both directions. Multi-byte
numbers are little-endian (low byte first).

| Segment | Offset | Length | Definition |
|---|---|---|---|
| Head | 0 | 1 | Start of frame: `0xA5` |
| Type | 1 | 1 | Frame type (see below; the same value means different things in each direction) |
| DataLen | 2 | 2 | Length of the Data segment, at most 1024 − 5 = 1019 |
| Data | 4 | DataLen | Data |
| Tail | 4 + DataLen | 1 | End of frame: `0xFC` |
| Padding | 5 + DataLen | 1019 − DataLen | File data fragments (ESP → MCU type 0x03) only: zeros, so that the frame is exactly 1024 bytes |

> **Correction**: the tail is found **by its position** (`4 + DataLen`), not by its value. Data may
> hold `0xFC` bytes (binary file data, UTF-8 text).
>
> **Marlin**: the receive buffer is 1024 bytes; a frame with `4 + DataLen > 1024` or with an unknown
> type is dropped, and the whole receive buffer is cleared with it. ESP → MCU types accepted by
> Marlin: 0x00 to 0x04 only.
>
> **ESP3D**: the receive decoder is a byte state machine (head, type, length, data, tail at its
> position). A bad type, a length over 1019 or a bad tail drops the frame, and the byte is checked
> again as a possible head. A frame whose bytes stop for 500 ms is dropped. A partial frame is
> never passed on as text.

### Frame types

| Type | ESP → MCU | MCU → ESP |
|---|---|---|
| 0x00 | Network state and firmware version (every 10 s) | Configure the network |
| 0x01 | G-code command | Print information (defined in Marlin, **never sent**) |
| 0x02 | File upload: first fragment | G-code reply (text) |
| 0x03 | File upload: data fragment | Exception (defined in Marlin, **never sent**) |
| 0x04 | Wi-Fi hotspot list (scan result) | Cloud configuration (cloud, not supported) |
| 0x05 | — | Unbind cloud user (cloud, not supported) |
| 0x06 | — | **Not used** (the PDF says "scan", see 0x07) |
| 0x07 | — | **Scan Wi-Fi hotspots** |
| 0x08 | — | Manual IP (not in the PDF, not sent by Marlin; ignored by ESP3D) |
| 0x09 | — | Wi-Fi control (connect, disconnect, forget) |

> **Correction**: the PDF gives 0x06 for "scan the Wi-Fi hotspots". Marlin sends **0x07**
> (`{0xA5, 0x07, 0x00, 0x00, 0xFC}` in `draw_set.cpp`, `draw_wifi.cpp`, `wifi_module.cpp`).
> ESP3D scans on 0x07 and ignores 0x06.

### Ready lines (handshake)

The PDF only says: "before the ESP sends a frame, it should wait for IO4 to be low, which means
that the MCU is ready to receive".

- MCU → ESP: the MCU drives its `WIFI_IO1` pin (wired to ESP IO4) **low when it can receive** and
  high while it is busy (during an upload: when its DMA buffer is half full or its FIFO is full).
- ESP → MCU: ESP IO0 is set as an input with pull-up by Marlin (`WIFI_IO0`) but **never read**.
- No frame needs a reply, except the G-code command (text reply `ok`).

> **Marlin**: in command mode the line is low almost all the time; it is high while the board leaves
> an upload (about 1.4 s, and up to 10.5 s after a failed upload). It does **not** go high while the
> board opens the file after a first fragment (§2.3).
>
> **ESP3D**: before each frame ESP3D drives its flag pin low (`ESP3D_MKS_ESP_FLAG_PIN`, default
> GPIO 0), waits for the board flag pin (`ESP3D_MKS_BOARD_FLAG_PIN`, default GPIO 4) to be low,
> sends the frame, then drives its flag pin high again. The wait is up to 2 s for upload fragments
> and the hotspot list, up to 500 ms for G-code and network frames (sent from the main loop). If
> the board pin never goes low the frame is not sent and an error is logged. Two G-code frames are at
> least 30 ms apart (§2.2). Both pins are set in
> `configuration.h`; the `esp32-mks` variant uses 32/33.

### Baud rates

- Command mode: the ESP3D serial baud rate setting (`ESP_BAUD_RATE`), the same as the board's
  `WIFI_BAUDRATE` (115200 by default in Marlin).
- Upload mode: **1958400 baud** on both sides (`WIFI_UPLOAD_BAUDRATE` in Marlin), only while file
  data fragments are sent (see §2.4).

### Timeouts on the MCU side

> **Marlin**:
> - no byte from the ESP for 10 s: the board shows the network as "not configured";
> - no byte for 120 s: the board **resets the ESP module** (`WIFI_RESET_PIN`);
> - during an upload, no byte for 8 s: the upload fails.
>
> So the network frame (0x00) is more than a status: it is also the keep-alive of the link.

## 2. ESP → MCU

### 2.1 Network state and firmware version (type 0x00)

Sent every 10 s, no reply.

| Segment | Offset | Length | Definition |
|---|---|---|---|
| IP | 0 | 4 | LAN IP, e.g. 192.168.1.123 → `C0 A8 01 7B` |
| Port | 4 | 2 | Port of the cloud service |
| State | 6 | 1 | Network state: `0x0A` link OK, `0x05` link fail, `0x0E` exception (module ID not valid) |
| Mode | 7 | 1 | `0x01` AP, `0x02` client (station), `0x03` AP + client (not used) |
| Wifi_name_len | 8 | 1 | Length of the Wi-Fi name (n) |
| Wifi_name | 9 | n | Wi-Fi name (SSID), at most 32 characters |
| Wifi_key_len | 9 + n | 1 | Length of the Wi-Fi password (k) |
| Wifi_key | 10 + n | k | Wi-Fi password, at most 64 characters |
| Cloud_state | 10 + n + k | 1 | `0x12` cloud enabled, connected, user bound; `0x11` enabled, connected, not bound; `0x10` enabled, not connected; `0x00` cloud disabled |
| Cloud_host_len | 11 + n + k | 1 | Length of the cloud host (h) |
| Cloud_host | 12 + n + k | h | URL of the cloud server, at most 96 characters |
| Cloud_port | 12 + n + k + h | 2 | Port of the cloud server |
| Id_len | 14 + n + k + h | 1 | Length of the module ID (i) |
| Id_string | 15 + n + k + h | i | Module ID, used by the cloud server |
| Ver_len | 15 + n + k + h + i | 1 | Length of the firmware version (v) |
| Ver_string | 16 + n + k + h + i | v | Wi-Fi firmware version |

> **Correction**: the length of Wifi_key is `Wifi_key_len` (the PDF writes "Wifi_key").
>
> **Marlin**:
> - State: only `0x0A` (connected) and `0x0E` (exception) are told apart; any other value is shown
>   as "not configured".
> - Port (offset 4) is not read.
> - Wifi_name is taken only if n < 32 and Wifi_key only if k < 64: a 32-character SSID or a
>   64-character password is not shown by the board.
> - Cloud host and port are read only if Cloud_state is not 0, and the host only if h < 96. Bits 7-4
>   of Cloud_state are compared with the board's "cloud enabled" setting.
> - Id_string is taken only if **i == 20**; Ver_string only if v < 20.
> - While the board is configuring the Wi-Fi (after the user entered a name and password), it
>   compares mode, name and password of this frame with what it sent, and **sends its 0x00
>   configuration again** on each network frame until they match. If the ESP refuses the values,
>   the board keeps sending them.
>
> **ESP3D**:
> - Sent from boot every 10 s (not in upload mode), and at once when the network starts or stops,
>   after a network configuration that changes a setting (§3.1), a Wi-Fi control (§3.10) and an upload. It is sent while
>   the network is stopped too, so the board does not reset the ESP.
> - STA mode: the IP and `0x0A` when connected, IP 0.0.0.0 and `0x05` when not; mode `0x02`; name
>   and password of the STA settings. AP mode (and AP setup mode): AP IP, `0x0A`, mode `0x01`, AP
>   settings. Network stopped (or not Wi-Fi): IP 0.0.0.0, `0x05`, mode and settings of the saved
>   radio mode (AP or AP setup: `0x01` and AP settings, else `0x02` and STA settings).
> - Port: the telnet port (23 when telnet is not built).
> - Cloud: state `0x00`; Cloud_host is the ESP IP as text and Cloud_port the HTTP port (not read by
>   Marlin, since the state is 0).
> - Id_string: `HJNLM000` + the station MAC address as 12 hex digits (20 characters), read at
>   boot even when the Wi-Fi is off.
> - Ver_string: `ESP3D_` + firmware version, cut to 19 characters.

### 2.2 G-code command (type 0x01)

Data: the command + `"\r\n"`. The board replies with text frames (MCU → ESP type 0x02): `ok\r\n`
for each command, plus any extra information.

> **Marlin** (`gcode_msg_handle()`, `wifi_gcode_exec()`):
> - A frame may hold several lines; each line ending with `\n` is handled. A leading line number
>   (`N…`) is skipped on the first line only; anything after `*` (checksum) is dropped.
> - **Each line must be shorter than 98 bytes** (with its `\r`): longer lines are dropped without
>   any reply. A 98-byte line leaves Marlin's 100-byte buffer without terminator, so keep the
>   command itself at **97 bytes at most**.
> - Only lines that hold a `G`, `M` or `T` are handled; others are dropped without reply.
> - Commands not handled by the MKS code go to a 288-byte FIFO. `ok` is sent at once if 96 bytes
>   stay free, otherwise later. If the FIFO cannot take the line, it is **dropped without `ok`**.
>
> **Marlin 2.1.2.5**: a line received while the board empties this FIFO, or within the next 6 turns of
> its loop, is **dropped without `ok`** (`wait_tick`). Fixed in the development branch (November 2026).
>
> **ESP3D**: the message is split on `\r` and `\n`, empty lines are skipped, and the lines are grouped in
> frames of at most 192 data bytes, so that a frame fits in the FIFO and each line gets its `ok` at once.
> A line that starts with `N` starts a new frame. The next G-code frame waits 30 ms, plus 8 ms for each
> line of the previous frame after the first one. If the board command queue is full (long moves), the
> FIFO can still overflow: a client that sends many lines must wait for each `ok`. A message with a line
> over 97 bytes is refused before anything is sent.

MKS commands handled by the board itself (the PDF list, checked against Marlin):

| Command | Board reply (text frames) |
|---|---|
| `M20` / `M20 <path>` | `Begin file list`, one line per entry (folders get a `.DIR` suffix), `End file list`, `ok`. `<path>` starting with `1:` is the SD card, `0:` the USB disk; no path = SD root. The path must be shorter than 80 characters; an `L` in the line asks for long names. Only when not printing. |
| `M21` | `ok` |
| `M23 <file>` | Selects the file (only when not printing) |
| `M24` | Starts the selected file, or resumes a paused print |
| `M25` | Pauses the print |
| `M26` | Stops the print |
| `M27` | `M27 <percent>\r\n` (only while printing or paused) |
| `M28 <file>` | Opens a file for writing over the text link: `Writing to file: <file>` (legacy, not used by ESP3D) |
| `M105` | `ok`, then `T:<t> /<target> B:<t> /<target> T0:… T1:… @:0 B@:0` |
| `M991` | Same temperature line as M105, without `ok` |
| `M992` | `M992 hh:mm:ss\r\n`, print time (only while printing or paused) |
| `M994` | `M994 <file>;<size>` (only while printing or paused) |
| `M997` | `M997 IDLE`, `M997 PRINTING` or `M997 PAUSE` (paused or reprinting). The board also asks for a hotspot scan (0x07) if it has none yet. |
| `M998 <0\|1>` | Selects the file system: 0 USB disk, 1 SD card (only when not printing) |
| `M115` | `ok`, then `FIRMWARE_NAME:Robin_nano` (the PDF example "MKS Robin Nano V2.1.0" is not what Marlin sends) |

> **Marlin 2.1.2.5** (all fixed in the development branch, November 2026):
> - `M998 <0|1>` reads its value on the string that starts at `M`, so it always selects 0 (USB disk);
>   `M20 1:/` and `M23 1:/<file>` do select the SD card;
> - `M23 <file>` without `/` before the name fails (`file.open failed`);
> - after an upload, every `M23` fails until the next `M20`.
>
> **ESP3D**: the upload handler sends `M998 0` for an `rpath` starting with `USB:` and `M998 1`
> for `SD:` before the first fragment.

### 2.3 File upload: first fragment (type 0x02)

Sent at the command baud rate. No reply.

| Segment | Offset | Length | Definition |
|---|---|---|---|
| fileNameLen | 0 | 1 | Length of the file name (f) |
| fileLen | 1 | 4 | Size of the file in bytes |
| fileName | 5 | f | File name (may include a path) |

> **Correction**: DataLen must be **exactly f + 5**: Marlin drops the frame otherwise.
>
> **Marlin** (`file_first_msg_handle()`):
> - The name is copied into a **30-byte buffer** without a bound check, then converted from UTF-8
>   into another 30-byte buffer: **a name longer than 29 bytes overflows the MCU memory**. Keep
>   path + name at 29 bytes at most. The name must also pass Marlin's `sanitizeName()` (8.3 name
>   unless `LONG_FILENAME_WRITE_SUPPORT`), else the upload fails on the board.
> - **A path is not supported**: `/` is replaced by `_`, and the file is created in the root. In
>   2.1.2.5 a name of more than 5 characters is cut to 5 characters + `~1.GCO`, so `piece_v1.gcode` and
>   `piece_v2.gcode` are the same file (`PIECE~1.GCO`). The development branch adds a tag made from
>   the whole name, and accepts names of up to 255 bytes.
> - **The board does not check that it is idle**: it closes the file being printed and stops its main
>   loop (temperature management included) until the end of the upload.
> - fileLen is stored but **not used**.
> - The board waits **1 s**, closes any open file, opens the new one, then switches its serial port
>   to 1958400 baud with DMA reception and drives IO4 low when ready.
>
> **Marlin**: the ready line (IO4) is not driven high during the 1 s wait and the file opening: the
> ESP cannot see when the board is ready for the first data fragment.
>
> **ESP3D**: refuses an empty name or one longer than 29 bytes (path included). The file size comes
> from the upload argument `filename + "S"` (as for the other upload handlers), else `"s" + filename`,
> else 0 (`Content-Length` is the size of the multipart body, not of the file). Before the frame ESP3D
> asks the state of the printer (`M997`, up to 3 times) and refuses the upload unless the answer is
> `M997 IDLE`. After the frame it waits 2 s (`MKS_FIRST_FRAGMENT_DELAY`), then switches to 1958400
> baud. The upload fails if the frame cannot be sent or if the board reports an error meanwhile (§3.4).

### 2.4 File upload: data fragment (type 0x03)

Sent at 1958400 baud. No reply.

| Segment | Offset | Length | Definition |
|---|---|---|---|
| fragment | 0 | 4 | Fragment number, from 0. **Bits 0-30**: number; **bit 31**: set on the last fragment |
| fileData | 4 | DataLen − 4 | Raw file data (the bytes really read, at most 1015) |

Each frame is **padded with zeros to 1024 bytes** after the tail.

> **Correction**: the PDF says "bits 0-14 number, bit 15 last fragment". Marlin uses **bit 31**
> (`FRAG_MASK ~_BV32(31)`) and a 31-bit number.
>
> **Marlin**:
> - Reception is done by DMA in fixed 1024-byte blocks: a fragment frame that is not exactly 1024
>   bytes breaks the upload.
> - DataLen must be the real data length + 4: Marlin writes `DataLen − 4` bytes; the padding is not
>   written.
> - The number must be the previous one + 1, else the upload fails. The last fragment may hold no
>   data.
> - After the last fragment the board closes the file, goes back to the command baud rate and
>   deletes the file if the upload failed. Marlin 2.1.2.5 does not send the result; the development
>   branch sends an exception frame (MCU → ESP 0x03, §3.4). In both, the ready line shows it: high
>   for about 0.6 s then low after a success, high for 10.5 s after a failure.
> - Marlin 2.1.2.5 does not check its very last write: if only this one fails, it reports a success
>   and keeps a truncated file. The ESP cannot see it.
>
> **Marlin**: after the last fragment the board needs about 1.7 s to close the file and go back to
> the command baud rate (it drives IO4 high 200 ms after the end, low again when done). If the ESP
> stops in the middle of an upload, the board stays in upload mode until its 8 s timeout.
>
> **ESP3D**: fragments of 1015 data bytes, the last one with bit 31 and the remaining data; the
> ESP waits for IO4 before each fragment (up to 2 s). After the last fragment it goes back to the
> command baud rate and waits up to 8 s (`MKS_UPLOAD_RESULT_TIMEOUT`) for the result: the exception
> frame, or IO4 high for at least 100 ms then low for 1 s. Without one of them the upload is reported
> as failed. If the upload is cancelled or fails before the end, ESP3D sends a fragment with number
> 0x7FFFFFFF: it is not the expected one, so the board stops at once and deletes the file. A network
> frame follows in all cases.

Upload sequence:

1. `M997`: the upload stops here unless the board is idle; then (optional) `M998 0|1` as a G-code frame
   to select the file system;
2. first fragment (0x02) at the command baud rate;
3. ESP and board switch to 1958400 baud (the ESP 2 s after the first fragment);
4. data fragments (0x03), 1024 bytes each, numbered from 0, bit 31 on the last one;
5. both sides go back to the command baud rate.

### 2.5 Wi-Fi hotspot list (type 0x04)

Sent after a scan request (MCU → ESP 0x07). No reply.

| Segment | Offset | Length | Definition |
|---|---|---|---|
| hotspotNum | 0 | 1 | Number of hotspots (N) |
| Len1 | 1 | 1 | Length of the 1st name, at most 32 |
| Str1 | 2 | Len1 | 1st name |
| Rssi1 | 2 + Len1 | 1 | 1st signal strength, signed (negative dBm: higher is stronger) |
| Len2 | 3 + Len1 | 1 | Length of the 2nd name |
| Str2 | 4 + Len1 | Len2 | 2nd name |
| Rssi2 | 4 + Len1 + Len2 | 1 | 2nd signal strength |
| … | | | |
| LenN | Len1 + … + Len(N−1) + 2N − 1 | 1 | Length of the Nth name |
| StrN | Len1 + … + Len(N−1) + 2N | LenN | Nth name |
| RssiN | Len1 + … + LenN + 2N | 1 | Nth signal strength |

Each entry is: name length (1), name, RSSI (1).

> **Correction**: the PDF says "no more than 20" hotspots. Marlin takes the list only if
> **N < 20**: a list of 20 is ignored as a whole. Send 19 at most.
>
> **Marlin**: a name is kept only if its length is < 32; names whose first byte is over `0x80`
> (non-ASCII) and duplicates are skipped. The board waits for this frame after it sent 0x07.
>
> **ESP3D**: the list is always sent, with N = 0 when nothing is found or the scan fails. Up to 19
> hotspots; hidden networks (empty name), names of 32 bytes or more (ignored by Marlin) and signals
> under `MIN_RSSI` are skipped.

## 3. MCU → ESP

### 3.1 Configure the network (type 0x00)

No reply. Marlin sends it when the user enters a Wi-Fi name and password on the board, and again
on each network frame while the ESP reports other values (see §2.1).

| Segment | Offset | Length | Definition |
|---|---|---|---|
| mode | 0 | 1 | `0x01` AP, `0x02` client (station), `0x03` AP + client (not used) |
| wifi_name_len | 1 | 1 | Length of the Wi-Fi name (n) |
| wifi_name | 2 | n | Wi-Fi name, at most 32 characters |
| wifi_key_len | 2 + n | 1 | Length of the password (k) |
| wifi_key | 3 + n | k | Password, at most 64 characters |

DataLen = 3 + n + k.

> **Correction**: the length of wifi_key is `wifi_key_len` (the PDF writes "wifi_key").
>
> **Marlin**: after a configuration entered on the Wi-Fi list screen, the board sends this frame
> (mode station) and then a Wi-Fi control frame 0x09 with `0x01` (connect).
>
> **ESP3D**: mode 0x01 or 0x02 only. Lengths are checked against DataLen; name and password must
> pass the same checks as the settings commands (name 1-32 printable characters, password empty
> or 8-64 printable characters). If any check fails nothing is written. Otherwise the radio mode,
> name and password are saved (station: IP mode set to DHCP when something changed) and the
> network restarts if something changed.

### 3.2 Print information (type 0x01)

Defined in Marlin (`WIFI_PRINT_INF`) but never sent. Not in the PDF. Ignored by ESP3D.

### 3.3 G-code reply (type 0x02)

Data: the raw reply text. No reply. The board sends `ok\r\n`, file lists and other replies with this
type.

> **Marlin**: one frame per line (sent when a `\n` arrives), at most 251 data bytes (its send buffer
> is 256 bytes); longer text is dropped. Lines starting with `wait`, `busy` or `X:` are **not sent**
> (so position reports, M114, never reach the ESP).
>
> **ESP3D**: the text is passed to the clients (WebUI, telnet, WebSocket…) like the reply of a
> serial controller. It is the controller output: a running Lua script receives it, the ESP3D
> display and the printer screen (`M117`) do not.

### 3.4 Exception (type 0x03)

| Segment | Offset | Length | Definition |
|---|---|---|---|
| Exception code | 0 | 1 | `0x01` file transfer error, `0x02` file transfer OK |

No reply.

> **Marlin**: 2.1.2.5 never sends it. The development branch sends `0x03` (file open, upload started)
> before it switches to the upload baud rate, then `0x02` (saved) or `0x01` (failed) once it is back to
> the command baud rate.
>
> **ESP3D**: `0x01` and `0x02` give the result of the upload (§2.4), `0x03` is only logged.

### 3.5 Cloud configuration (type 0x04) — cloud, not supported

| Segment | Offset | Length | Definition |
|---|---|---|---|
| cloud_enable | 0 | 1 | `0x0A` enable the cloud service, `0x05` disable it |
| cloud_host_len | 1 | 1 | Length of the cloud host (h) |
| cloud_host | 2 | h | URL of the cloud server, at most 96 characters |
| cloud_port | 2 + h | 2 | Port of the cloud server |

No reply.

> **Marlin**: sent from the cloud screen, and again on each network frame while the cloud state
> and host reported by the ESP differ from the board settings.
>
> **ESP3D**: ignored. The network frame always reports the cloud as disabled.

### 3.6 Unbind the cloud user (type 0x05) — cloud, not supported

No data, no reply. Sent from the board's cloud bind screen. Ignored by ESP3D (logged only).

### 3.7 Type 0x06

> **Correction**: the PDF lists 0x06 as "scan the Wi-Fi hotspots"; Marlin never sends 0x06 and
> uses 0x07 (§3.8). ESP3D ignores 0x06 (it is named `MKS_TYPE_WID` in the code).

### 3.8 Scan the Wi-Fi hotspots (type 0x07)

No data. The ESP scans and answers with the hotspot list (ESP → MCU 0x04).

Frame: `A5 07 00 00 FC`.

> **Marlin**: sent when the Wi-Fi list screen opens, from the settings screen in station mode, and
> after an `M997` if the board has no list yet. The board shows the list when 0x04 arrives.
>
> **ESP3D**: in AP mode the radio switches to AP + STA for the scan, and with the network stopped
> to STA, then back. The scan blocks the ESP main loop for a few seconds.

### 3.9 Manual IP (type 0x08)

Not in the PDF, not sent by Marlin. Ignored by ESP3D.

### 3.10 Wi-Fi control (type 0x09)

| Segment | Offset | Length | Definition |
|---|---|---|---|
| Operation code | 0 | 1 | `0x01` connect to the configured hotspot (if not connected); `0x02` disconnect from the current hotspot; `0x03` forget the password of the current hotspot |

No reply.

> **Marlin**: only `0x01` is sent, right after a network configuration frame (§3.1):
> `A5 09 01 00 01 FC`.
>
> **ESP3D**:
> - `0x01`: starts the network if it is stopped;
> - `0x02`: stops the network;
> - `0x03`: stops the network and clears the station name and password (other settings are kept).
>
> These frames are handled even while the network is stopped. A network frame follows each of
> them; while the network is stopped it reports "link fail" (§2.1), so the board does not reset the
> ESP module.

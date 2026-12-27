# Lua serial bridge filter and SD streaming — study

> Status: study only, nothing implemented. Date: 2026-12-23.
> Scope: ESP3D 3.2 (Arduino), ESP32 family only (Lua is ESP32-only).

## 1. Goal

Put an ESP32 running ESP3D between a 3D printer and a serial "smart" screen:

```
 Printer (Marlin, e.g. Ender 3)          Serial screen (touch TFT)
            │  UART (ESP_SERIAL_OUTPUT)           │  UART (ESP_SERIAL_BRIDGE_OUTPUT)
            └──────────────── ESP32 / ESP3D ──────┘
                                 │
                              SD card (ESP3D side)
```

1. **Transparent bridge** — screen ↔ printer traffic passes as today (M105, M114, jog, temperatures, …).
2. **Filter in Lua** — a user script sees what the screen sends and chooses per line:
   - forward it to the printer (M105, M114, …);
   - answer it itself (M20 → list of the ESP3D SD in Marlin format);
   - turn it into an ESP3D action (M23 + M24 → `[ESP700]/SD/<file>`, M25 → `[ESP701]action=PAUSE`, M524 → `[ESP701]action=ABORT`, M27 → stream progress).
3. **Stream from the ESP3D SD card** with the existing gcode host (`[ESP700]`), while the screen keeps polling the printer.

The Marlin-specific logic stays in the user script, not in the firmware: ESP3D is
only a bridge (maintainer rule). The firmware gives generic building blocks only.

## 2. Current state (code read on 2026-12-23)

### 2.1 Lua interpreter (`esp3d/src/modules/lua_interpreter/`)

- One script at a time, its own FreeRTOS task (core 1, 8 KB stack, priority 1), started by `[ESP300]`, controlled by `[ESP301]`.
- API: `print`, `available`, `readData`, `delay`, `yield`, `millis`, GPIO functions.
- `print(str)` → `_messageOutFIFO` → `handle()` (main loop) → `esp3d_commands.process()` with origin `lua_script`, target = output client. So a script can already send G-code to the printer and run `[ESPxxx]` commands; the answer of an ESP command comes back to the script (target `lua_script`).
- Input: the script receives a copy of every message **from the output client** (printer replies), via `all_clients` (`esp3d_commands.cpp:1790`). It never sees what other clients send.
- Limits that block this use case:
  - `ESP_LUA_MAX_SCRIPT_SIZE` = 2048 bytes (hard-coded in the .cpp): too small for an M20/M23/M24/M25/M27/M524 handler.
  - `_messageInFIFO` max 10 messages, and `ESP3DMessageFIFO::push()` **drops the oldest** when full: lines would be lost on a bridge.
  - `handle()` pops **one** output message per main-loop pass.
- No file access from Lua.

### 2.2 Serial bridge (`esp3d/src/modules/serial/`)

- Data received on the bridge UART becomes a message with origin `serial_bridge` and target = output client (`serial_service_esp32.cpp:240-243`): it goes **directly** to the printer UART.
- The bridge gets the printer replies through `all_clients` (`esp3d_commands.cpp:1868`).

### 2.3 Gcode host (`esp3d/src/modules/gcode_host/`)

- `[ESP700]` streams a file (FS or SD) line by line: send a line → `HOST_WAIT4_ACK` → any line holding `ok` (`isAck()`) → next line. Timeout 16 s.
- It receives a copy of all printer replies (`all_clients` → `stream`, `esp3d_commands.cpp:1811`).
- `processScript()` queues a script in `_scriptList`, but the queue is run **only after the current stream ends** (`endStream()`); nothing can be sent between two lines.
- During an SD stream the SD stays in `ESP_SDCARD_BUSY` (taken in `startStream()`, released in `endStream()`): every other `ESP_SD::accessFS()` is refused.
- `HOST_PAUSE_STREAM`: the host stops sending file lines and does nothing else. Other clients are not blocked: their commands do not go through the host and reach the printer directly, so temperature and motion control from the screen or the WebUI work during a pause today. With Part A this must stay true: the host keeps serving the priority queue while paused (F6).
- `[ESP701]json` gives `status`, `total`, `processed`, `type`, `name`: enough to build an M27 answer.

### 2.4 The ack problem (exists today, not only with Lua)

While a stream runs, any G-code sent to the printer by another client (bridge screen,
WebUI, telnet, BT…) goes straight to the printer. Its `ok` reaches the gcode host,
which takes it as the ack of its own pending line. Each foreign command lets the host
run one more line ahead; the shift grows until the printer input buffer overflows
(lost or mixed lines). The same `ok`s also reach the screen, which gets acks for lines
it never sent.

For reference, ESP3D-X does not have this problem: all CNC commands go through
`gcodeHostService.process()`, only urgent realtime commands bypass it
(`docs/ongoing_reflection/gcode_host_streaming_implementation.md`, "Unified command routing").

## 3. Proposal

Two independent parts. Part A is a gcode host fix that is useful without Lua.

### 3.1 Part A — priority injection in the gcode host

**Rule:** while a stream is active (`getStatus() != HOST_NO_STREAM`), a G-code line
going to the output client from any origin other than `stream` is **not sent
directly**: it is pushed to a host priority queue and sent by the host between two
lines of the file, with its own ack wait.

Behaviour:

- New queue `_priorityList` (bounded, e.g. 16 entries; stores line, origin, auth level). It can reuse the `ESP3DScriptFIFO` pattern.
- In `handle()`, at `HOST_READ_LINE` (previous ack received, next file line not read yet) and in `HOST_PAUSE_STREAM`: if the queue is not empty, pop one line, send it with its original origin, enter `HOST_WAIT4_ACK` with an `_injected` flag. On its ack, go back to `HOST_READ_LINE`, or to `HOST_PAUSE_STREAM` if the stream was paused.
- **Pause:** injected lines must run while paused (the screen keeps polling temperatures and may jog or heat during a pause).
- **Bypass (never queued):** realtime and emergency commands keep the direct path:
  - grbl/grblHAL realtime bytes (`?`, `!`, `~`, `0x18`, `0x80+`) — already `ESP3DMessageType::realtimecmd`;
  - Marlin emergency-parser commands: `M108`, `M112`, `M410`, `M876`.
- **`[ESPxxx]` commands** are not G-code: they are executed at once, as today.
- **No stream:** unchanged; lines go directly to the printer.
- **Timeout on an injected line:** log it, drop it and resume the stream; it must not abort the print. To be confirmed.
- **Queue full:** refuse the line and answer the origin with an error (`error: host queue full`), never drop silently.
- **Replies:** the printer reply (`ok T:…`) is still broadcast to `all_clients`, so the screen gets its answer. The `ok`s of the file lines also reach the screen (see 3.2.4).

Where to hook it: in `ESP3DCommands::dispatch()`, in the case of the output client
target (`serial`, `usb_serial`, `mks_serial`…), before the write: if the host is
streaming and `msg->origin != stream`, hand the message to `esp3d_gcode_host.inject(msg)`.

### 3.2 Part B — Lua API extensions

All new functions are generic: no G-code knowledge in the firmware.

#### 3.2.1 Messages and clients

| Function | Description |
|---|---|
| `readData()` → `data, origin` | Adds the origin as a 2nd return value (existing scripts keep working). |
| `send(target, text)` | Sends text to one client: `CLIENT_BRIDGE` (screen), `CLIENT_OUTPUT` (printer, goes through Part A while streaming), `CLIENT_ALL`. `print()` is unchanged. |
| `capture(CAPTURE_BRIDGE, on)` | When on, what the screen sends goes to the script instead of the printer. |
| `command(cmd [, timeout_ms])` → `reply` | Runs an `[ESPxxx]` command and returns its reply (uses a `request_id` so the reply is not mixed with other input). Example: `command("[ESP701]json")` for M27. |

Constants: `CLIENT_BRIDGE`, `CLIENT_OUTPUT`, `CLIENT_ALL`, `CLIENT_SERIAL`, `CLIENT_WEBSOCKET`, … (from `ESP3DClientType`).

Capture details:

- Applied in `ESP3DCommands::process()` **after** the authentication check (a guest screen is still refused) and only to non-ESP lines: `[ESPxxx]` sent by the screen still run in ESP3D. To be confirmed.
- **Fail-safe:** capture is cleared when the script ends, fails or is aborted (`deleteScriptTask()`), so the bridge goes back to transparent. `[ESP301]` shows the capture state.
- Optional later: `CAPTURE_BRIDGE_OUT` (printer → screen) to let the script hide the stream `ok`s from the screen, if a screen does not cope with them.

#### 3.2.2 Files (read only)

Paths use the same headers as `[ESP300]` / `[ESP700]`: `/FS/…` (flash), `/SD/…` (SD).

| Function | Description |
|---|---|
| `fileList(path)` → table or `nil, err` | Entries `{name=, size=, dir=true/false}`. |
| `fileExists(path)` → bool | |
| `fileSize(path)` → int or `nil, err` | |
| `fileRead(path, offset, len)` → string or `nil, err` | Bounded `len` (e.g. ≤ 1024). |

Threading: the script task must not call `ESP_FileSystem` / `ESP_SD` directly while the
main loop (gcode host, web server) uses them. The file functions post a request that
the main loop runs in `LuaInterpreter::handle()`; the script task waits on a semaphore
with a timeout. Slower, but no concurrent SD access.

SD while streaming: `accessFS()` is refused while the stream holds the SD. Because the
request runs in the main loop, the same task as the gcode host, a read-only access
"nested" in the stream's access would be safe (SdFat allows several open files).
Options:
- (a) allow nested read-only access when the SD holder is the stream;
- (b) refuse, and let the script keep the list from the last M20 (Marlin screens rarely list during a print).

To be decided.

#### 3.2.3 Limits

- `ESP_LUA_MAX_SCRIPT_SIZE` configurable in `configuration.h` (default 2048, suggested 16384 for this use case; buffer in PSRAM when present). New option → add it to `OPTIONS` in `tools/build_variants/variant_coverage.py` and to a variant.
- Input FIFO size configurable; when capture is on, no silent drop (error log + counter shown by `[ESP301]`).
- `handle()` drains the whole output FIFO (or N messages) per pass instead of one.

#### 3.2.4 Stream `ok`s seen by the screen

With Part A the printer gets one line at a time and the host consumes the right `ok`.
The screen still receives the `ok` of each file line. Most screens ignore unsolicited
`ok`; if one does not, the script uses `CAPTURE_BRIDGE_OUT` (later step) to forward
only what the screen needs.

## 4. Message flows

Written in project-neutral terms so that ESP3D-X can implement the same behaviour.
Roles:

- **SCREEN** — the client on the bridge UART (origin `serial_bridge`).
- **PRINTER** — the output client (controller UART).
- **ROUTER** — the command dispatcher (ESP3D: `ESP3DCommands::process()` / `dispatch()`; ESP3D-X: the routing in front of `gcodeHostService.process()`).
- **HOST** — the gcode host (ESP3D: `GcodeHost`; ESP3D-X: `ESP3DGCodeHostService`).
- **SCRIPT** — the Lua script (input FIFO + its task).
- **BROADCAST** — a printer reply sent to `all_clients` (every client, plus a copy to HOST when streaming and to SCRIPT when a script runs).

**ESP3D-X** differences known today: all normal-priority commands already go through
the host; only `ESP3DMessagePriority::high` bypasses it. So F2 is the current ESP3D-X
behaviour, and Part A brings ESP3D to it. Lua and the bridge capture (F3–F9) are new
for both.

### F1 — no stream, no capture (transparent bridge, unchanged)

```
SCREEN  ──M105──▶ ROUTER ──────────────▶ PRINTER
PRINTER ──ok T:..──▶ BROADCAST ──▶ SCREEN (+ WebUI, SCRIPT copy if running)
```

### F2 — stream active, no script (Part A)

```
HOST    ──line n──▶ PRINTER                       HOST state: WAIT4_ACK(line n)
SCREEN  ──M105──▶ ROUTER: HOST streaming and origin != stream
                  ──▶ HOST.priorityQueue.push(M105, origin=SCREEN, auth)
PRINTER ──ok──▶ BROADCAST ──▶ HOST: ack of line n  → READ_LINE
HOST    : priorityQueue not empty → pop M105
HOST    ──M105──▶ PRINTER                         HOST state: WAIT4_ACK(injected)
PRINTER ──ok T:..──▶ BROADCAST ──▶ SCREEN gets its answer; HOST: ack of injected → READ_LINE
HOST    ──line n+1──▶ PRINTER
```

Rule: one line in flight at a time; the queue is checked **before** reading the next file line.

### F3 — capture on, SCREEN asks something the script forwards (M105 / M114 / jog)

```
SCREEN  ──M105──▶ ROUTER: capture(BRIDGE) on, not an [ESPxxx] line
                  ──▶ SCRIPT input FIFO (data="M105", origin=CLIENT_BRIDGE)
SCRIPT  : send(CLIENT_OUTPUT, "M105")
        ──▶ ROUTER (origin = lua_script)
            ├─ no stream : ──▶ PRINTER                  (as F1)
            └─ streaming : ──▶ HOST.priorityQueue      (as F2)
PRINTER ──ok T:..──▶ BROADCAST ──▶ SCREEN
```

Detail to keep: the injected line keeps the authentication level of the **original**
origin (SCREEN), not the script's admin level.

### F4 — capture on, SCREEN asks M20 (answered by the script, printer not involved)

```
SCREEN ──M20──▶ ROUTER ──▶ SCRIPT
SCRIPT : fileList("/SD/")  ──request──▶ main loop runs the FS call ──result──▶ SCRIPT
SCRIPT : send(CLIENT_BRIDGE, "Begin file list\n<name> <size>\n…\nEnd file list\nok\n")
       ──▶ SCREEN only
```

### F5 — M23 + M24: start a stream from the ESP SD

```
SCREEN ──M23 file.gco──▶ SCRIPT : remembers name, fileSize() → send(BRIDGE, "File opened: … Size: …\nFile selected\nok")
SCREEN ──M24──▶ SCRIPT : command("[ESP700]/SD/file.gco")
                ──▶ ROUTER ──▶ [ESP700] ──▶ HOST.processFile() → START_STREAM
                ◀── reply "ok" (request_id) ──
SCRIPT : send(BRIDGE, "ok")
HOST   : streams the file (F2 rules apply from now on)
```

### F6 — M25 pause, then the screen keeps polling

```
SCREEN ──M25──▶ SCRIPT : command("[ESP701]action=PAUSE") ; optional park G-code via send(OUTPUT, …)
HOST   : finishes the line in flight, then PAUSE_STREAM
SCREEN ──M105──▶ SCRIPT ──send(OUTPUT)──▶ HOST.priorityQueue
HOST   (paused): queue not empty → send M105 → WAIT4_ACK(injected) → ack → back to PAUSE_STREAM
SCREEN ──M24──▶ SCRIPT : command("[ESP701]") says "pause" → command("[ESP701]action=RESUME")
```

Rule: while paused the host keeps serving the priority queue, it only stops reading the file.

### F7 — M27 progress

```
SCREEN ──M27──▶ SCRIPT : command("[ESP701]json") → {"status":"processing","total":"T","processed":"P",…}
SCRIPT : send(BRIDGE, "SD printing byte P/T\nok")    or "Not SD printing\nok" if no stream
```

### F8 — M524 abort

```
SCREEN ──M524──▶ SCRIPT : command("[ESP701]action=ABORT") ; optional cool-down G-code via send(OUTPUT, …)
HOST   : endStream() → SD released, priority queue: remaining lines sent directly (no stream any more)
SCRIPT : send(BRIDGE, "ok")
```

To be decided: on abort, are the lines still in the priority queue sent or dropped?
Suggested: sent (they are screen polls, harmless), in order.

### F9 — script ends, fails or is aborted (fail-safe)

```
SCRIPT task ends / error / [ESP301]action=ABORT
  ──▶ capture cleared, pending captured lines: dropped (logged)
SCREEN ──M105──▶ ROUTER ──▶ PRINTER (F1) or HOST.priorityQueue (F2)
```

The bridge never stays silent because of a dead script.

### F10 — emergency and realtime (never queued, never captured)

```
SCREEN ──M112 / M108 / M410 / M876──▶ ROUTER ──▶ PRINTER directly (even when streaming or capturing)
SCREEN ──grbl realtime byte (?, !, ~, 0x18, 0x80+)──▶ ROUTER ──▶ PRINTER directly
```

ESP3D-X: this is the existing `ESP3DMessagePriority::high` path.

### Invariants (both projects)

1. While a stream runs, at most one line is in flight to the printer, file line or injected line.
2. Every `ok` is consumed by the line that caused it.
3. Emergency and realtime commands always bypass the host and the capture.
4. A printer reply is always broadcast; filtering what a client sees is the script's choice, not the router's.
5. Capture is cleared when the script stops.
6. Injected lines keep the origin's authentication level.

## 5. Example script (sketch, not tested)

```lua
-- Marlin screen on the bridge, SD streaming from the ESP3D SD card
capture(CAPTURE_BRIDGE, true)
local selected = nil

local function reply(s) send(CLIENT_BRIDGE, s .. "\n") end

while true do
  if available() > 0 then
    local line, origin = readData()
    if origin == CLIENT_BRIDGE then
      local cmd = line:match("^%s*(M%d+)")
      if cmd == "M20" then
        reply("Begin file list")
        for _, f in ipairs(fileList("/SD/") or {}) do
          if not f.dir then reply(f.name .. " " .. f.size) end
        end
        reply("End file list") reply("ok")
      elseif cmd == "M23" then
        selected = line:match("^%s*M23%s+(.-)%s*$")
        reply("File opened: " .. selected .. " Size: " .. (fileSize("/SD/" .. selected) or 0))
        reply("File selected") reply("ok")
      elseif cmd == "M24" then
        local st = command("[ESP701]")
        if st:find("pause") then command("[ESP701]action=RESUME")
        elseif selected then command("[ESP700]/SD/" .. selected) end
        reply("ok")
      elseif cmd == "M25" then command("[ESP701]action=PAUSE") reply("ok")
      elseif cmd == "M524" then command("[ESP701]action=ABORT") reply("ok")
      elseif cmd == "M27" then
        local st = command("[ESP701]json")
        local p, t = st:match('"processed":"(%d+)".-"total":"(%d+)"')
        if not p then t, p = st:match('"total":"(%d+)".-"processed":"(%d+)"') end
        if p then reply("SD printing byte " .. p .. "/" .. t) else reply("Not SD printing") end
        reply("ok")
      else
        send(CLIENT_OUTPUT, line)   -- M105, M114, jog…: through Part A while streaming
      end
    end
  end
  yield()
end
```

## 6. Open points

1. Part A for **all** origins (fixes WebUI/telnet during a stream too) or only for the bridge / Lua? Recommended: all origins, as in ESP3D-X.
2. Timeout of an injected line: drop and resume, or stop the stream?
3. Capture: also capture `[ESPxxx]` lines from the screen, or leave them to ESP3D?
4. SD listing during a stream: nested read-only access (a) or refuse (b)?
5. Screens sending line numbers and checksums (`N123 M105*45`): strip them in the script or in the firmware before injection? The host does not number its own lines.
6. `isAck()` matches any line containing `ok`: with more traffic during a stream, a stricter match (`^ok`) may be needed. To be checked against Marlin, Repetier and Smoothieware replies.
7. Pause/abort: `[ESP701]` only stops sending lines (no park, no heater off). The script can send park / cool-down G-code through `send(CLIENT_OUTPUT, …)`; is that enough?

## 7. Suggested phases

1. **Part A** — gcode host priority injection + routing. Testable alone with `tools/fw_simulator/` (Marlin) and WebUI commands during a stream.
2. **Lua messaging** — `readData` origin, `send`, `capture(CAPTURE_BRIDGE)` with fail-safe, configurable script size and FIFO, drained output FIFO.
3. **Lua files** — read-only API through the main-loop proxy.
4. **`command()`** with `request_id`.
5. **Example script** in `lua_script_examples/marlin-screen-bridge/`, docs (`docs/Lua.md`, `docs/Commands.md` if `[ESP301]` changes); `CAPTURE_BRIDGE_OUT` if needed.

Test setup: fw_simulator (Marlin) on the main serial, a second USB-UART on the bridge
with `tools/serial_test/` acting as the screen (scripted M105 polling + M20/M23/M24/M27).

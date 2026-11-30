# GCode Host Streaming Implementation Notes

This document is meant for implementation discussion and design review. It describes how the current firmware streams G-code/macros (at the host level), what depends on the selected CNC/3D target, and what needs to change to achieve higher sustained throughput without generating motion “blobs” or timeouts.

## Why this matters

The current `ESP3DGCodeHostService` scheduler is correct for functional sequencing (ordering, pause/resume/abort, timeouts), but its throughput is limited by:

- host task tick cadence (it can progress only one scheduler step per `handle()` call)
- heavy per-line work on the `fs_stream` / `sd_stream` path (string/precision formatting and status/progress updates)
- optional per-line `ok` waiting when `hasAck()` applies (today only `$J` on FluidNC/grblHAL)

When targeting a CNC laser (high feed + low tolerance to idle gaps), a “ping-pong” host loop can become too slow. Similarly, for 3D printing, insufficient sustained throughput or late ACK handling can translate into underfed planner buffers and visible artifacts.

## Current system dependency contract (target-driven)

`gcode_host` delegates response classification and ACK policy to `esp3d_gcode_handler_service` (the selected target implementation).

### Methods used by `gcode_host` today

- `bool hasAck(command)`:
  - host decides whether to enter `wait_for_ack` after sending a line.

- `ESP3DDataType getType(data)`:
  - host classifies incoming lines as `ack`, `status`, `error`, `comment`, `gcode`, `esp_command`, etc.
  - the `ack` branch unblocks the stream state machine.

- `const char* getLastError()`:
  - used when `getType()` classifies an incoming line as `error` (status bar display).

### Removed from the current model

Line-numbered / checksummed G-code (`N<n> cmd*cksum`), `_CheckSumCommand`, resend recovery, and `getLineResend()` are **not** in the current host path. Commands are sent as plain `cmd\n`. See `docs/architecture/gcode_host_streaming_flow.md` (ACK and Timeout).

### FluidNC / grblHAL observations (current code)

- `hasAck()` returns true for **all non-realtime lines** on both targets (realtime bytes like `?`, `!`, `~`, overrides never consume ok credit — FluidNC can stack `ok` while in hold).
- The host no longer uses a lone `_awaitingAck` boolean: `pending_ok` credit in `gcodeHostFlow*` allows up to `getStreamMaxInFlight()` (4) lines in flight; `wait_for_ack` is entered only at the cap or for `single_command`.

Implication: when host streaming is used, the dominant bottleneck is usually **not** strict ACK ping-pong, but host tick cadence (10 ms) and per-line CPU overhead in `read_cursor`.

## Current host streaming architecture (host-side scheduler)

At a high level, `ESP3DGCodeHostService` runs a single scheduler loop driven by FreeRTOS task ticks:

- `handle()`:
  - `_handle_notifications()`
  - `_handle_stream_selection()`
  - `_handle_stream_states()` (state-machine step)
  - `_handle_msgs()` (consume RX)
  - `esp3dGcodeHandler.handle()` (target periodic processing)

The state machine for file streaming (`fs_stream` / `sd_stream`) advances roughly like:

- `start`
- `ready_to_read_cursor`
- `read_cursor` -> `send_gcode_command` (prepare + send one line)
- optionally `wait_for_ack`
- back to `read_cursor` for the next line

### Throughput limiting behavior

Because the task loop calls `handle()` at a fixed cadence and the scheduler performs one step per `handle()` call, the maximum send rate is bounded by “one scheduler step per tick”.

Additionally, the `read_cursor` path:

- updates progress/duration strings (with `std::to_string` and precision formatting)
- may update TFT values depending on intervals
- manipulates stream cursor state and performs command normalization

## Product model — when host streaming matters

### Unified command routing (invariant)

All CNC commands go through `gcodeHostService.process()`. The **only** bypass of stream / ACK management is **`ESP3DMessagePriority::high`** (`_forwardUrgent`) — emergency and urgent realtime (`!`, `~`, `0x18`, `0x85`, …). This separation must remain when unified `ok` + buffer flow control is added.

Normal-priority traffic — including `$SD/Run`, `$F=`, `$J=`, `G-code`, and polling `?` — is queued and sequenced by the host (`single_command` or file stream).

### Default: firmware SD execution (FluidNC / grblHAL)

Job and macro launch uses **one normal-priority command through `gcode_host`**; the target firmware then reads the file from **its** SD:

- FluidNC: `$SD/Run=<path>`
- grblHAL: `$F=<path>`

The pendant does not stream the file content. Benefits: no UART throughput ceiling for long jobs, lower CPU/RAM, CNC handles pause/feed during SD execution.

### Future: host streaming use cases (next SKU priority)

**Next product:** TFT + **pure GRBL without SD** — see [`grbl_no_sd_preparation.md`](../roadmap/grbl_no_sd_preparation.md).

Host streaming (`fs_stream` / `sd_stream`, `[ESP700]`, `multiple_commands`) is planned for:

- **pure grbl** (no firmware-side SD run command) — **primary next step**
- **grblHAL without SD**
- **local macros** or **multiline command batches** generated or stored on the pendant

**Transport:** serial, USB serial, or Bluetooth only — not WiFi on the default pendant SKU. WiFi serves monitoring/control (HTTP / WebUI). Socket-client CNC over WiFi is a separate configuration; host file streaming optimization does not target that path today (policy may change).

**3D printers** (Marlin-style planner feeding, checksummed lines): out of scope for now.

### Implication for optimization priority

- **Low urgency** for FluidNC/grblHAL SD jobs — already on Strategy B (firmware SD run).
- **Medium urgency** for scripts, single commands, and future grbl-without-SD targets.
- Host scheduler work (tick cadence, in-flight window, hot-path CPU) should be driven by **measured** needs on serial/USB/BT transports, not by the current PiBot UI job path.

## What “efficient streaming” should mean

An implementation should achieve three properties:

1. Sustained throughput:
   - the host must keep the target’s planner/input fed without long gaps
   - gaps should be bounded by a small fraction of the CNC/3D planner refill time

2. Correctness:
   - ordering must hold
   - pause/resume/abort must be deterministic
   - error handling must not cascade into infinite retries

3. Bounded memory:
   - no unbounded buffering
   - prefer fixed-size buffers and predictable allocations

## Proposed target-aware streaming strategies

### Strategy A: Unified flow control (`ok` + planner buffer) — implemented

**This is the model for all platforms when host streaming is active.** Implemented in `target/cnc/modules/gcode_host/esp3d_gcode_host_flow.cpp`, wired in the core host:

1. **`pending_ok` credit** — lines sent minus `ok`/`error:` received (`getStreamMaxInFlight()` caps the window at 4).
2. **Planner gate** — `buffer_blocks` from latest `|Bf:|` (cached as integers in the handler); no send when free blocks ≤ 5 (same threshold as jog).
3. **RX window (character counting)** — local ring of in-flight wire lengths; no send when `inflight_bytes + line_len + 1 > getStreamRxBufferSize()` (grblHAL 1024, FluidNC 256, pure GRBL will be 128). Hard cap, independent of `|Bf:|` freshness.
4. **RX snapshot gate** — `line_len + 1` must also fit in the last reported `|Bf:` bytes value (inactive until first report).

Send while all gates allow (`gcodeHostFlowCanSendLine`); enter `wait_for_ack` only when `pending_ok` reaches the cap (or for `single_command`). `error:` is handled as the negative ack of one line and stops the current + main stream (`command_rejected`), recovery is user-driven.

This gives coherent throughput on GRBL (ok-heavy), FluidNC, and grblHAL without per-platform state machines in the UI.

### Strategy B: Delegate SD execution to firmware (current PiBot default)

FluidNC (`$SD/Run=`) and grblHAL (`$F=`) execute jobs from the **target SD**. This is the **preferred** path whenever the CNC has its own card — not a fallback.

Host-side file streaming is unnecessary for those workloads and should not drive optimization priority today.

### Strategy C: Hybrid: host reads file, firmware executes buffered chunks

If firmware supports a “batch” mechanism (for example a chunk endpoint, or a “queue” command), the host can:

- read from pendant SD at high speed
- send chunks in bigger atomic groups
- keep per-line scheduling logic minimal

This requires target-specific extension of `esp3d_gcode_handler_service` (new commands / parsing rules).

## Bottlenecks to measure (before code changes)

To avoid refactoring in the dark, measure these metrics:

- Host send cadence:
  - time delta between consecutive UART/TCP writes from `gcode_host`
  - effective lines/second sent during a steady job
- RX processing latency:
  - time between receiving a firmware “ok” and updating host state
- In-flight pressure:
  - queue depth growth in `esp3dCommands` / TX path (if measurable)
- CPU hot path time:
  - time spent inside `read_cursor` and progress formatting

## Task priorities and scheduling (board-specific reality)

On PiBot v1.0, `ESP3DGCodeHostService` runs as a pinned FreeRTOS task on core 1 with a high priority:

- `ESP3D_GCODE_HOST_TASK_PRIORITY` = 14
- `ESP3D_GCODE_HOST_TASK_CORE` = 1

This is defined in `boards/pibot_pendant_v1_0/components/bsp/tasks_def.h`.

Scheduling implication:

- The gcode host task should not be starved by LVGL (core 1) only, but it can still lose CPU time due to long critical sections inside the host hot path (string formatting, progress updates, per-line normalization).
- If we implement an in-flight window, we must ensure the new “send loop” remains time-bounded (send multiple commands per tick, but for a short duration) so we do not starve RX parsing or pause/abort handling.

Instrumentation should log with timestamps but must be gated (debug-only) to avoid worsening performance.

## Feasibility discussion: can we stream fast enough for CNC laser and 3D at speed?

### CNC laser

- A streaming pipeline that keeps “in-flight” commands above the CNC planner’s minimum refill threshold is the typical approach.
- If the firmware supports internal queuing, host in-flight windowing is usually sufficient.
- If firmware forces strict per-line acknowledgement, then performance depends on:
  - ACK latency
  - whether `ok` is emitted per planner consumption vs per line receipt
  - ability to pipeline multiple lines safely

Given the current scheduler “one step per handle tick”, a single immediate improvement is likely to be raising the scheduler’s ability to send more than one line per iteration or reducing the tick delay budget.

### 3D printing at high speed (“blobs”)

“Blobs” typically mean the motion planner is not continuously fed (or the command stream gets “lumpy” due to retransmits / stalls / late flow control).

Host ping-pong behavior (or progress/UI overhead that steals CPU time) can create those stalls even if ACK semantics are mostly correct.

The implementation must ensure:

- sustained send throughput
- predictable handling of `ok` timing
- resend/error recovery that does not introduce long idle periods

For targets where line numbering + checksum is required, the “in-flight window” must preserve the ability to map acknowledgements back to the correct line sequence.

## Execution plan (what to implement next, in order)

1. **Strategy B** remains default for FluidNC/grblHAL **SD jobs** (`$SD/Run` / `$F=`).

2. **Host scheduler prep** (done): RX before states, multi-step per tick, progress off hot path.

2b. **Core + flow split** (done): `main/modules/gcode_host/` + `target/cnc/modules/gcode_host/` — see [`gcode_host_architecture.md`](../architecture/gcode_host_architecture.md). CNC tested on final layout; 3D adds its flow file only.

3. **Unified flow control** in handler cache + `gcodeHostFlow*` (CNC done):
   - `canAcceptStreamLine(size_t line_len)` — combines `pending_ok`, `buffer_blocks`, `buffer_bytes`
   - `onStreamLineSent()` / `onStreamAck()` — maintain credit (or host-owned with handler thresholds)
   - `hasAck()` → true for all non-realtime lines on GRBL; FluidNC/grblHAL align when host streaming enabled
   - Reuse planner threshold from jog (`ESP3D_PLANNER_BUFFER_SIZE_THRESHOLD` or per-target NVS)

4. **Host `gcode_host` integration**:
   - Replace `_awaitingAck` with `pending_ok` + call `canAcceptStreamLine()` in `read_cursor` / `send_gcode_command`
   - Keep `wait_for_ack` when at in-flight cap, not only on boolean ack flag

5. **GRBL target handler** (next SKU) — see [`grbl_no_sd_preparation.md`](../roadmap/grbl_no_sd_preparation.md).

6. **Back-port unified model to FluidNC / grblHAL** host streams (`[ESP700]`, local macros) so one code path serves all targets.

7. **Instrumentation** (debug-only) — lines/s, pending_ok, buffer_blocks at send time.

8. **3D / Marlin** — deferred.

## Open questions (must be answered with data)

Answer on **grbl or grblHAL-no-SD over serial/USB/BT**, not on FluidNC SD jobs (those bypass the host).

1. Does the target accept multiple G-code lines without waiting for per-line `ok`? What is the safe in-flight count before UART/parser overflow?
2. How much CPU time is spent in `read_cursor` progress formatting per line during a steady stream?
3. For local macros / `multiple_commands`, is current ~33 lines/s (3 state steps × 10 ms tick) sufficient, or is batching required?
4. Should `[ESP700]` / WebUI file streaming remain supported on WiFi for remote maintenance, or be restricted to wired transports only?


# Input overflow (memory saturation): post-mortem, mitigation and audit

Status: **draft for review**, written 2026-10-20, updated 2026-10-21. §2-§7
describe the first mitigation as audited. The audit recommendations approved
on 2026-10-21 are implemented (see §9). Everything builds (8mb_wifi_fluidnc
dev, 8mb_serial_fluidnc, 4mb_bt_serial_fluidnc, 4mb_bt_ble_fluidnc) but is
**not yet hardware-tested**.

Related: [esp32_memory_constraints.md](../guides/esp32_memory_constraints.md)
§3 (as-built description of the guard), [gcode_host_streaming_flow.md](../architecture/gcode_host_streaming_flow.md)
(host state machine and flow control).

---

## 1. Summary

Pasting a large text into the serial console (a stress test simulating an
external device flooding the pendant) **rebooted the pendant**. Successive
fixes removed the crash, but then left the pendant **alive and unusable**:
no command reached the CNC any more, and the Restart button did not recover
it.

The root cause is structural: every queue on the input path is bounded on its
own, in **payload bytes only**, but nothing bounds their **sum, overhead
included**, against the heap actually free (~17-20 KB with WiFi, ~10 KB
with Bluetooth). A flood fills all queues at once and exhausts the heap.
With no C++ exception emergency pool, the first failed `std::string` / `new`
ends in `std::terminate`, even inside a `try/catch`.

The mitigation now in place has four parts:

1. **Admission at the transport entry**, before any allocation.
2. **Full purge** of the gcode host when an overflow is detected.
3. **Visible error state** (local message + ERROR icon), latched.
4. **Manual recovery** through the Restart button, which resynchronizes the
   host and the controller.

The audit (§6) finds the approach sound as a **last-resort safety net**, but
identifies false positives with heavy consequences (job purged), silent loss
paths that are not detected, and one machine-safety decision left open.

---

## 2. Timeline (2026-10-20)

| # | Observation | Diagnosis | Change |
|---|-------------|-----------|--------|
| 1 | Paste in the serial terminal → reboot, `Reset reason: PANIC` | Decoded backtrace: uncaught `std::bad_alloc` from `std::string cmd = str_trim(command)` in `ESP3DGCodeHostService::addStream()` (host task) → `abort()` | `try/catch` around the copy; the command is dropped and logged |
| 2 | Still reboots | The `catch` logs with `esp3d_log_e` → the error log hook pushes into the system message history (allocation) → `__cxa_allocate_exception` fails → `std::terminate`. `CONFIG_COMPILER_CXX_EXCEPTIONS_EMG_POOL_SIZE=0`: under **total** exhaustion `try/catch` cannot work | Low-memory admission guard in `ESP3DClient::addRxData()`: refuse a new message below 6144 B free / 2048 B largest block |
| 3 | Still reboots; log shows `free=65 KB largest=63 KB` while every allocation fails | `MALLOC_CAP_INTERNAL` alone also counts 32-bit-only IRAM, which `malloc` cannot use: the guard never triggered | Measure with `MALLOC_CAP_INTERNAL \| MALLOC_CAP_8BIT` |
| 4 | No crash; task watchdog backtrace (IDLE core 0 starved 5 s), non-fatal | 2 `esp3d_log_e` per dropped line (~7 ms of UART each + hook allocation) | Serial client drop reports rate-limited (1 log/s with count) |
| 5 | No crash, but afterwards even `$H` does nothing | The guard also refused **CNC responses** (`pushMsgToRxQueue failed for: <Idle\|…>`) → an `ok` was lost → the host waited forever (status reports keep resetting its timeout since the S1 fix) → its queue never drained → heap stayed below the reserve → every new command refused | Guard exempts `origin == output client`; host drop log rate-limited |
| 6 | No crash; still no recovery, even after Restart in the firmware status screen | Restart only sent `0x18`. The controller discards its buffer on reset, so the line in flight is never acknowledged, and the host kept all its queues and kept waiting | Current mitigation (§4) |

Facts vs inferences: steps 1-5 are backed by decoded backtraces or log lines.
Step 6 is the user's report plus code reading (no log yet); the explanation is
strong but **not observed** in a log.

---

## 3. Root cause analysis

### 3.1 Where the memory goes during a flood

```mermaid
flowchart LR
    UART["UART driver ring<br/>1024 B static<br/>(allocated at install)"] --> SRX
    SRX["Serial client RX queue<br/>≤ 4096 B payload<br/>(2048 if not output)"] --> HRX
    HRX["Gcode host RX queue<br/>≤ 1024 B payload"] --> SCR
    SCR["Host scripts list<br/>≤ 50 entries<br/>1 stream per line"] --> CNC["CNC link<br/>(flow-controlled)"]
    LOG["Error log hook<br/>system message history<br/>(allocates per esp3d_log_e)"]
    SRX -. drop logs .-> LOG
    SCR -. "Script list is full" .-> LOG
```

Each line costs **two heap allocations per stage** (struct + data copy), plus
container nodes and allocator headers. **None of that overhead is counted** by
the queue limits, which count payload bytes only.

Order-of-magnitude estimate (to be measured, §7 H1). The estimate uses 50-100
byte pasted lines and ~8-16 B of allocator header per block:

| Stage | Bound | Estimated heap at saturation |
|-------|-------|------------------------------|
| Serial client RX | 4096 B payload ≈ 80 short lines × (24 B `ESP3DMessage` + 2 headers + deque slot + data) | ≈ 8-9 KB |
| Host RX | 1024 B payload | ≈ 2 KB |
| Host scripts | 50 × (`ESP3DGcodeStream` ~64 B + list node + 2 headers + line copy) | ≈ 8-9 KB |
| **Total** | | **≈ 18-20 KB**, i.e. the **whole** free heap in WiFi mode, twice the free heap in BT mode |

The flood does not need to be large. A few KB of short lines are enough,
because the per-line overhead dominates.

### 3.2 Why it crashed instead of degrading

- **No exception emergency pool** (`EMG_POOL_SIZE=0`). `bad_alloc` itself
  needs a heap allocation, so under total exhaustion any throwing allocation
  is fatal, whatever the `try/catch`.
- **Logging allocates.** `esp3d_log_e` feeds the system message history
  (`std::deque` + `std::string`). Reporting an allocation failure triggers
  another one.
- **Misleading measurement.** `MALLOC_CAP_INTERNAL` reports IRAM that
  `malloc` cannot use. About 100 diagnostic logs still print this value
  (over-estimated). `files_screen` (3 targets × 2 sites) uses it for a
  protective decision (`MIN_FREE_HEAP_BYTES`): same bug, not fixed yet.

### 3.3 Why it stayed dead after the crash was fixed

- **Ack wait without an upper bound.** Since the S1 fix, status reports
  `<…>` reset the host timeout, so that `$H` does not time out. Side effect:
  a lost `ok` is now waited for **forever**.
- **Soft reset does not resynchronize the host.** The controller drops its
  RX buffer and planner on `0x18`, but the host kept its queues, its current
  stream and its flow-control credits.

---

## 4. Mitigation in place (as built)

### 4.1 Components

| Part | Where | What |
|------|-------|------|
| Entry admission | `ESP3DClient::rxAdmit()` (`main/core/esp3d_client.cpp`), called first in the `pushMsgToRxQueue()` of the 8 transports (serial, USB serial, socket client, websocket client, BT serial, BT BLE, telnet server, websocket server) | Decides on the raw line, **before any allocation**. A refused line returns `true` (dropped on purpose, no error log) |
| CNC link policy | same | Always read (connection kept). Below the reserve, only **vital lines** are processed: `ok`, `error…`, `ALARM:`, `Grbl…` banner. Other lines are skipped |
| Other inputs policy | same | Refused below the reserve; the first refusal **closes the input** (`esp3d_rx_input_closed()`) |
| Safety net | `ESP3DClient::addRxData()` guard | Same reserve for messages created outside the transports (pendant UI, HTTP, Lua); CNC responses exempt |
| Overflow event | `esp3d_rx_overflow_take()` | Lock-free flag raised by every refusal, consumed by the host task |
| Full purge | `ESP3DGCodeHostService::_dropAll()` in `handle()` | Host RX queue, scripts, streams (job included), open file closed, flow state reset |
| Notification | same | Once per episode: local system message *"Input overflow: commands lost, all queues purged. Press Restart."* + `firmware_status` re-published |
| Error display | `FirmwareStatusComponent`, `firmware_status_screen` | ERROR icon / status forced while the input is closed |
| Late lines | `ESP3DGCodeHostService::process()` | While closed, lines already queued by a transport are dropped (except CNC responses and `system` origin) |
| Recovery | Restart (default action) of the firmware status screen | `gcodeHostService.resetAll()` (full purge, input reopened), then `0x18` + `?`. **Manual only** (user decision) |
| Thresholds | `ESP3D_RX_MIN_FREE_HEAP` 6144, `ESP3D_RX_MIN_LARGEST_BLOCK` 2048 | Measured with `MALLOC_CAP_INTERNAL \| MALLOC_CAP_8BIT` |

### 4.2 Admission decision

```mermaid
flowchart TD
    A[Raw line received by a transport] --> B{origin == output client?<br/>CNC link}
    B -- yes --> C{Heap below reserve?}
    C -- no --> OK[Admit: allocate + queue]
    C -- yes --> D{Vital line?<br/>ok / error / ALARM: / Grbl}
    D -- yes --> OK
    D -- no --> SKIP[Skip silently<br/>rate-limited warning]
    B -- no --> E{Input closed?}
    E -- yes --> DROP[Drop<br/>rate-limited warning]
    E -- no --> F{Heap below reserve?}
    F -- no --> OK
    F -- yes --> G[Drop + raise overflow flag<br/>+ close input]
```

### 4.3 Episode lifecycle

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Saturated: refusal below reserve<br/>(overflow flag + input closed)
    Saturated --> Purged: host task consumes flag<br/>_dropAll() + message + ERROR
    Purged --> Purged: further refusals<br/>(purge again, no new message)
    Purged --> Normal: user presses Restart<br/>resetAll() + 0x18 + ?
    note right of Purged
        CNC link alive (acks/alarms always processed)
        Console / telnet / WebUI input refused
        Pendant UI (system origin) still accepted
    end note
```

### 4.4 Restart sequence

```mermaid
sequenceDiagram
    participant U as User
    participant FS as Firmware status screen (LVGL)
    participant H as Gcode host
    participant C as CNC
    U->>FS: Restart
    FS->>H: resetAll()
    Note over H: _emergency_stopping, wait tick (≤ 50 ms)<br/>_dropAll(), reopen input, clear latch
    FS->>C: 0x18 (high priority, bypasses host queues)
    C-->>C: discard RX buffer + planner
    FS->>C: ?
    C-->>FS: <Idle|…> → real status replaces ERROR
```

---

## 5. Situations catalog

Coverage: ✅ covered · ⚠️ partially covered · ❌ not covered · ❓ to verify.

| # | Situation | Current behavior | Coverage |
|---|-----------|------------------|----------|
| S1 | Paste flood on the serial console (WiFi CNC) | Entry refusal → purge → ERROR → Restart | ✅ (not hardware-tested yet) |
| S2 | Flood from telnet / WebSocket / WebUI terminal | Same path through `rxAdmit()` | ✅ (not tested) |
| S3 | Flood on the console while the CNC link is BT serial / BLE | Same path; BT heap baseline much lower (see S10) | ⚠️ |
| S4 | CNC sends many lines under low memory (`$$` dump, verbose `[MSG:]`) | Non-vital lines skipped: incomplete `$$` list, lost `[PRB:]` (probe screen waits), lost `[GC:]` | ⚠️ |
| S5 | Flood **during a running SD job** | Job purged, `job_status` idle, but the controller still executes its buffered moves (RX buffer + planner), **spindle/coolant stay on** afterwards | ❌ machine-side action undecided |
| S6 | Moderate flood that never reaches the heap reserve but fills a queue: host RX (1024 B, `Cannot add msg to client queue`) or scripts (50, `Script list is full`) | Lines **silently lost**, following lines still forwarded to the CNC. No purge, no notification. `Script list is full` also logs `esp3d_log_e` per line (allocates) | ❌ |
| S7 | UART driver ring (1024 B) overflows if the serial task stalls (~90 ms at 115200 baud) | Bytes lost **inside** lines: truncated or merged lines can be forwarded to the CNC as valid G-code. UART overflow events are not checked | ❌ ❓ |
| S8 | Transient heap dip caused by another subsystem (HTTP page load, TLS, WiFi scan) when a single remote line arrives | Treated as an overflow: **full purge, job included**, input closed until Restart | ❌ false positive |
| S9 | Pendant UI command (`system` origin, e.g. handwheel `$J`, `$H`) refused by the `addRxData()` guard | `rxHeapReserveReached()` raises the overflow flag and **closes the input** for any non-output origin → full purge + ERROR, triggered by the pendant itself | ❌ probably unintended |
| S10 | BT mode baseline: ~10 KB free; largest block may be < 2 KB under normal fragmentation | If the baseline is already below 2048 B largest, the guard trips on the **first** console or UI command → permanent overflow loop | ❓ **blocker, measure on BT hardware** |
| S11 | Slow leak (not a flood) reaching the reserve | Reported as "Input overflow", misleading diagnosis; free/largest not shown in the message | ⚠️ |
| S12 | Overflow while the CNC is disconnected | `handle()` returns early (`canSendData()` false): purge and message are deferred until connection; input already closed; icon not updated until a status update | ⚠️ minor |
| S13 | **Stray acks after the purge.** The controller still holds lines of the purged stream; their `ok` / `error:` arrive after the flow reset | They release credits of **new** commands (pendant UI before Restart): in-flight bytes under-counted → possible controller RX overrun; an `error:` attributed to the wrong command | ⚠️ fixed only once Restart is pressed |
| S14 | Restart pressed while the machine is actually moving (status forced to ERROR) | `0x18` during motion → controller alarm, position lost (re-homing needed) | ⚠️ acceptable: explicit user action, but the UI hides the real state |
| S15 | Remote operator (WebUI / telnet) after an overflow | Cannot recover remotely: input closed until someone presses Restart on the pendant | ⚠️ by design, to confirm |
| S16 | Remote **realtime safety bytes** (`!` feed hold, `0x18`, `0x85`) while the input is closed | Dropped like any other line | ⚠️ to decide |
| S17 | Notification allocation (`std::string` + deque) right after the purge | Purge frees memory first, so normally fine. If the memory is held elsewhere (not by the input pipeline), allocation can still fail → terminate | ⚠️ low probability |
| S18 | `resetAll()` from LVGL while a host tick lasts > 50 ms | Purges anyway (pre-existing pattern of all purge functions) | ⚠️ low probability |
| S19 | Boot-time reboots reported earlier (2-3, no trace) | Possibly the same exhaustion (boot traffic) | ❓ `Reset reason` now logged |
| S20 | Handwheel jog in progress at overflow | Queued `$J` purged; the controller finishes buffered jog lines | ✅ acceptable |

---

## 6. Review of the approach

### 6.1 Pros

- **No crash path left on the input side**: the refusal path allocates
  nothing (flag + rate-limited warning).
- **Decision at the earliest point**: one function, 8 call sites, applied on
  the raw line before `newMsg()`.
- **CNC link never cut**: acks and alarms always processed, so the host can
  stay in sync and safety messages are not lost.
- **Clear, visible recovery**: error message, ERROR icon, one button. The
  same action (Restart) also resynchronizes host and controller after any
  soft reset, which fixes the general "lost `ok` after reset" problem (§3.3).
- **Conservative by construction**: once commands are lost, nothing
  incomplete is forwarded until a human acknowledges.

### 6.2 Cons

- **The trigger is "heap below reserve", not "input lost".** Any heap dip
  causes a full purge, whatever its cause (S8, S9, S10, S11), with a heavy
  consequence (running job purged). Conversely, real losses that happen
  above the reserve are not detected at all (S6, S7).
- **The job purge is not paired with a machine-side action** (S5): the
  pendant forgets the job while the machine keeps running briefly, with
  spindle on.
- **Empirical thresholds.** 6144 / 2048 B were chosen from WiFi
  measurements. They are not derived from a budget and not validated for BT.
- **Heuristic whitelist** of vital CNC lines (prefix match, target-agnostic):
  correct for grbl / grblHAL / FluidNC acks and alarms, but it loses
  response data that some screens wait for (S4).
- **Stray acks** between the purge and Restart (S13).
- **Recovery is local only** (S15) and remote realtime commands are ignored
  while closed (S16).

### 6.3 Is it the right approach?

As a **last-resort safety net**, yes. "Never crash, drop, tell the user,
recover explicitly" is the correct behavior once memory is truly exhausted,
and the entry-point placement is the right one.

As the **primary** protection, no. It reacts to a symptom (low heap) instead
of the cause (unbounded total input pipeline), which explains both the false
positives and the undetected losses. The alternatives below address the
cause.

### 6.4 Other approaches

| Id | Approach | Pros | Cons |
|----|----------|------|------|
| A | **Global input budget.** Account bytes **and** per-message overhead across all input queues (one counter, incremented at admission, decremented at free); admit while under budget | Deterministic, independent of other subsystems' transient heap use (removes S8); a full budget is an exact "loss" signal (catches S6) | Touches every free path of queued messages; the budget must be sized per configuration (BT) |
| B | **Backpressure instead of drop** for TCP inputs (telnet, WS): stop reading the socket when the pipeline is full | No loss for remote clients; TCP throttles the sender | lwIP keeps unread data (bounded by the TCP window, still heap); not possible on UART without RTS/CTS |
| C | **Static pools** for input messages and host scripts (e.g. 32 × 128 B) | No heap use at all on the input path: fragmentation-proof, no exhaustion possible | Permanent static DRAM cost (~4-8 KB) on a board where DRAM is the scarcest resource |
| D | **Two-level reaction**: a single refusal = drop that line + warning; an overflow = N refusals within T ms, or any refusal while a multi-line input is in progress → purge + latch | Removes most false positives (S8, S9) with little code | Needs tuning; a single lost line in a G-code sequence is still a lost line (so it must at least be notified) |
| E | **Enable the C++ exception emergency pool** (`EMG_POOL_SIZE` ≈ 1-2 KB) | `try/catch` works again under total exhaustion: defense in depth for every `std::string` site | Permanent DRAM cost; does not prevent exhaustion, only makes it survivable where caught |
| F | **Unify loss detection.** Raise the same overflow event on host RX full, scripts full, UART overflow events (`UART_FIFO_OVF` / `UART_BUFFER_FULL`) | Covers S6 and S7 with the existing purge/notify/Restart flow | Must make sure each site is allocation-free |
| G | **Machine-side action on overflow during a job**: send feed hold `!` automatically (position kept), or soft reset `0x18` (stops spindle, position lost) | Closes the S5 safety gap | Behavior choice belongs to the user; hold keeps the spindle running on grbl unless parking is configured |
| H | **Per-transport line-rate limiter** (token bucket, e.g. console ≤ N lines/s) | Cheap, prevents a flood from ever reaching memory pressure | Arbitrary rate; a legitimate fast sender (G-code streamed over telnet) would be throttled |
| I | **Do not forward console input to the CNC while a job runs** | Removes the job-purge risk from the most common flood source | Policy change; user stated that console forwarding is allowed by design |

### 6.5 Recommendation (no code change yet)

By priority. Each item needs a user decision before coding:

1. **Measure S10 on BT hardware** (blocker): log free / largest
   (`MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT`) at idle, during a job, and
   during handwheel jog. If largest < 2048 B at baseline, the thresholds
   must change before the mitigation can ship in BT variants.
2. **Do not latch on `system`-origin refusals** (S9). Drop the command and
   warn; only transport refusals start an overflow episode.
3. **Two-level reaction (D)** to stop transient dips (S8) from purging a
   running job.
4. **Unify loss detection (F)**: queue-full sites and UART overflow events
   raise the same event (S6, S7). Replace the per-line `esp3d_log_e` of
   `Script list is full` with a rate-limited warning.
5. **Decide the machine-side action (G)** on an overflow during a job (S5),
   and whether the purge should also block pendant normal-priority sends
   until Restart (S13).
6. **Decide on S16**: admit single-byte realtime safety commands even while
   the input is closed (they cost one tiny message).
7. **Long term**: global budget (A) or static pools (C); optionally the
   emergency pool (E) as defense in depth.

---

## 7. Hypotheses to consolidate

| Id | Hypothesis | Status | How to confirm |
|----|------------|--------|----------------|
| H1 | Exhaustion comes from the **sum** of bounded input queues, overhead included (§3.1 estimate ≈ 18-20 KB) | Inferred (consistent with the free heap and the logs) | During a paste test, log once per second: free / largest (8BIT), serial RX bytes + count, host RX bytes + count, scripts count. Expected: scripts reaches 50 and serial RX nears 4096 when free reaches ~6 KB |
| H2 | `bad_alloc` → `std::terminate` because `EMG_POOL_SIZE=0` | **Confirmed** (decoded backtrace, crash #2) | — |
| H3 | `MALLOC_CAP_INTERNAL` over-estimates usable heap | **Confirmed** (65 KB reported while allocations failed) | — |
| H4 | The dead state after the flood = lost `ok` + unbounded wait | **Confirmed** for step 5 (log `pushMsgToRxQueue failed for: <Idle\|…>`) | — |
| H5 | Restart did not recover because the host was never reset | Strong inference (user report + code) | Hardware test of the current build: after Restart, `$H` must work |
| H6 | 6144 / 2048 thresholds are adequate | WiFi: plausible; BT: **unknown** | S10 measurement |
| H7 | Earlier unexplained boot reboots share the same cause | Unverified | Read `Reset reason` (boot log / `[ESP420]` dev section) at the next occurrence |
| H8 | No periodic normal-priority polling exists that could trigger S9 on its own | FluidNC: `$G` / `$report_inches` are one-shot at startup; status uses auto-report or realtime `?` (high priority, bypasses the guard). grbl / grblHAL: same pattern seen, not exhaustively checked | Grep each target's `handle()` for periodic `ESP3DCommandType::normal` sends |

---

## 8. Test plan for the current build

1. **S1 paste test, WiFi FluidNC.** Expected: no reboot; one *Input
   overflow* message; ERROR icon; console input ignored; Restart → status
   back to Idle; `$H` works.
2. **Same test during a short SD job.** Observe what the machine does after
   the purge (S5 input for decision G).
3. **Same test from telnet** (S2).
4. **BT variant:** baseline heap measurement (S10) **before** any flood test.
5. **Idle soak (30 min)** with WebUI page reloads while sending occasional
   console commands: no spurious overflow expected (S8).

---

## 9. Follow-up implemented (2026-10-21)

User decisions: feed hold on an overflow during a job; pendant normal
commands blocked until Restart; realtime safety commands admitted while the
input is closed; reset of the saturated state manual only (Restart).

| Audit item | Change | Situations |
|------------|--------|------------|
| 2 | `addRxData()` guard only drops (no flag, no input closure) | S9 ✅ |
| 3 | Two-level reaction in `rxAdmit()`: isolated refusal = drop; refusal within 500 ms of another admitted input line, or 3 refusals in 1 s = overflow | S8 ✅ (to validate with the soak test) |
| 4 | `esp3d_rx_overflow_raise()` on host RX queue full and scripts list full; `esp3d_rx_line_lost(origin)` at the 27 loss points of the 8 transports (queue full, oldest message evicted, allocation failure). `Script list is full` is now a rate-limited warning | S6 ✅ |
| 5 (G) | Feed hold `!` sent after the purge when a job was running (not paused) | S5 ✅ |
| 5 (S13) | While the input is closed, the host drops every non-realtime command that is not a CNC response, pendant commands included | S13 ✅ |
| 6 | `esp3d_rx_is_safety_realtime()`: `!` `~` `?` `0x18` `0x85` alone on a line pass `rxAdmit()` and the host while closed (heap permitting) | S16 ✅ |
| S11 | Notification carries free / largest heap after the purge | S11 ✅ |
| 1 | `[ESP420]` dev line `dbg:heap_8bit free/largest/min` for the BT baseline measurement | S10 ❓ measurement pending |

Still open:

- **S7** (UART driver ring overflow): not addressed. Detecting it needs the
  UART event queue (`UART_FIFO_OVF` / `UART_BUFFER_FULL`), which the serial
  client does not install today.
- **New finding, CNC responses evicted in BT mode.** BT serial / BT BLE (and
  USB serial when it is the CNC link) evict the **oldest** RX message when
  their queue is full. When that transport is the CNC link, an evicted `ok`
  leaves the host waiting forever, the same dead state as timeline step 5.
  `esp3d_rx_line_lost()` deliberately ignores the CNC link, so this is not
  covered.
- **S4, S12, S14, S15, S17, S18**: unchanged (accepted or low probability).
- **Item 7** (global budget / static pools / emergency pool): long term.

---

## 10. Code review after resync (2026-10-24)

All mitigation hooks are still in place after the 2026-10-22/23 updates
(rxAdmit in the 8 transports, 27 loss points, host purge / feed hold /
notification / latch, Restart `resetAll()`). Two of those updates help the
recovery flow:

- an unexpected `ok` no longer ends a single command that was not sent yet
  (`_parseResponse()`, fixed 2026-10-23): stray acks after a purge are now
  harmless;
- the welcome banner replays the startup sequence
  (`resetStartupCommandsSent()`), so a Restart restores `$Report/Interval`
  and the homing queries.

Findings, most severe first:

| # | Severity | Finding | Proposal |
|---|----------|---------|----------|
| R1 | High | **Only the Restart button resynchronizes the host after a soft reset.** The status screen STOP (`abort()` + `0x18`), the ALARM secondary reset, the change-tool reset, a `0x18` from a remote client (admitted while the input is closed) and a controller reboot all leave the host state as is. A single command in `wait_for_ack` (e.g. `$H`) then waits forever: status reports keep its timeout alive. Worse, after a controller reboot during a job the host keeps streaming the job into a reset controller; with homing disabled the job resumes from the middle of the file at a wrong position | Cause-based resync: when the welcome banner arrives (new controller session, whatever triggered it), the host drops its in-flight state (flow reset, current command, job aborted with an error). The Restart `resetAll()` stays for the overflow latch |
| R2 | Medium | Under the reserve, CNC status reports `<…>` are skipped. The `wait_for_ack` keepalive `?` and the flow-gate ping are answered by a status report, so if the heap stays low (leak, BT baseline) for 10 s the host declares a false link loss (`time_out`, `communication_lost`) | Add `<` to the vital CNC lines: status reports are the link liveness signal; each one is freed right after parsing |
| R3 | Medium | An isolated refused input line (two-level rule) is dropped with a warning log only: a console command typed during a low-memory period vanishes with no feedback on the pendant | Rate-limited local system message (at most 1 per 10 s): "Low memory: command dropped" |
| R4 | Low | A controller banner received while the input is closed replays the startup commands, which the host drops (S13 rule) | Accepted: Restart sends `0x18`, the banner comes back and the replay then succeeds |
| R5 | Low | The overflow notification is English-only (other pendant messages are translated fr/es/it) | Translation label (next free ID) + .lng packs |
| R6 | Low | `window_start_ms` / `window_refusals` in `rxAdmit()` are plain statics written by several transport tasks | Benign race (a count can be off by one); accepted |

Still open from §9: S7 (UART driver ring overflow), CNC response eviction
when a BT / USB transport is the CNC link, S10 measurement.

### Test status

Nothing of §9 has been tested on hardware yet. Order:

1. BT variant built with `--dev`: `[ESP420]` `dbg:heap_8bit` at idle, during
   a job, during handwheel jog (S10, decides the thresholds for BT).
2. WiFi FluidNC paste test: one notification, ERROR icon, console ignored,
   `!` still accepted from the console, Restart → Idle, `$H` works.
3. Paste test during a short SD job: machine goes to Hold (feed hold), then
   Restart.
4. Single console command during a heap dip (WebUI page reloads): dropped
   without purge (S8).
5. R1 reproduction (after its fix): `$H` then STOP on the status screen; and
   controller reset button during a job.

---

## 11. Follow-up implemented (2026-10-24)

| Item | Change |
|------|--------|
| Critical alert screen (user design) | `ui_manager.registerScreen(type, screen, destructor)` stores each screen's `prepareForDestruction` (30 screens; `update_screen` has none and is never interrupted). Global transition signal `beginScreenTransition()` / `isScreenTransitionPending()` (set in `ESP3D_TRANSITION_START`, the 3 Pattern 3 `create()`, the firmware status component; cleared by `registerScreen()`; stale after 2 s). New value `critical_alert` (`"overflow:free=… largest=…"`). `criticalAlert` module (CNC display) opens a message box Error on top of the active screen, button = Recover (`resetAll()` + `0x18` + `?`), back to main. Waits while a transition is pending, during an update, or while a message box is open. The ERROR icon and the firmware status Restart remain as fallback |
| R1 | Welcome banner (fluidnc, grbl, grblHAL) → `requestControllerSessionReset()`; the host task applies it at the top of `handle()` and at the start of `sendStartupCommands()` (purge always before the startup replay): drops all host state, *Controller restarted: job aborted* if a job was running. Transport link (re)openings do not trigger it |
| R2 | Status reports `<…>` added to the vital CNC lines |
| R3 | Isolated drop → `esp3d_rx_isolated_drop_take()` → host posts *Low memory: command dropped* (warning, at most every 10 s) |
| R5 | Labels 116-119 (overflow title / message, command dropped, controller restarted) in fr / es / it / template; host notices use them (English fallback without display) |

Not tested on hardware. Test additions to §10:

- overflow while on the jog screen, a settings list, the keyboard, and with a
  message box open (alert must wait for it): the alert opens, Recover
  returns to main, `$H` works;
- R1: `$H` then STOP on the status screen (host must not stay blocked);
  controller reset button during a job (job aborted message, no further
  lines sent);
- R2: hold the heap below the reserve > 10 s (no false link loss).

### Serial variant paste test (CNC on UART0)

On the PiBot the serial variant has no console: UART0 **is** the CNC link
(`serial`, or `uart_ext` on the same UART, `UART_EXT_SAME_AS_SERIAL`), and
WiFi is off. Pasting into a PC terminal on UART0 therefore means **the PC
plays the controller**: the flood arrives from the output client, the case
the mitigation deliberately treats differently (the CNC link is never closed).

Expected behavior:

- no crash, no reboot, no task watchdog;
- **no** overflow alert and no input closure (by design);
- under the reserve, `Low memory: CNC lines skipped (acks kept)` warnings:
  pasted lines are refused before allocation, except vital ones;
- pasted lines that look vital are processed as controller output:
  `ok` / `error:` (flow credits, an `error:` can stop a stream), `<…>`
  (status, positions), `ALARM:` (alarm state), and a `Grbl … [FluidNC` line
  triggers a controller session reset (R1: host purge, startup replay);
- after the paste, reconnecting the real controller works without reboot.

Build: production (or `ESP3D_LOG_BACKEND_DEV 1`, SD card), never the serial
log backend - dev logs would be written on the CNC link.

---

## 12. Three distinct situations (2026-10-24)

User rule: memory saturation, local buffer overflow and link loss are three
different problems. They may share mechanisms, but they are classified and
notified separately, every one with a notice.

| Case | What | Reaction | Notice |
|------|------|----------|--------|
| A | General heap below the reserve: stability of the whole system at risk | Overflow episode (§4, §11): full purge, input closed, feed hold, critical alert, Recover | Critical alert + error message with heap figures |
| B | One queue full while the heap is fine: only that source's data | Localized purge of that origin's queued commands (`_purgeOrigin()`: RX/TX messages + scripts, now tagged with their origin); CNC link: flow reset + streams stopped (`ack_number`) | Non-blocking warning: *`<client>`: buffer full, lines lost (N)* / *CNC responses lost: stream stopped* |
| C | Link loss / corruption (cable, network, noise) | Existing connection management | Existing connection notices |

Code changes:

- `esp3d_rx_line_lost(origin)` classifies by the heap (A below the reserve,
  else B) and applies to **every** client, the CNC link included: this
  closes the open item "CNC responses evicted in BT mode" (now B on the CNC
  link: the host can no longer wait forever for a lost `ok`).
- Host RX queue full and scripts list full use the same classification
  (pendant commands during a heap dip: dropped only, S9).
- CNC link hard floor (3072 / 1024 B, to confirm with the S10 measurement):
  below it even vital lines are refused and raise A.
- `ESP3DGcodeStream::origin` (propagated from the message by
  `addStream(..., origin)`, default `no_client`), `purgeByOrigin()` now also
  purges queued scripts of that origin.
- Labels 120 / 121. Translated labels carry no format specifier: the format
  is fixed in the code, so a language pack can never alter it.

Tests to add: a fast telnet / WebSocket sender while the heap is fine (B:
notice, only that source purged, SD job continues); a BT CNC flooding
responses (B on the CNC link: stream stopped, notice, no freeze).

## 13. S7 implemented (2026-10-31)

`ESP3DSerialClient` (serial and uart_ext) installs the UART driver with an
event queue (20 events) and `checkUartOverflow()` drains it at the top of
every `readSerial()`. Overflow = an `UART_FIFO_OVF` / `UART_BUFFER_FULL`
event, or, when the event queue was saturated (the driver then drops the
overflow events too), an RX ring found full. Reaction: `uart_flush_input()`,
current line dropped, bytes dropped up to the next end char (the broken
line), `esp3d_rx_buffer_lost(origin)` (case B: on the CNC link, flow reset
and streams stopped). `reconnect()` resets the event queue: overflows during
a manual pause concern purged data. Same reaction on the USB CDC device
client (driver RX overrun, partial write on the CNC link). Built, not
hardware-tested (release_plan.md a14 test list).

## 14. S21: lines for the controller lost on the TX side (2026-10-31)

Found by the 2026-10-31 audit "are overflows handled on every client?". The
RX side was covered on every transport (admission + `esp3d_rx_line_lost()`;
USB-OTG, BT SPP, TCP and the BLE link layer are lossless below the client;
serial and USB CDC driver overruns handled since S7). The **TX side on the
CNC link was not**: a write error or a full TX queue dropped the line with a
log only, on BT serial (any error but `ESP_FAIL`), BLE (chunk write error),
socket client (`sendToSocket()` failure, e.g. EAGAIN timeout while the
connection survives), WebSocket client, USB-OTG (`tx_blocking()` failure) and
serial (TX stalled 500 ms). The controller never answers a line it did not
receive: the host could wait forever or miscount its credits.

Fix: `esp3d_tx_line_lost(client)` (allocation-free, any task) called at every
such point; it only acts when that client is the CNC output client
(monitoring copies keep their own drop policy). The host task consumes it
(`esp3d_cnc_tx_lost_take()`) with the same reaction as lost CNC responses
(`_cncResponsesLost()`: flow reset, streams stopped with an error) and its own
notice, label 122 *Lines to CNC not sent: stream stopped*. A real
disconnection stays connection management (case C); "not connected,
discarding" paths are not reported. Built, not hardware-tested; the
WebSocket client is not compiled by any variant (not build-checked).

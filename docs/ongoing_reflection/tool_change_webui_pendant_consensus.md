# Tool change — WebUI / pendant consensus

> **Status:** consensus being finalized (2026-11-14). Nothing below is validated on a real machine, on either side. The bench test list (§6) is the source of truth for the unknowns; the WebUI grblHAL mock is aligned on its results.
> **Scope:** grblHAL tool change (`T<n> M6`, `$341` modes, `$TPW`) and SET mode (`M61Q`), shared by the WebUI and the pendant. FluidNC: see §5.
> **Release:** pendant side is an a14 fix (wrong flow, not a new feature) — `docs/roadmap/release_plan.md`.
> **Pendant references:** `docs/ux_flows/grblhal/change_tool_screen.md`, `main/display/cnc/grblhal/screens/change_tool_screen.cpp`, `docs/ux_flows/README.md` (common flow rules), `docs/ux_flows/grblhal/grblHAL_pendant_connection_flow.md` (MPG token).
> **Tests:** `tests/grblhal_test_plan.md` §4.

Goal: one single flow on both sides. The WebUI behaves as a pendant; the two implementations must not diverge.

---

## 1. Common flow (grblHAL)

```
IDLE → MOVING_TO_CHANGE → (auto-ack) → WAITING_USER → (PROBING) → COMPLETING → SUCCESS / FAILED
```

- Common state names in both codes. WAITING_ACK remains a transient state name only (the ack is automatic, §3).
- **`$341` read before Start** (may also be read at panel open for display, but the value used is the one read at Start):
  - mode 4 (M6 ignored) → Start disabled with an explicit message;
  - modes 0 and 3 → `$TPW` button hidden;
  - modes 1 and 2 → `$TPW` shown, with a mode-specific guidance text:
    - mode 1 (probes at the current position): "Jog above the tool setter, then Probe";
    - mode 2 (probes @ G59.3, the firmware moves there itself): "Install the tool, then Probe".
- **Timeouts:** 60 s on MOVING_TO_CHANGE, PROBING and COMPLETING; none on WAITING_USER (human action). The COMPLETING timeout covers the automatic touch-off of mode 3. Timeout → FAILED → recovery rule (§2).
- **End of `$TPW`:** messages first (`[PRB:]` / `ALARM`, exact messages per bench test 2), state heuristic (leave Tool, then return to Tool) as fallback.
- Explicit terminal states SUCCESS / FAILED with a message.
- **Finish** button sending `~`; the status-bar cycle start stays usable in parallel.
- **Probing rule:** G38 only with the machine Idle (never during Tool); `$TPW` only during Tool, after the ack. The classic Probe panel is locked during the Tool state on both sides.
- **SET mode** (`M61Q<n>`) + optional G38 touch-off is kept: it is a work zero, not a TLO; it complements `$TPW`, it does not replace it. `G43.1` is not an alternative (it assumes a known length).

## 2. Cancel / recovery (common rule)

1. Send `0x18` (soft reset).
2. Wait for a stable state.
3. If ALARM: show it ("Unlock required, `$X`"); do **not** send `M61Q` blindly (G-code locked → error 9).
4. Once Idle: re-read `$G`; send `M61Q<previous>` **only if** the tool number actually changed.

The previous tool is read **at Start** (`$G` parser state), not at panel open: a job or the other UI may have changed it in between.

## 3. Ack and control — no ownership

- **No ownership.** Both UIs follow the firmware state, which is the single source of truth; either UI may act (`$TPW`, Finish). It does not matter who sent the M6 (panel, console, macro, job): opening the panel while the machine is in Tool resumes the flow, the same way on both sides. Reasons: FluidNC has no ownership either, and either UI may be closed in the meantime. A user acting on both UIs at the same time is not protected against.
- **Ack = infrastructure, not ownership.** Each UI auto-acks (`0xA3`, as ioSender) as soon as it sees the Tool state, whether or not its change tool panel is open, and re-acks after a reconnection if Tool is seen again. The only limit is the right to send:
  - grblHAL with the pendant in MPG mode: the WebUI has priority. While the pendant is PASSIVE (no MPG token) it sends nothing, the ack included, and its change tool screen is not reachable (commands disabled). When the pendant holds the token (ACTIVE), it acks.
  - Pendant as sole sender (standard mode, UART primary): the pendant acks.
  - A duplicate `0xA3` (both UIs acking) is expected to be harmless (bench test 5); if it is not, only the UI that has control acks.
- If bench test 1 shows that the ack starts a motion in `$341=3`, auto-ack becomes conditional on the mode, on both sides.
- **M6 from a streamed job:** acked automatically like any other M6, even with no change tool panel open. The pendant notifies the user (message / sound); the WebUI relies on its global ack + state-driven panel + status-bar cycle start (no automatic navigation, not the WebUI model). The job is never blocked as long as a UI with control is connected. CNC powered off or link lost: the job stays in Tool until a UI reconnects and acks — same on both sides.

## 4. Consensus (summary)

1. Flow: IDLE → MOVING_TO_CHANGE → (auto-ack) → WAITING_USER → (PROBING) → COMPLETING → SUCCESS / FAILED.
2. `$341` read before Start: 4 blocks CHANGE; 0 and 3 hide `$TPW`; 1 and 2 show `$TPW` with their guidance text.
3. Timeouts: 60 s on MOVING_TO_CHANGE, PROBING, COMPLETING; none on WAITING_USER.
4. Cancel: `0x18` → stable state → ALARM reported → `M61Q<previous>` only after re-reading `$G`, and only if needed.
5. Previous tool read at Start.
6. G38 only with the machine Idle; `$TPW` only in Tool after the ack.
7. No ownership: the firmware state drives both UIs. The ack is infrastructure: every UI allowed to send acks on seeing Tool.
8. M6 from a job: same flow, auto-acked.

## 5. FluidNC — compatibility (pendant only)

**This section concerns the pendant only.** FluidNC ships its own, different WebUI: the WebUI side of this consensus does not apply to FluidNC and cannot be used as a reference there. The pendant FluidNC flow only has to stay consistent with the pendant grblHAL flow (same skeleton, same rules where the firmware allows it).

The FluidNC flow keeps its own firmware steps but fits the same skeleton:

| Common rule | grblHAL | FluidNC |
|---|---|---|
| Start | `T<n> M6` | `M6T<n>` |
| "Is a tool change possible?" check before Start | `$341` (4 → blocked) | `$CD` (no `atc:` / `m6_macro:` → blocked, already done) |
| Ack | `0xA3`, automatic | none (no Tool state; `atc_manual` holds → `Hold`) |
| Tool length probe | `$TPW` (modes 1/2) or firmware (mode 3) | firmware (`atc_manual`), after `~` |
| Finish | `~` | `~` |
| States | MOVING_TO_CHANGE → WAITING_USER → (PROBING) → COMPLETING | MOVING_TO_CHANGE → WAITING_USER → PROBING (= COMPLETING: firmware probe after `~`) |
| Timeouts | 60 s MOVING / PROBING / COMPLETING, none WAITING_USER | same (already) |
| Previous tool read at Start | yes | yes (to check in code) |
| Ownership | none | none (already) |
| Cancel | `0x18` → stable state → `$G` → conditional `M61Q` | `!` + reset-before-resume, then `M61Q<previous>` immediately — **to check on the bench** whether the `M61Q` is accepted and whether the number had changed; align on the common rule if not |

Conclusion: compatible. The only FluidNC point to verify is the cancel/revert (FluidNC bench test F1, §6, pendant only).

## 6. Bench tests (one bench, results shared with both teams)

| # | Test | Decides |
|---|---|---|
| 1 | `$341=3`: does the ack alone trigger a motion, or only `~`? | §3 auto-ack |
| 2 | `$TPW` in modes 1 and 2: state sequence (Tool → Run → Tool?) and end messages (`[PRB:]`? `[TLO:]`?) | End-of-probe detection |
| 3 | `$TPW` in mode 0: reply | Hiding rule |
| 4 | `0x18` during MOVING_TO_CHANGE and during PROBING: resulting state, tool number in `$G` — and **when** the number changes (at `T<n>`, at M6, at the ack, at cycle start) | §2 cancel + conditional `M61Q` |
| 5 | Duplicate `0xA3`; ack from the pendant while PASSIVE (MPG) | §3 ack |
| 6 | Reference tool: how it is established (`$TLR`?), does it survive a reset | §1 guidance |
| 7 | `T<n> M6` in a streamed job: behaviour with no ack | §3 job |
| F1 | FluidNC (pendant only): cancel during MOVING and during PROBING: state, `M61Q<previous>` accepted?, tool number after recovery | §5 cancel |

The grblHAL behaviours stated here (probe on `~` in mode 3, ALARM after reset in motion, `$TLR`) are code readings, **not verified** — this is why they are in the test list.

## 7. Implementation status

**WebUI** (pending validation, not committed): full state machine with the three timeouts; cancel/recovery per §2; previous tool read at Start; `$341` read at panel open (to also re-read at Start, §1); Finish (`~`); SUCCESS / FAILED toasts; classic Probe panel locked during Tool; single ack via the global handler (BackgroundContainer). grblHAL mock: `$341` stored and reflected in `$$`; `$TPW` simulated Tool → Run (~2 s) → Tool then `[PRB:]`/`ok` or `ALARM:5`; reset in motion → ALARM; reset at rest → clears the alarm; `$X` unlocks. To realign on the bench results.

**Pendant** (a14 fix, coded 2026-11-14, built, not hardware-tested — `docs/ux_flows/grblhal/change_tool_screen.md`):
1. Auto-ack in the grblHAL handler on every entry into the Tool state, only when the pendant is allowed to send (MPG ACTIVE / sole sender); the user sees `Tool` in the status bar on every screen; manual Ack button removed.
2. `$341` read at each Start (single-setting query, 3 s): mode 4 blocks CHANGE, modes 0/3 hide `$TPW`, guidance for modes 1/2; unknown → `$TPW` offered.
3. Cancel/recovery per §2 (soft reset on Stop / timeout, Alarm reported, `$G` re-read, conditional `M61Q`). A change resumed from the Tool state (not started on the pendant) has no known previous tool: no revert.
4. Already compliant before: three timeouts, previous tool read at Start, Probe screen refused in Tool.
5. FluidNC: no change, unless bench test F1 shows the cancel/revert is wrong.

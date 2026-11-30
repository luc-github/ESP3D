# Sound customization — design draft

Status: **phases 1 and 2 implemented** (2b: SD kit, manifest rebuild, user docs) (engine, API, tone backend,
`sounds` blob, `/esp3dsound.ini` SD update, board overlay) — the as-built
reference is `docs/architecture/sound_system.md`, which supersedes §5–§7
below where they differ (as built: `notes = off` mutes since the ini parser
drops empty values, several `notes =` lines per event, 1640-byte partition
slot for 24 events). Remaining: phase 3 (audio backend).

## 1. Goals and constraints

- Every UI sound becomes user-customizable (notes, durations), stored in the
  `ui_resources` partition next to the theme palettes, updatable from SD
  (`/esp3dsound.ini`) like `/esp3dtheme.ini`.
- Each sound can be individually muted (0 notes). The global on/off setting
  (`esp3d_buzzer_on`) is kept.
- Hard per-sound limits (note count, total duration) are enforced **by the
  firmware**, not by the data: a bad ini or blob can never freeze the UI.
- **No sound may block the LVGL task.** Today `buzzer_bip()` calls
  `vTaskDelay(duration)` inside UI callbacks (ERROR/LOCK freeze the UI 200 ms).
- **No heap at play time.** Today `buzzer_play()` mallocs a tone copy and
  creates a 2 KB-stack task per melody, and refuses to play while another
  melody runs.
- **All sound code isolated in `main/modules/buzzer/`** behind a semantic API:
  callers say *what happened* (`error`, `back`, …), never *how it sounds*
  (frequency, duration, file). This is what makes a future MP3 backend
  transparent to the rest of the firmware.

## 2. Current inventory (to be preserved as defaults)

Defined as macros in `main/display/esp3d_ui.h`.

| Event | Current sound | Call sites | Usage |
|---|---|---|---|
| `selection` | 523 Hz / 50 ms | 101 | button press / validation |
| `forward` | 500 Hz / 20 ms | 18 | encoder step forward |
| `backward` | 600 Hz / 20 ms | 17 | encoder step backward |
| `active_item` | 600 Hz / 100 ms | 23 | value chosen in a list |
| `back` | 300 Hz / 50 ms | 31 | leave screen |
| `response_no` | 262 Hz / 100 ms | 8 | "No" / cancel in dialogs |
| `error` | 100 Hz / 200 ms | 44 | error (command refused, alarm, failure) |
| `lock` | 100 Hz / 200 ms | 11 | action blocked (lock, machine busy) |
| `wakeup` | C5 50, E5 50, G5 80 | 1 | screen wake-up |
| `success` | C5 100, E5 100, G5 200 | 1 | update finished |
| `startup` | 8 notes, ~1.3 s | 1 | splash screen |

`ESP3D_TICK_BEEP` (440 Hz / 15 ms) was originally the encoder click; it has
been superseded by `forward` / `backward` (one pitch per direction) and has no
call site left. It is **removed** in phase 1 (no event).

New default for `lock` (distinct from `error`): two short low notes,
`150:80, 0:40, 150:80` (200 ms total, same length as today).

New event `unlock` (user lock released; previously `response_no` or
`selection` depending on the screen): rising variant of `lock`,
`150:80, 0:40, 300:80`.

## 3. Architecture

```
 UI screens / components / commands
        │  ESP3D_*_BEEP / ESP3D_*_SOUND macros (unchanged names)
        ▼
 ┌────────────── main/modules/buzzer/ ─────────────────┐
 │ esp3d_sound.h      public API (events, enable, mute)│
 │ esp3d_sound.cpp    engine: priority, preemption,    │
 │                    sequencing, limits, definitions  │
 │ backend interface  ─┬─ tone backend (LEDC buzzer)   │
 │                     └─ mp3 backend (future)         │
 └─────────────────────────────────────────────────────┘
        │
 hardware/common/drivers/buzzer (LEDC, unchanged API)
```

### 3.1 Public API (`esp3d_sound.h`)

```cpp
enum class ESP3DSoundEvent : uint8_t {
  selection, forward, backward, active_item, back, response_no,
  error, lock, wakeup, success, startup, unlock,
  count
};

class ESP3DSound final {
 public:
  bool begin();                       // load definitions, init backend
  void end();
  bool enabled(bool fromSettings = false);
  void enable(bool enable = true, bool toSettings = false);
  void play(ESP3DSoundEvent event);   // non-blocking, any task, never fails loudly
  esp_err_t playTone(uint16_t freq_hz, uint16_t duration_ms); // [ESP250] raw tone
  void stop();
  uint32_t muteAndSave();             // replaces saveSoundStateAndDisable()
  uint32_t restoreMute();             // replaces restoreSoundState()
};
extern ESP3DSound esp3d_sound;
```

- `play()` returns `void`: a sound is best-effort feedback, no caller should
  branch on it.
- The macros in `esp3d_ui.h` keep their names (280 call sites untouched) and
  become **single statements**: `#define ESP3D_ERROR_BEEP esp3d_sound.play(ESP3DSoundEvent::error);`
  (today they expand to two statements — unsafe in a braceless `if`).
- `saveSoundStateAndDisable()` / `restoreSoundState()` (currently in
  `esp3d_ui.cpp`) move into the module; `ESP3D_SAVE_SOUND_STATE_AND_DISABLE`
  / `ESP3D_RESTORE_SOUND_STATE` keep their names.
- `Buzzer` / `esp3d_buzzer` are renamed or wrapped; external users today:
  `esp3d_x.cpp` (begin), `esp401.cpp` / `esp910.cpp` (begin), `esp250.cpp`
  (bip), `settings_screen.cpp` (enable toggle), `esp3d_ui.cpp` (mute stack).

### 3.2 Engine — no task, no queue, no heap (recommended)

Instead of a persistent task + queue, the engine is driven by **one static
one-shot `esp_timer`**:

1. `play(event)` takes a short mutex, applies the priority rule (§3.3), sets
   `current = &definitions[event]`, `index = 0`, starts note 0 via the backend
   (LEDC freq + duty, non-blocking), arms the timer for its duration.
2. Timer callback (runs in the existing `esp_timer` task): stops the note,
   advances `index`, starts the next note or ends the sequence. A 10 ms gap
   between notes is kept (same as today's play task).

Why rather than a dedicated task + queue (option validated earlier, same
intent):

- zero extra stack (a task costs ≥ 1.5–2 KB of static DRAM forever; this
  matters in BT mode);
- preemption is trivial (overwrite `current`), no queue draining;
- definitions are read in place (const, from the mmapped partition or the
  compiled defaults) — no copy.

The LEDC calls (`ledc_set_freq`, `ledc_set_duty`, `ledc_update_duty`) are
task-context safe; `esp_timer` callbacks run in task context
(`ESP_TIMER_TASK` dispatch), never in ISR.

If a future backend needs its own task (I2S MP3 decoding), that task belongs
to the backend, not to the engine.

Rules for the timer callback (it shares the `esp_timer` task — Core 0,
`CONFIG_ESP_TIMER_TASK_STACK_SIZE=2048` — with the LVGL tick timer of
`board_init.c`, so a slow callback delays `lv_tick` and every other timer):

- **no LVGL call**, ever (LVGL is not thread-safe and lives on Core 1);
- **no blocking**: no mutex wait, no `vTaskDelay`, no flash/SD access, no
  backend call that can block — engine state is protected by a `portMUX`
  spinlock held only around the few state fields, LEDC calls are made
  outside it;
- **no `esp3d_log`** in the hot path (formatting eats the 2 KB stack);
  logs only on error;
- callback cost: a few µs (two LEDC register updates + re-arm).

### 3.3 Priority and preemption

Each event has a fixed priority class (compiled, not user-editable):

| Class | Events | Priority |
|---|---|---|
| Encoder | forward, backward | 0 |
| Interaction | selection, back, active_item, response_no | 1 |
| Alert | error, lock, unlock | 2 |
| Event | wakeup, success, startup | 2 |

Rule: a new sound **preempts** the current one if its priority is ≥ the
current one; otherwise it is dropped. So an error is never cut by an encoder
tick, and fast encoder turns restart the click instead of piling up.

### 3.4 Backend interface

```cpp
struct ESP3DSoundBackend {
  bool (*begin)();
  void (*end)();
  // Start one step of an event's definition; returns its duration in ms
  // (0 = backend handles timing itself, e.g. an mp3 track).
  uint32_t (*start)(ESP3DSoundEvent event, const ESP3DSoundNote *note);
  void (*stop)();
};
```

- **Tone backend** (now): `start()` = LEDC freq + 50 % duty, returns
  `note->duration_ms`; `stop()` = duty 0. Uses
  `hardware/common/drivers/buzzer` (its blocking `buzzer_bip()` and
  malloc-based `buzzer_play()` are removed from that driver; the Factory
  apps have their own `buzzer.c` copies and are unaffected).
- **Audio backend** (future, first candidate: `esp32s3_hmi43v3`; no driver
  yet, file format and storage location **not decided**). Only the generic
  entry points are fixed now:
  - the engine passes the **event ID** to every backend; how an event is
    resolved to audio (file path, track number, format MP3/WAV/…) is the
    backend's private business and is not part of the engine, the API or the
    `sounds` blob;
  - `start()` returning 0 means "the backend times itself"; it then reports
    the end of playback through `esp3d_sound_backend_done()` so the priority
    rule keeps working;
  - an event the backend cannot play (missing file, …) falls back to its tone
    definition when the board also has a buzzer, otherwise stays silent;
  - the stable, user-visible key for an event is its **name**
    (`selection`, `error`, …) — the same names as the ini sections, so a
    future file-based backend can reuse them (e.g. `<dir>/<name>.<ext>`)
    without new conventions.
- Backend selection: compile-time per board (`board_config.cmake`), e.g.
  `ESP3D_SOUND_BACKEND tone|mp3`. No runtime switching.

## 4. Limits (enforced at load, firmware-side)

| Class | Events | Max notes | Max total duration |
|---|---|---|---|
| Encoder | forward, backward | 1 | 40 ms |
| Interaction | selection, back, active_item, response_no | 2 | 150 ms |
| Alert | error, lock, unlock | 5 | 800 ms |
| Event | wakeup, success | 5 | 1000 ms |
| Startup | startup | 16 | 3000 ms |

- Frequency: 100–5000 Hz, or `0` = rest (silence).
- 0 notes = event muted.
- Out-of-limit definition: truncated to the limit (extra notes dropped, last
  note shortened) and a warning logged. Never rejected wholesale.

## 5. Storage — `sounds` blob in `ui_resources`

One fixed-size blob, ID `djb2("sounds")`, riding in the font directory like
the 4 theme palettes (same `FontDirEntry`, read via
`esp3d_resources_get_blob()`, written via `esp3d_resources_write_blob()`).

```
offset  size  field
0       4     magic "SND1"
4       1     version (1)
5       1     event count (12)
6       2     reserved
8       12 × 68 B  event slots, in ESP3DSoundEvent order:
               u8  note_count
               u8  reserved[3]
               16 × { u16 freq_hz, u16 duration_ms }   (LE)
```

Total 824 bytes. Fixed 16-note slots for every event keep the layout trivial
and the blob size constant (SD updates never relocate it); the per-class
limits of §4 apply on top.

Fallback: compiled-in defaults (current sounds, §2) when the blob is absent,
has a bad magic/version, or a different event count.

Single source of defaults: `resources/sounds/sounds_default.ini`, generating
both the blob and the fallback header (same pattern as
`themes_default.ini` → palettes + `esp3d_theme_palettes.h`).

## 6. ini format

```ini
# notes = comma-separated freq:duration_ms
# freq = Hz or note name (C4..B7), 0 = rest; empty = muted
[selection]
notes = C5:50

[error]
notes = 100:200

[startup]
notes = E5:150, E5:150, 0:75, E5:150, 0:75, C5:150, E5:300, G5:300

[forward]
notes =
```

Partial files are allowed (section by section), same overlay semantics as
`esp3dtheme.ini`.

## 7. Update paths

- **SD**: `/esp3dsound.ini` → new `ESP3DUpdateType::sounds = 7`. Parsed via
  `ESP3DConfigFile`, merged on the current blob, written with
  `esp3d_resources_write_blob()`, renamed `.ok`/`.bad`, reboot. Priority
  order: after `language_packs`, before `resource_patches`.
- **Board overlay**: `boards/<board>/resources/sounds/esp3dsound.ini`
  (partial, like `themes/esp3dtheme.ini`).
- **Rebuild / kit**: `generate_resources.py`, the JSON manifest and
  `ui_resources_kit` get a sounds entry, mirroring the theme palettes.

## 8. Implementation phases

1. **Engine + API** (no visible change except that sounds no longer block):
   `esp3d_sound` module, esp_timer engine, tone backend, compiled defaults,
   macros rewired, mute stack moved into the module, `[ESP250]` on
   `playTone()` (and fix its inverted result check: `!esp3d_buzzer.bip()`
   tests an `esp_err_t`, so it reports an error on success), `TICK_BEEP`
   removed, new `lock` default.
   Verify: build all SKUs; on hardware, UI stays responsive during
   error/lock, the startup melody plays, the encoder clicks still play during
   fast turns.
2. **Customization**: blob + ini + generator + SD update + kit + docs.
   Verify: custom `/esp3dsound.ini` applied, out-of-limit values truncated,
   muted event silent, missing blob falls back to defaults.
3. **MP3 backend** (future, board-dependent).

## 9. Decisions and open questions

Decided (2026-10-07):
- `TICK_BEEP` removed (superseded by `forward` / `backward`).
- `lock` gets a distinct default (§2).
- Audio backend: only the generic entry points are fixed now (§3.4); driver,
  format and file location to be designed with the `esp32s3_hmi43v3` port.
- UI Studio sound editor: later, out of scope of phases 1–2.
- Engine (§3.2): `esp_timer`, with the callback rules listed there.

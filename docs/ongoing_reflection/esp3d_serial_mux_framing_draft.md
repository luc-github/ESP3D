# ESP3D serial multiplex framing — working draft

**Status:** working draft — **not** implemented in firmware unless explicitly referenced from code.  
**Purpose:** define a **single byte-stream** protocol (UART, Bluetooth SPP, BLE UART bridge, etc.) that can **interleave** interactive **commands** and **file-transfer** messages without an exclusive “file mode” vs “command mode”, while staying safe for **embedded RAM** and **binary-safe** parsing.

**Related specs:** WebSocket data channel framing and V1 file semantics are defined in [`websockets_protocol_V1_0.md`](../architecture/websockets_protocol_V1_0.md) and [`esp3d_websocket_protocol_v1.md`](esp3d_websocket_protocol_v1.md). This draft **reuses the same file opcodes and payloads** inside a **wrapper** so **both ends** can share one state machine where practical.

### Symmetric peers (serial has no host / client)

On UART, Bluetooth SPP, or similar, the link is **fully bidirectional**: there is **no** framing-level **host vs client**, **master vs slave**, or **initiator-only** role. **Either peer** may emit **CMD**, **RSP**, or **FILE** frames at any time (subject to product policy and V1 sequencing). The **same** parse-and-dispatch rules apply **in both directions**.  

*Note:* WebSocket documentation often uses “client” and “server” for the HTTP upgrade; that is **transport history**, not a requirement for serial. On serial, map “who sends **SU** / **SD**” to **your product’s** file-engine rules, not to a wire role.

### Pure API (receiver interprets)

The protocol is **pure API at the framing layer**: each frame **delivers** a **CLASS** and **PAYLOAD** to **whoever receives it**. **Meaning, success vs failure, side effects, and replies** are entirely **defined and handled by the consumer** (command interpreter, V1 file engine, UI bridge, etc.). There is **no** mandatory envelope-level **RPC**, **status code**, or **request–response pairing** beyond what **your** handlers and **V1** already define. The sender **does not** rely on the wire for “business outcome”; the receiver **acts on** what it parsed.

---

## 1. Design goals

| Goal | Rule |
|------|------|
| **One parser** | Every message is a **single outer frame**: fixed header + length + payload. **Text and binary** use the **same** envelope. |
| **Explicit routing** | A **message class** field tells the receiver whether to forward the payload to the **command pipeline** or the **file-transfer (V1) pipeline**. |
| **Pure API** | Framing **only** delivers bytes to the right handler; **interpretation** is **receiver-side** (see above). |
| **Bounded size** | **Maximum outer payload** (application data after the header) is **1536 bytes (1.5 KiB)**. Implementations **must** reject larger lengths. |
| **Multiplexing** | **Command** frames may appear **between** **file** frames on the same link; receivers handle them **frame by frame** (no reliance on “only files until done”). |
| **Resync (serial)** | A **start-of-frame** pattern (**SOF**, §2) reduces ambiguity after noise or partial reads on raw serial. |
| **Lightweight integrity** | **No** per-frame checksum or CRC in the **default** profile (§2.1); optional **8-bit checksum** or **CRC** only if peers agree and the link justifies the cost. |

---

## 2. Outer frame format (normative for this draft)

All multi-byte integers are **little-endian** unless stated otherwise.

| Offset | Size | Field | Description |
|--------|------|--------|-------------|
| 0 | 2 | **SOF** | **Start of frame:** `0xE5 0x3D`. If a transport is already message-delimited **and** lossless, implementations **may** omit SOF only if both peers agree; default for **UART / SPP** is **SOF required**. |
| 2 | 1 | **VER** | Protocol version. **1** for this draft. |
| 3 | 1 | **CLASS** | Message class — routes the payload (§3). |
| 4 | 1 | **FLAGS** | Bit flags (§4). **0** if unused. |
| 5 | 2 | **LEN** | Payload length **N**, **0 ≤ N ≤ 1536**. |
| 7 | N | **PAYLOAD** | Opaque to the framing layer; interpretation depends on **CLASS**. |

- **Total wire size:** `7 + N` bytes (with SOF).  

### 2.1 Integrity — baseline without checksum or CRC (recommended for embedded)

**Default:** the outer frame has **no** checksum and **no** CRC — aligned with **WebSocket V1**, which already documents **no** frame checksum (`../architecture/websockets_protocol_V1_0.md`).

**Why skip per-frame integrity on constrained MCUs:** any scheme that covers the **whole** payload still needs at least **one linear pass** over up to **1536 bytes** per frame (plus tiny fixed cost). That is usually **smaller** for a simple **checksum** than for **CRC16/CRC32** (no lookup table, a few bytes of code), but it is **not free**, and it is **weaker** than a CRC: e.g. an **8-bit additive** (sum of bytes mod 256, or XOR of all bytes) misses many error patterns (reordered bytes, certain multi-bit flips) that **CRC** would catch far more often. **CRC** adds **more** **CPU** per byte (unless hardware-assisted) and **more** **flash** (bitwise CRC or table-driven implementation). On a **clean UART / SPP** link at modest baud rates, **SOF + fixed header + LEN bounds + V1 sequencing** already turn a lot of corruption into **parse errors**, **illegal opcodes**, or **file-engine rejects**. If end-to-end file integrity matters, **application-level** checks (e.g. hash after complete write, or size/id checks already in V1) often **target the risk** without taxing **every** small **CMD** frame.

**Checksum vs CRC (if you add something later):**

| Approach | Typical cost | Detection strength |
|----------|----------------|-------------------|
| **None** (default) | Lowest | Rely on framing + V1 + app checks |
| **8-bit checksum** (e.g. sum mod 256, or XOR fold over header + payload — exact formula TBD in a profile doc) | Low code, one pass | Modest; good for accidental single-byte glitches, not a substitute for cryptographic or file hashes |
| **CRC16 / CRC32** | Higher code and/or table; one pass | Much stronger for random bit errors |

**Pragmatic lightweight combo — frame size + checksum:** this format **already** includes **LEN** (payload byte count). That is **not** perfect protection by itself, but it **defines how many bytes** belong to the current frame (with **SOF** / **VER** / **CLASS** / **FLAGS** before it), rejects **illegal** lengths, and helps recover from **desync** (wrong length → abandon frame, resync on **SOF**). Pairing **LEN** with an optional **checksum** over the **bytes that LEN covers** (typically **header fields + PAYLOAD**, or **PAYLOAD** only — exact coverage TBD per profile) is still **not** a substitute for a **strong file hash** after a complete transfer, but it is a **reasonable, cheap** middle ground: **size** catches many **boundary** and **truncation** errors; **checksum** catches **some** bit/byte corruption **inside** that region. Neither is airtight alone; **together** they are **“good enough”** for many workshop links without paying **CRC32**-level cost.

**Optional profile (future):** two peers **may** agree on a **FLAGS** bit or higher **VER** meaning “**trailer after PAYLOAD**”: e.g. **1 byte** checksum, **2 bytes** CRC16, or **4 bytes** CRC32, with the **exact polynomial and coverage** (header only vs header+payload) defined in that profile. That remains **negotiated**, not a **global requirement**, so **low-resource** builds can stay **checksum-free** and still interoperate where the link is trusted.

**Note:** a **checksum over the header only** (e.g. **CLASS** + **FLAGS** + **LEN**) is **cheap** (fixed ~4 bytes) but does **not** protect **PAYLOAD**; **LEN** already constrains payload size, so a **payload-inclusive** checksum (or full header+payload) is what complements **LEN** for content integrity.

---

## 3. CLASS values (routing)

| Value | Name | Payload semantics |
|-------|------|-------------------|
| `0x01` | **CMD** | **Command / interactive line.** Typically UTF-8 text (ESP commands, G-code). **Line discipline** is **application-defined**: recommended practice is one logical line per frame, terminated with `\n` or `\r` inside **PAYLOAD**, matching [`websockets_protocol_V1_0.md`](../architecture/websockets_protocol_V1_0.md) text handling where possible. Binary **CMD** payloads are allowed if both peers define them; the framing layer does not interpret them. |
| `0x02` | **RSP** | **Textual (or opaque) replies** from **either peer** — same rules as **CMD** for line termination. **Optional:** implementations **may** use only **CMD** in both directions and ignore **RSP**; the distinction is for application tagging, not for “who is allowed to send”. |
| `0x10` | **FILE** | **File-transfer (V1-compatible) block.** **PAYLOAD** is a **complete V1 binary message** as in [`websockets_protocol_V1_0.md`](../architecture/websockets_protocol_V1_0.md): **2-byte ASCII opcode** + **2-byte inner length** + **inner payload**, with **inner total size ≤ 1536** so it fits in one outer frame. The **inner** `SR`, `SU`, `UP`, `EU`, `SD`, `DP`, … formats are **unchanged** from the WebSocket spec. |

**Routing rule:** after parsing **LEN** and copying **PAYLOAD**, the receiver **dispatches** by **CLASS** only:

- **CMD** / **RSP** → command or response handler (same code path as today’s line-oriented input, modulo buffering policy).  
- **FILE** → existing V1 parser / state machine (status, upload, download).

Unknown **CLASS** values: implementations **should** discard the frame and **may** emit an application-level error; they **must not** mis-route as **CMD** or **FILE**.

---

## 4. FLAGS (draft bits)

| Bit | Meaning (if set) |
|-----|------------------|
| 0 | **REQ_ACK** — sender asks for an application-level acknowledgement (optional; not defined in this draft). |
| 1–7 | Reserved — **must be 0** in version **1** unless a later doc defines them. |

---

## 5. Size budget (1.5 KiB)

- **Outer** **PAYLOAD** max = **1536** bytes.  
- For **CLASS = FILE**, the **entire** V1 message (opcode + inner length + inner body) **must** fit in those **1536** bytes.  
- Today’s documented default **UP** data chunk is **1024** bytes plus **4**-byte packet id plus **4**-byte header → **1032** bytes inner → **fits** with margin.  
- If a future change increases chunk size, it **must** stay ≤ **1536** inner **or** introduce **fragmentation** at the V1 layer (out of scope for this draft).

---

## 6. Ordering and concurrency (product policy)

This draft **only** specifies **framing and routing**. Policy is recommended as follows (aligns with V1 “one transfer per connection” spirit):

- **At most one active V1 transfer** per logical session unless a later revision defines transfer IDs.  
- While a transfer is active, **CMD** frames **may** still be processed; **each peer** **should** define which commands are safe (e.g. status vs motion).  
- **FILE** frames that violate V1 sequencing (e.g. **UP** without **SU**) **should** be rejected with the same error behaviour as on WebSocket.

### 6.1 Sequenced payload — no silent progress past a failed unit

**Scope:** this applies to **application / V1** semantics for **ordered** data (e.g. **UP** packets identified by a **packet id** in the inner V1 payload). **How** to retry (count, backoff) stays **applicative**; the **framing** layer does not define **NAK** here.

**Rule:** once a unit **N** is in an **error** state (checksum fail, parse reject, storage **I/O** error, or explicit **V1** **error** response), the receiver **must not** treat the stream as **healthy** for **subsequent** units **as if N had succeeded**.

If unit **N+1** arrives while **N** is still **failed**:

| Allowed strategy | Requirement |
|------------------|-------------|
| **Reject / stall** | Treat **N+1** as **invalid** for commit (same **error** or **busy** until **N** is **repaired** or the **transfer** is **aborted**). **Do not** append **N+1** to the file **while N is missing or bad**. |
| **Cache** | **Buffer** **N+1** (and optionally further units) **until** **N** is **successfully** received or **retransmitted**; only then **commit in order**. **RAM** bounds for the cache are **product-defined**; if the cache **overflows**, the **transfer** **should** **abort** rather than **drop** **N** and accept **N+1**. |

**Forbidden:** accepting and **committing** **N+1** **while ignoring** that **N** is still **erroneous** (logical **hole** or **reordering** without recovery). Peers that need **simple** behaviour may **abort the whole transfer** on **first** **FILE** **error** instead of caching.

---

## 7. Lower layers (BLE, external modules)

- This spec is the **L2 application framing** on top of a **reliable ordered byte stream**.  
- **UART**, **SPI**, **USB-CDC**, and similar can carry the **same** frame bytes: for **SPI**, only **who clocks**, **CS**, and how octets are **chunked** into transactions are **link-specific**; the **parser** does not change.  
- If the physical transport has a smaller MTU (e.g. BLE GATT), a **sub-framing** or **link-layer segmentation** **below** this spec **must** reassemble to deliver **complete outer frames** to the parser.  
- **1.5 KiB** is the **logical** maximum per **outer** message; it does **not** imply that one radio PDU carries one message.

---

## 8. Cross-platform portability (e.g. STM32 ↔ ESP32)

Yes — the on-wire format is **vendor-neutral**: **plain bytes**, **little-endian** **LEN**, bounded payload, **no** dependency on ESP-IDF, HAL brand, or a specific RTOS. Any MCU with **UART** (or USB-CDC exposing a byte stream) can implement the **same** parser and emitter in **C** or **Rust**.

**Typical alignment between STM32 and ESP32:**

- Both are **little-endian** for `uint16_t` / `uint32_t` in common toolchains; **LEN** matches native layout without swaps.
- **RAM:** each side needs either a **ring buffer** plus a **reassembly** state machine, or a buffer of up to **7 + 1536** bytes for a whole frame — the **numbers** are identical on both platforms; only **available heap/stack** differs by project.
- **Concurrency:** parsing can run in **ISR + queue**, **DMA idle callback**, or a **task** — outside the scope of this doc; the **byte sequence** is what must match.

**Interop rule:** if a future peer uses **big-endian** **LEN** (unusual on these MCUs), it **must** document byte order; default for this draft remains **LE** everywhere.

---

## 9. Example (hex, conceptual)

Outer: **CMD** with payload `PING:0\n` (7 bytes):

`E5 3D  01  01  00  07 00  50 49 4E 47 3A 30 0A`

Outer: **FILE** wrapping a minimal V1 **SR** (opcode `SR`, inner length 0):

`E5 3D  01  10  00  04 00  53 52 00 00`

(The other peer may answer with **CLASS FILE** and inner **RS**, etc. — **same** frame format in either direction.)

---

## 10. Open points (for a future revision)

- **Optional negotiated** trailer: **8-bit checksum** or **CRC16/CRC32** (see §2.1) — **profile**, not mandatory interop.  
- Explicit **transfer handle** in **FLAGS** or a header extension for **multiple concurrent** sessions.  
- **Discovery** byte (capability advertisement) on connect, analogous to WS welcome + **SR**/**RS**.  
- Formal mapping to **BT BLE** GATT service UUIDs / characteristics (if not a transparent UART).

---

## 11. Informative — lessons from comparable ESP ↔ MCU links

This section is **not normative**. It records **design takeaways** from studying **other** on-wire protocols between an **ESP** (or similar) and a **host MCU** (e.g. **WiFi bridge modules** for 3D printers). Those protocols are **not interchangeable** with this draft; the point is **what to learn** and **what gaps to watch**.

### Ideas worth considering (optional product choices)

| Idea | Why it matters | How it could map here |
|------|----------------|------------------------|
| **End delimiter** after payload (some use a fixed **tail** byte) | **SOF + LEN** already defines length; a **tail** can help detect **corrupted LEN** or **lost sync** (wrong length still “closes” visually only if tail matches — weak alone, stronger **with** checksum). | Future **profile**: optional **EOT** byte after **PAYLOAD** (cost: +1 byte/frame). |
| **Predictable file chunk size** (fixed payload + padding) | Receiver **RAM** and **flash write** timing are easier to budget. | V1 already uses bounded **UP** chunks; document **preferred** inner sizes as **implementation guidance**. |
| **Different UART speeds** for bulk vs interactive traffic | High baud for **file** throughput, lower for **robust** command/debug. | **Out of scope** for framing; **recommended** in integration guides (both peers renegotiate rate the same way). |
| **Periodic status** on the link | Liveness and **UI** state without polling commands. | Could be **CMD**/**RSP** lines or a small **future CLASS**; not required in v1 draft. |
| **Explicit “receiver ready”** (some use a **GPIO**) | Avoids overrunning a slow MCU. | **Product wiring**; or **in-band** **windowing** / “go” **CMD** if no extra pin. |

### Gaps often seen elsewhere that this draft already mitigates

| Topic | Typical pain elsewhere | This draft |
|-------|------------------------|------------|
| **Command vs file on one wire** | Separate **type** namespaces **per direction** → easy to confuse. | **CLASS** (**CMD** / **FILE**) is **explicit** and **symmetric** (§3, §8). |
| **File semantics** | Custom opcodes per vendor. | **FILE** wraps **documented V1** (`../architecture/websockets_protocol_V1_0.md`) for reuse with existing tooling/logic. |
| **Binary safety** | Ad-hoc parsing. | **Fixed header + LEN cap + SOF** (§2). |
| **Integrity (optional)** | Often **none** on the wire. | **Optional** checksum/CRC **profiles** (§2.1). |

### Gaps you may still want to close (future work)

| Gap | Note |
|-----|------|
| **Retry / NAK** | **Retransmit policy** is **applicative**. **Sequencing integrity** when a unit **fails** is **not** optional: see **§6.1** (reject later units, **cache** until gap closed, or **abort** — **never** commit **ahead** while **ignoring** a bad **N**). A **profile** may add explicit **NAK** + **retry** for **FILE** without blocking **CMD** traffic. |
| **Timeouts** | **Half-open** transfer if a peer disappears — define **idle timeout** and **abort** at **V1** or **session** layer. |
| **Link bring-up** | **Baud**, optional **EOT**, optional **checksum**: **capability** or **version** exchange on **first** frames (related to **discovery** in §10). |
| **Flow control without GPIO** | **Credit** (N frames OK to send) or **small** **RSP** **ACK** **CMD** profile for slow receivers. |

---

## 12. Summary

Use one **binary envelope** for everything: **SOF + version + CLASS + FLAGS + LEN + PAYLOAD**, with **LEN ≤ 1536**. **CMD**/**RSP** carry interactive text (or agreed binary); **FILE** carries a **full V1 message** identical to the WebSocket binary format. **Both peers** use the **same** rules to parse and emit frames; **file chunks and commands can be interleaved** in **either** direction on the same serial-style link, with **no** framing-level host/client and **no** shared exclusive “mode” at the envelope layer. Semantics are **receiver-driven** (**pure API**); **default** framing has **no** checksum or CRC for **lightweight** implementations, with **optional** **checksum** or **CRC** profiles reserved for difficult links. The byte layout is **cross-platform** (e.g. **STM32** ↔ **ESP32**); see §8. Informative **lessons** from other ESP ↔ MCU protocols: §11. **Sequenced** **FILE** payloads **must not** be **committed** **ahead** of a **failed** unit **without** **reject**, **ordered cache**, or **transfer abort**: §6.1.

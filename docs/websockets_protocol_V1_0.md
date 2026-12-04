# ESP3D WebSocket Protocol — V1.0

> **Protocol version: V1.0** — the complete protocol: text channel **and** binary file transfer (upload/download), all implemented. The data subprotocol is `esp3d-v1`; the idle `RS` reply carries version byte `1` (see [Protocol version](#protocol-version)).
>
> **Next version:** V2 (`esp3d-v2`, one endpoint for WebUI and tools, compatibility break with ESP3D V4) is being drafted in the ESP3D-X repository, `docs/ongoing_reflection/websockets_protocol_V2_0_draft.md`. Not implemented.
>
> **Master copy:** this file, in the esp3d.io repository (`esp3d-starlight/docs/websockets_protocol_V1_0.md`). It is the only place where the spec is edited. ESP3D (`docs/websockets_protocol_V1_0.md`) and ESP3D-X (`docs/architecture/websockets_protocol_V1_0.md`) keep an identical copy. Do not edit those copies: change this file, then copy it to both repositories. Changes are agreed beforehand in the `discussions-consensus/` folders. Behavior that differs between the two servers is marked **ESP3D difference** or **ESP3D-X**.

There are **two separate WebSocket endpoints** on the same HTTP port. They use **different URI paths and subprotocols**; a client **must** use the correct pair. Negotiating the wrong subprotocol or path means the connection is handled by the **wrong** service — file transfer will **not** work.

| Endpoint | Typical URI | Subprotocol (`Sec-WebSocket-Protocol`) | Role |
|----------|-------------|----------------------------------------|------|
| **Terminal / WebUI** | **`/ws`** | **`webui-v3`** | **BINARY** = raw machine/serial bytes (no V1 header). **TEXT** = `PING`, `NOTIFICATION:`, `currentID:`, etc. |
| **Data (external tools)** | **`/wsdata`** | **`esp3d-v1`** | ESP commands + G-code in **TEXT**; **BINARY** = V1 status and file upload/download (`SR`, `SU`, …). |

**Common mistake:** sending V1 binary opcodes on `/ws`. The server treats binary as stream data, not file-transfer frames — **transfers are impossible on that socket by design**.

### One subprotocol per endpoint (library limit)

RFC 6455 lets a server choose one name from a list of subprotocols offered by the client, so one endpoint could in theory serve several subprotocols — for instance the legacy `arduino` subprotocol (plain text, no file transfer) **and** `esp3d-v1` on `/wsdata`.

Neither server can: each WebSocket library takes **one** subprotocol name per endpoint and writes the handshake reply itself, before the firmware sees the connection. Each endpoint therefore negotiates exactly one subprotocol: `/ws` → `webui-v3`, `/wsdata` → `esp3d-v1`. This is a known limit of the libraries, not an omission.

| Server | WebSocket library | Where the single name is set |
|---|---|---|
| **ESP3D-X** | ESP-IDF HTTP server (`esp_http_server`) | `httpd_uri_t.supported_subprotocol` — one string per URI, not a list |
| **ESP3D** | [arduinoWebSockets](https://github.com/Links2004/arduinoWebSockets) (2.6.1) | `WebSocketsServer` constructor `protocol` argument — one string per server |

**What happens during the handshake.** Both libraries always accept the handshake, and neither firmware checks afterwards what was negotiated: TEXT and BINARY frames are handled the same way for every client. What differs is the `Sec-WebSocket-Protocol` header in the reply:

- **ESP3D-X (ESP-IDF):** the reply carries `esp3d-v1` only when the client offered `esp3d-v1`; otherwise it carries no header.
- **ESP3D (arduinoWebSockets):** the reply carries `esp3d-v1` whenever the client offered **any** subprotocol, without comparing names; it carries no header only when the client offered none.

**How a client must behave, by what it offers in `Sec-WebSocket-Protocol` on `/wsdata`:**

| Client | Offers | ESP3D-X reply | ESP3D reply | Result (both servers) | What the client must do |
|---|---|---|---|---|---|
| **esp3d-v1** (text + file transfer) | `esp3d-v1` | `esp3d-v1` | `esp3d-v1` | Works: TEXT + V1 binary | Offer `esp3d-v1`. Then check binary support with `SR` (see [Capability probe](#capability-probe)). |
| **No subprotocol** (plain text) | Nothing (no header) | No header | No header | Works: TEXT + V1 binary | Nothing special: send commands and G-code as TEXT. |
| **arduino + esp3d-v1** (plain text, compatible) | `arduino, esp3d-v1` | `esp3d-v1` | `esp3d-v1` | Works: TEXT + V1 binary | Accept `esp3d-v1` as the negotiated name; plain TEXT keeps working. |
| **arduino only** (legacy plain text) | `arduino` | No header | `esp3d-v1` | **Fails**: standard clients (browsers, Python `websockets`) close the connection themselves — on ESP3D-X because none of their names came back, on ESP3D because the server named one they did not offer (RFC 6455 tells the client to give up in both cases) | Do **not** offer `arduino` alone. Offer no subprotocol, or `arduino, esp3d-v1`. |

The servers cannot work around the `arduino`-only case: the connection is closed by the client, not refused by the server. The client rules are the same for ESP3D and ESP3D-X: offer `esp3d-v1`, or nothing — never another name alone.

## Glossary

| Term | Meaning in this document |
|---|---|
| **`/ws`** | Terminal / WebUI WebSocket (subprotocol `webui-v3`): machine stream, WebUI messages. No file transfer. |
| **`/wsdata`** | Data WebSocket (subprotocol `esp3d-v1`): ESP commands, G-code, and the V1 binary file transfer. |
| **Subprotocol** | Name negotiated in the WebSocket handshake (`Sec-WebSocket-Protocol`); selects which protocol the socket speaks. |
| **V1 frame** | Binary frame on `/wsdata`: 2-byte ASCII opcode + 2-byte payload length (little-endian) + payload. |
| **Opcode** | The 2 ASCII letters naming a V1 frame (`SR`, `SU`, `UP`, …). A reply usually reverses the letters (`SR` → `RS`). |
| **Status byte** | First payload byte of a reply: `O` ok, `E` error, `B` busy, `A` abort, `L` login required, `U` / `D` upload / download ongoing. |
| **Little-endian (LE)** | Multi-byte numbers are sent lowest byte first: length 5 is `05 00`. |
| **Transfer / owner** | One upload or download at a time; the client that started it (the owner) is the only one allowed to drive it. |
| **Packet id** | Number of a data packet, from 0, +1 per packet; lets both sides detect a resend or a gap. |
| **Stop-and-wait** | The next packet is sent only after the ACK of the previous one: at most one packet in flight. |
| **ACK** | Acknowledgement frame (`PU`, `PD`, `US`, `UE`, `DS`): tells the sender the step succeeded or failed. |
| **Capability probe** | `SR` sent after connecting: an `RS` answer proves the V1 binary channel exists and gives its version. |
| **Guest** | Client not authenticated (authentication enabled): may only send ESP commands, receives no machine data. |
| **Session** | Authentication state of one client, from login to disconnection, logout or expiry. |
| **Stream inactivity timeout** | `[ESP510]STREAM=<minutes>`: a stream client that sends nothing for that time is a guest again (0 = never). |
| **Heartbeat** | Messages sent at a regular interval only to prove the link is alive (`PING` / `PONG` on `/ws`). |
| **Zombie connection** | Connection still open on one side while the peer is gone (Wi-Fi lost, sleep, crash) — keeps a client slot for nothing. |
| **TCP keepalive** | TCP-level probes sent by the network stack on a silent connection; closes it when the peer does not answer. |

### Why an explicit `PING` / `PONG` heartbeat

The WebSocket protocol has its own control frames (ping / pong), and TCP has keepalive. ESP3D does not rely on them for the WebUI link:

- **Libraries differ.** ESP3D runs on Arduino WebSocket libraries, ESP3D-X on the ESP-IDF HTTP server. Protocol-level ping / pong and TCP keepalive are not always exposed, nor configurable the same way, across these libraries and their versions. Managing them library by library is more complicated than one explicit text heartbeat that works the same everywhere.
- **Browsers cannot send WebSocket ping frames.** The JavaScript WebSocket API gives no access to control frames; a WebUI can only send data frames. A text `PING` is the only heartbeat a browser can send and see answered.
- **The answer carries information.** With authentication enabled, the `PING` answer gives the time left in the HTTP session (`PING:<time left>:<time out>`). The WebUI uses it to show the "keep connected" dialog and to disconnect at expiry.

TCP keepalive is still enabled on ESP3D-X (httpd `keep_alive_*`): it frees a peer that stopped sending anything, as a second safety, for example on `/wsdata`, which has no heartbeat.

## Subprotocols vs capabilities

Both endpoints use the same WebSocket transport (HTTP upgrade, TEXT and BINARY frames). What changes is which service handles the connection — fixed by URI path and negotiated subprotocol — and therefore what each frame type means.

| Subprotocol (with path) | TEXT frames | BINARY frames | File transfer (V1) |
|-------------------------|-------------|---------------|--------------------|
| **`webui-v3`** on **`/ws`** | WebUI protocol (`PING`, `NOTIFICATION:`, …), G-code / commands | Machine / serial stream (raw bytes, no V1 header) | **No** — do not send `SR`/`SU`/… here |
| **`esp3d-v1`** on **`/wsdata`** | ESP commands (e.g. `[ESP720]`), G-code relay | V1 — status (`SR`/`RS`) and upload/download framing | **Yes** |

---

## 1. Terminal WebSocket — `/ws`, subprotocol `webui-v3`

### Authentication

**Authentication enabled:** `/ws` belongs to the WebUI HTTP session (cookie `ESPSESSIONID`, set by the HTTP login).
- The upgrade is accepted only with a valid, non-guest HTTP session in the cookie; otherwise the socket is closed right after the handshake (no `currentID`, no stream). The check runs before an existing `/ws` client is replaced: a guest cannot kick out an authenticated page.
- The socket keeps the session it was opened with. It is **closed** once that session is no longer valid (WebUI logout, `[ESP510]HTTP=` timeout reached): at once on logout, and on expiry at the latest when the next frame from the client arrives. A server may check more often. ESP3D-X checks before sending any stream data or notification to the socket (nothing is sent once the session is gone), on every `PING:`, and once a second for idle sockets.
- `PING:` is **read-only**: it checks the session of the socket and reports its time left, it does **not** restart the session timeout. Only HTTP requests do (the "keep connected" button of the WebUI sends one). Otherwise the `PING:` every 5 s would keep the session alive as long as a tab is open, and the "keep connected" dialog and the `[ESP510]HTTP=` expiry would never happen. The id the client puts after `PING:` is not used.

**Authentication disabled:** no check, as before.

### Text mode

Reserved messages between WebUI and ESP. Format: `<label>:<message>`, one message per TEXT frame. `currentID`, `activeID`, `NOTIFICATION` and `ERROR` end with `\n`; the `PING` / `PONG` answers have no line ending.

**One `/ws` client at a time.** The id is the server's socket number of the connection. A new connection replaces the current one: the old page receives `activeID:<new id>`, and its socket is closed about 100 ms later; then the new page receives `currentID:<its id>` and `activeID:<its id>`. With authentication enabled, the replacement happens only after the new connection passed its session check.

**ESP → WebUI:**

- `currentID:<id>` — sent on connect: the id of this connection. The WebUI keeps it as its page id.
- `activeID:<id>` — id of the connection that now owns `/ws`. Sent to the new connection and to the one it replaces; a page whose id differs must close and stop reconnecting.
- `PING:<time left>:<time out>` — **when authentication is enabled and the HTTP timeout is not 0**: response to client `PING:<sessionId>`, for the HTTP session of this socket (the PING does not change it). Session gone: no answer, the socket is closed.
- `PONG:<server_millis>` — **when authentication is disabled**, when **`[ESP510]HTTP=0`** (no expiry, so no time left to report; never `PING:0:0`, the WebUI disconnects on a time left ≤ 0), or when the client sends a bare `PING` without sessionId: answer to every `PING`, with a monotonic millisecond value. The WebUI does not parse it: it is the server half of the heartbeat (see [Keepalive / heartbeat](#keepalive--heartbeat)).
- `ERROR:<code>:<message>` — upload error; informs client to stop uploading when HTTP cancellation is not possible.
- `NOTIFICATION:<message>` — forwards `[ESP600]` message to WebUI toast system.
- `SENSOR: <value>[<unit>] <value2>[<unit2>] …` — sensor data (e.g. DHT22). **ESP3D only:** ESP3D-X has no sensor support and never sends it.

`<time left>` and `<time out>` are in milliseconds; `<server_millis>` is the server uptime in milliseconds.

**WebUI → ESP:**

- `PING:<sessionId>` — heartbeat, sent by the WebUI **every 5 s, with or without authentication** (`<sessionId>` = the `ESPSESSIONID` cookie, `none` when there is none). The server must always answer it: `PING:<time left>:<time out>` when authentication is enabled with an HTTP timeout, `PONG:<server_millis>` otherwise. It is never forwarded to the machine.
  - Detection: a TEXT frame whose content **starts with** `PING` is the heartbeat, checked on the whole frame (not line by line). It must be sent alone in its frame.
  - With authentication: `PING:…` gets the session answer; a bare `PING` (no `:`) gets `PONG:<server_millis>`.
- Any other TEXT: commands and G-code, cut into lines as on `/wsdata` (see [Text mode](#text-mode-1)). **ESP3D difference:** ESP3D ignores every TEXT frame on `/ws` except `PING`; the WebUI sends its commands over HTTP.

### Keepalive / heartbeat

`PING` / `PONG` is the application heartbeat of `/ws`, required in both modes:
- **Both directions carry data every 5 s**, so the TCP stack of each side detects a dead peer. Browser side: sends fail, then `onclose` and the WebUI reconnects. Server side: the answer cannot be sent, then the session is closed and the slot freed (zombie connection).
- The WebUI does not check that an answer arrives; the content matters only with authentication (`PING:<time left>:<time out>`: "keep connected" dialog under 30 s, disconnect at 0).
- TCP keepalive (httpd `keep_alive_*`, idle 10 s + 2 × 5 s) covers a peer that stopped sending anything; the heartbeat remains the WebUI's own liveness traffic.
- Clients should read TEXT frames from the server (`PONG:…`, `currentID`, stream lines, etc.).
- On **ESP-IDF 5.4.x**, WebSocket `DATA` handlers may see `req->content_len == 0` while a TEXT frame is still pending; the firmware must use `httpd_ws_recv_frame()` to read it, otherwise client `PING` is never handled and heartbeats fail.

### Binary mode — machine stream (not V1)

**ESP → client:** payloads are **raw bytes** from the CNC/serial stream forwarded to the WebUI. There is **no** application header — not the 4-byte `opcode + u16 length` layout used on `/wsdata`.

**How the embedded WebUI decodes binary** (`embedded/src/index.js`): each byte mapped with `String.fromCharCode(byte)` (ISO-8859-1 style). Buffered until `\n` (0x0A) or `\r` (0x0D), then flushed as a line to the console.

**Client → ESP:** inbound binary on `/ws` is **not interpreted** (stub). User commands and G-code are sent as TEXT frames with `\n`/`\r` line discipline.

**Debugging:** use `tools/websocket/wsterm.html` (ESP3D and ESP3D-X repositories) — profile **WebUI /ws (stream)**.

---

## 2. Data WebSocket — `/wsdata`, subprotocol `esp3d-v1`

This endpoint carries the **ESP3D WebSocket Protocol V1**: binary file-transfer and status frames, plus a text channel for ESP commands.

### Scope

| In scope | Out of scope |
|----------|-------------|
| Binary frames: status, upload, download, abort | Terminal WebSocket (`webui-v3`) |
| Text channel on the same socket (ESP commands, listings) | HTTP upload / WebDAV |
| Ordering, timeouts, capability probe | Cookie authentication (`/wsdata` uses `pwd=`, see [Authentication](#authentication-1)) |

### Authentication

**Authentication disabled:** after connect, the client reads the welcome TEXT frame, then may send binary **SR**, text commands or G-code without any extra step.

**Authentication enabled** (`ESP3D_AUTHENTICATION_FEATURE`): every new connection starts as **guest**. A guest can only:
- receive the welcome frame and authentication errors;
- send ESP commands (`[ESPxxx]`), to authenticate or read its level.

Everything else is refused, checked on **every** TEXT line and BINARY frame:
- TEXT that is not an ESP command (G-code, free text, realtime commands): TEXT error `error: authentication required, use [ESP500] pwd=<password>`;
- **every** binary opcode, **before** any change of transfer state, file system or machine: status byte `L` where the request has a status reply (see [Frame types](#frame-types)), nothing otherwise.

**Login:** any ESP command carrying a valid `pwd=<user or admin password>` authenticates the socket; the recommended form is `[ESP500] pwd=<password>\n` (answers `user` or `admin`). Authentication is per socket; a reconnection starts as guest.

**Wrong password:** the command is not executed, the answer is the error `Wrong password`, and the socket **keeps its current level** (same as ESP3D).

**Session lifetime:** until disconnection, `[ESP500]LOGOUT`, or until the stream inactivity timeout `[ESP510]STREAM=<minutes>` expires (0 = no expiry, the default). Every received TEXT line (except ignored empty lines) or BINARY frame restarts it. An expired socket is a guest again: on the next line or frame it receives the TEXT frame `session expired`, then the usual refusal (`error: authentication required` / status `L`). Clients must be ready for this at any time, and then authenticate again.

Same rules as ESP3D; see `docs/architecture/esp3d_x_stream_authentication.md` for the design and the remaining ESP3D / ESP3D-X differences.

### Protocol version

V1 is identified explicitly when the server answers SR while idle: see [Capability probe](#capability-probe) below. Future revisions may increment the version byte or add opcodes; clients must ignore unknown opcodes if they only need a subset.

### Two client checks

| Step | What it validates | Failure means |
|------|-------------------|---------------|
| **(1) WebSocket handshake** | TCP + HTTP upgrade to `/wsdata` with `esp3d-v1` negotiated | Wrong host/port, 404, subprotocol rejected — no data channel |
| **(2) Status command SR → RS** | After socket open (and login if authentication is enabled), send binary **SR** and receive **RS** within timeout | Endpoint open but no V1 binary handler — **do not infer V1 from handshake alone**. `RS` with `L` means login required, not missing V1 support |

### On connect

The server sends **one TEXT frame** first: a welcome line, `Welcome to <firmware> V<version>.` or, with authentication enabled, `Welcome to <firmware> V<version>, please enter a command with credentials.`, ended by `\n`. `<firmware>` is the name of the server firmware (`ESP3D-X` here, `ESP3D` on ESP3D). Clients must **read** it before assuming the next message is a command reply, and must not parse it beyond the `Welcome` prefix.

**One client at a time** (same as ESP3D): while a `/wsdata` client is connected, a new connection receives the TEXT frame `error: another client is already connected` (no welcome) and is closed; the connected client is not affected. The message is queued just before the close: a client that closes first may not see it, and must then treat the close itself as the refusal. A client gone without closing (Wi-Fi lost, sleep) is freed by TCP keepalive after about 20 s (idle 10 s + 2 × 5 s).

**Liveness:** `/wsdata` has no `PING` / `PONG` text heartbeat (that is `/ws` only). During a transfer, the packet exchange is the heartbeat: every `UP` waits for its `PU` and every `DP` for its `PD`, so both directions carry data and each side detects a dead peer (failed send, missing ACK); every frame also restarts the session inactivity timeout. Outside a transfer, when the connection is silent, TCP keepalive detects a dead peer.

**WebSocket control frames:** the server answers a WebSocket ping with a pong and a close with a close (RFC 6455), so clients that use protocol keepalive (e.g. Python `websockets`, ping every 20 s by default) stay connected. These frames are not seen by the V1 protocol and do not restart the session inactivity timeout.

### Text mode

Used for ESP commands and G-code relay (e.g. `[ESP720]` list flash, `[ESP740]` list SD). Use **`json=yes`** for directory listings — one JSON object, faster and unambiguous. Plain-text listings end with `Total:…` / `Available:…` lines without a final `ok`.

**Line termination:** client TEXT is accumulated until `\n` or `\r`; each one ends a line. Tools should send `[ESP720]…\n`.
- A line may span several frames, and one frame may carry several lines: the buffer of the socket is kept between frames. A frame without a line ending does not run anything yet. **ESP3D difference:** ESP3D processes pending bytes without a line ending after a short flush delay.
- Empty and whitespace-only lines (spaces, tabs, `\r`, `\n`) are ignored, for every client: no answer, not forwarded to the machine, no refusal for a guest, and not counted as activity. So `\r\n` is safe: the line ends at `\r` and the `\n` alone is dropped.
- A line is at most 512 bytes (`ESP3D_WS_RX_BUFFER_SIZE`): a longer one is cut every 512 bytes, and each piece runs as a separate line.

**Realtime commands (CNC targets: grbl, grblHAL, FluidNC):** the realtime characters are sent in TEXT, with no line ending. A realtime character **at the start of a line** (nothing buffered for the socket) is sent to the machine at once, alone, without waiting for an end of line, and ahead of the commands already queued (ESP3D-X: realtime + high priority message). Inside a line it stays text: an ESP command or a password may contain `!` or `?`, and a G-code line still reaches the machine, which intercepts the character itself.
- Single-byte characters: `?` (status report), `!` (feed hold), `~` (cycle start / resume), `0x18` (Ctrl-X, soft reset).
- Extended characters `0x80`–`0xA4` (e.g. `0x84` safety door, `0x85` jog cancel, `0x87` complete status report on grblHAL, `0x8B` MPG mode toggle on grblHAL, `0x90`–`0x9D` feed / rapid / spindle overrides, `0xA0` / `0xA1` coolant): a TEXT frame is UTF-8, so the client sends the **character U+0080–U+00A4**, i.e. the two bytes `0xC2` + the realtime byte. This is what a browser does for `ws.send("\x85")`. The server drops the `0xC2` prefix and sends the realtime byte alone; the two bytes may also arrive in two frames. A client must not send the raw byte (e.g. `0x85`) alone in a TEXT frame: it is not valid UTF-8 (RFC 6455).
- **Send each extended realtime command alone in its frame.** The pair `0xC2` + realtime byte is a realtime command only when it starts the line **and** ends the frame; followed by anything else in the same frame, it is text. The bytes are the same as for the text characters `¡` `¢` `£` `¤` (U+00A1–U+00A4), so this is how `¡Hola` or `£5` stay text. `0xA5`–`0xBF` (`¥` … `¿`) are always text. A UTF-8 lead byte (`0xC2`–`0xF4`) is never taken as realtime on its own, so a line starting with an accented character (`é` = `C3 A9`) is text.
- Single-byte characters (`?` `!` `~` `0x18`) only need to start the line. Sent while a line is still incomplete (no `\n` or `\r` yet), a realtime command is added to that line. **ESP3D difference:** ESP3D sends an incomplete line after a short flush delay, so a realtime command sent after that delay is again at the start of a line.
- With another firmware target, these characters are ordinary text.
- A guest receives the usual refusal (see [Authentication](#authentication-1)).
- HTTP `/command?cmd=` applies the same rule: `cmd` is exactly a single realtime character, or exactly `0xC2` + a realtime byte `0x80`–`0xA4` (URL-encoded `%C2%85` for jog cancel); it is sent with no line ending and without the `0xC2`.
- **ESP3D difference:** the CNC targets are grbl and grblHAL (no FluidNC target). ESP3D has no queue towards the machine: a realtime command is written to the controller link at once.

**Server → client TEXT:**
- Answers to the commands of this socket are sent to this socket only, also to a guest (e.g. `Wrong password`).
- Machine output is sent to every connected client; with authentication enabled, only to an authenticated client whose session has not expired.
- One message per frame, as produced by the command or the machine link: a frame is not always one line. A client must cut lines itself on `\n`.
- Every server TEXT frame is valid UTF-8. A server never splits a multi-byte character across two frames: an incomplete sequence at the end of a machine output frame is kept for the next frame (ESP3D-X then sends the completed character in a small frame of its own). Bytes that are not valid UTF-8 (e.g. line noise from the machine) are replaced by `?`.

**Flash paths:** `[ESP720]` takes paths relative to the flash logical root; use `/` for root.

### Binary mode — V1 frame format

Packet data size defaults to **1024 bytes** (`ESP3D_WS_TRANSFER_PACKET_SIZE`).

All frames share the same header:

| Offset | Size | Content |
|--------|------|---------|
| 0 | 2 | Opcode ASCII (e.g. `SR`, `RS`) |
| 2 | 2 | Payload length, **little-endian** |
| 4 | N | Payload |

- **One V1 frame per WebSocket BINARY message.** Frames are never packed together nor split across messages. Bytes after the declared payload are ignored.
- The length field is 16 bits: a payload is at most 65535 bytes.

**One transfer at a time:** while an upload or download is active, `SU`/`SD` is answered `B`. Every transfer opcode other than `SR` is accepted only from the client that owns the transfer (only one `/wsdata` client can be connected, see [On connect](#on-connect)). The transfer is aborted when its owner disconnects or, with authentication enabled, loses its session: file closed, slot freed, and a partial **upload is removed**.

**The file system is held for the whole transfer**, from `US O` / `DS O` to the end (`UE`, `DE`) or the abort. On a shared SD card this blocks other users of the card meanwhile.

**Transfer timeout: 30 s** (`ESP3D_WS_TRANSFER_TIMEOUT_MS`). When the owner of an active transfer sends **no binary frame for 30 s**, the server aborts the transfer, as for `CM A`: file closed, file system and slot freed, partial upload removed, no reply.
- It covers a client that is still connected but stopped in the middle: a cancel that was never sent, a read error on the sender side that stops the upload without aborting it, a download whose `PD` / `DE` never comes.
- Every binary frame from the owner restarts it (`SR` too), and the start of the transfer (`US O` / `DS O`) arms it. TEXT frames and WebSocket control frames do not restart it.
- A client learns about it from its next request: `PU E` / `UE E` (no upload active), `RS` `O` (idle); a download `PD` / `NK` / `DE` is ignored.
- A client must still always end (`EU`, `DE`) or abort (`CM A`) what it started: the timeout is a safety net, not the way to finish. A client that needs more than 30 s between two frames sends `SR` meanwhile.
- A client gone without closing is freed earlier by TCP keepalive (about 20 s); a client that loses its session (authentication enabled) loses its transfer at once.

**Start / ACK status byte** (first byte of **US**, **DS**, **PU**, **UE** where applicable):

| Byte | Hex | Meaning |
|------|-----|---------|
| `O` | 0x4F | ok / idle |
| `E` | 0x45 | error |
| `B` | 0x42 | busy |
| `A` | 0x41 | abort |
| `L` | 0x4C | login required (authentication enabled, socket not authenticated) |

**Unknown status byte:** a client must treat any status byte it does not know as an error. This keeps older clients safe when they receive `L`.

**Guest refusal** (authentication enabled, socket not authenticated):

| Request | Reply |
|---------|-------|
| `SR` | `RS` with payload `L` only (1 byte, no version byte) |
| `SU` | `US` with `L` |
| `UP` | `PU` with `L` + packet_id (4B LE, `0xFFFFFFFF` if missing) |
| `EU` | `UE` with `L` |
| `SD` | `DS` with `L` |
| `PD`, `DE`, `NK`, `CM` | no reply, ignored |

---

### Frame types

#### SR — Status Request (client → ESP)

```
| S | R | 0 | 0 |
```
(hex: `53 52 00 00`)

---

#### RS — Status Response (ESP → client)

Response to **SR**. First payload byte = transfer state:

| Byte | Hex | Meaning |
|------|-----|---------|
| `O` | 0x4F | idle / ok |
| `B` | 0x42 | busy |
| `E` | 0x45 | error |
| `A` | 0x41 | abort |
| `D` | 0x44 | download ongoing |
| `U` | 0x55 | upload ongoing |

**Idle (V1):** payload = `O` (0x4F) + `1` (0x01) — protocol version byte.
```
| R | S | 2 | 0 | O | 1 |
```
(hex: `52 53 02 00 4F 01`)

Legacy servers send only `O` (1-byte payload, no version).

**Upload in progress:** `U` + path size (1) + path + file name size (1) + file name + total size (4B LE) + processed bytes (4B LE) + last packet id (4B LE)
```
| R | S | x | x | U | path_len | path... | name_len | name... | total(4) | processed(4) | last_id(4) |
```
- `path` / `name` = target of the transfer, split at its **last** `/`: the same as in **SU** (a trailing `/` on the path is dropped; a file at the root gives path `/`), except when the name of **SU** contains a `/` (then the part before it moves to the path).
- `total` = size declared in **SU**; `processed` = bytes written so far (it can exceed `total`: the size is checked only at **EU**); `last_id` = id of the last packet written, `0xFFFFFFFF` before the first one.

**Download in progress:** same layout with `D`; `path` / `name` as given in **SD**, `total` = file size, `processed` = bytes sent so far, `last_id` = id of the packet currently waiting for its **PD**.

**Login required:** `L` only (1 byte), see [Guest refusal](#binary-mode--v1-frame-format).

ESP3D-X sends no other state in **RS** (`B`, `E`, `A` are not used there). Clients must treat any other first byte as an error (see *Unknown status byte* above).

---

#### SU — Start Upload (client → ESP)

```
| S | U | x | x | path_len | path... | name_len | name... | total_size(4B LE) |
```

- `path_len` / `name_len`: 1 byte each (no NUL). Target = `path` + `/` + `name` (a trailing `/` on `path` is dropped); max 511 characters. The path starts with the file system prefix (e.g. `/fs`, `/sd`).
- The file is created or **overwritten**. The directory must already exist: the server creates no directory (`US E` otherwise). A `/` inside `name` addresses a subdirectory, with the same rule.
- `total_size` is the exact size of the file: **EU** fails if the bytes received differ (see below); it is also reported in **RS**. It is not checked before **EU**: an `UP` beyond it is still written.

**US — Upload Start ACK (ESP → client):**
```
| U | S | 1 | 0 | O |   ← transfer can start
```
`E` = malformed payload, path too long, file system not available or file cannot be opened; `B` = a transfer is already active.

---

#### UP — Upload Packet (client → ESP)

```
| U | P | x | x | packet_id(4B LE) | data... |
```
- Data per packet: up to `ESP3D_WS_TRANSFER_PACKET_SIZE` (1024) bytes recommended; the frame length field allows more.
- `packet_id` starts at **0** and increases by 1 per packet.
- **Resend:** a packet with the same id as the last written one is acknowledged again (`O`) **without** being written twice — a client that missed a **PU** (lost, timeout) resends it and the upload goes on.
- **Out of sequence:** any other id (gap, older packet) is refused with `PU E` + that id and is not written; the upload stays active, so the client can send the expected packet or abort.
- Send the next **UP** only after the **PU** of the previous one.

**PU — Packet Upload ACK (ESP → client):**

Success (5 bytes): `O` + packet_id (4B LE)
```
| P | U | 5 | 0 | O | id | id | id | id |
```

Error (5 bytes): `E` + packet_id (4B LE). If UP payload was too short to contain an id, id = `0xFFFFFFFF`.
```
| P | U | 5 | 0 | E | id | id | id | id |
```
Clients should treat **PU** with length 1 and `E` only as legacy (pre-correlation).

`E` is returned when no upload is active for this client, when the packet is out of sequence (upload still active), or when the write fails — in that last case the upload is **aborted** (file closed and removed, slot freed).

---

#### EU — End Upload (client → ESP) / UE — Upload End ACK (ESP → client)

```
| E | U | 0 | 0 |
| U | E | 1 | 0 | O |
```
`O` = file closed, transfer finished; `E` = no upload active for this client, or the bytes received differ from the `total_size` of **SU** — the upload is then **aborted** (file removed, slot freed).

---

#### SD — Start Download (client → ESP)

```
| S | D | x | x | path_len | path... | name_len | name... |
```
Same path rules as **SU**. No size field (extra bytes are ignored).

**DS — Download Start ACK (ESP → client):**
```
| D | S | 5 | 0 | O | file_size(4B LE) |   ← transfer starts
```
`E` (1 byte) = malformed payload, path too long, file system not available or file not found; `B` (1 byte) = a transfer is already active.

The server sends the first **DP** right after **DS**, without waiting.

---

#### DP — Download Packet (ESP → client)

```
| D | P | x | x | packet_id(4B LE) | data... |
```
- `packet_id` starts at **0** and increases by 1 per packet; data = up to 1024 bytes (`ESP3D_WS_TRANSFER_PACKET_SIZE`), only the last packet is shorter.
- The next **DP** is sent only after the **PD** of the current one (stop-and-wait).

**PD — Packet Download ACK (client → ESP):**
```
| P | D | 5 | 0 | O | id | id | id | id |
```
- `O` with the id of the current packet → the server sends the next packet (or **ED**).
- Any other status, or a wrong id → the download is **aborted** silently (no **ED**, no reply).

---

#### NK — Retransmit Request (client → ESP, download)

```
| N | K | 4 | 0 | packet_id(4B LE) |
```
Part of V1: a server must implement it.
- **Client:** when a **DP** does not carry the expected id (previous id + 1), it sends **NK** with the expected id instead of **PD**.
- **Server:** restarts the download from `packet_id` (file offset `packet_id × 1024`) and sends that **DP** again; the sequence then continues normally. Any id is accepted, also a later one; an id past the end of the file gives **ED**. Ignored when no download is active for this client.

---

#### ED — End Download (ESP → client) / DE — Download End ACK (client → ESP)

```
| E | D | 0 | 0 |
| D | E | x | x | ... |
```
**ED** has no payload; it follows the **PD** of the last packet (an empty file gives **DS** then **ED** directly). **DE** closes the file and frees the transfer slot; its payload is ignored. Until **DE** arrives the download stays active (**RS** answers `D`).

---

#### CM — Command (client → ESP)

```
| C | M | 1 | 0 | cmd |
```

| Code | Hex | Meaning |
|------|-----|---------|
| `A` | 0x41 | abort |

Abort frame:
```
| C | M | 1 | 0 | A |
```
- Accepted only from the client that owns the active transfer; ignored otherwise (and when idle).
- The transfer is aborted at once (file closed, slot freed). **No reply** is sent: no **UE**/**ED**. An aborted upload **removes** the partly written file (same as ESP3D); an aborted download leaves its source file untouched.
- Unknown command codes are ignored.

---

### Capability probe

Clients **must** assume no binary file-transfer support until check **(2)** succeeds, even if **(1)** succeeded.

1. After WebSocket is open, consume the **mandatory welcome TEXT** frame.
2. Send binary **SR** with empty payload (header only: `S`, `R`, length `0` LE).
3. Wait for a binary response (recommended timeout: **2–5 s**).
4. Interpretation:
   - No binary `RS` before timeout → **no binary support** (wrong endpoint/subprotocol or old firmware).
   - Binary `RS` with non-empty payload → binary status channel present; first payload byte = transfer state.
   - Idle (`O`), payload ≥ 2 bytes: byte 1 = protocol version; value `1` = V1 as defined here.
   - Idle (`O`), payload 1 byte: legacy server — clients may still attempt V1 but explicit version byte is preferred.

---

### Server implementation guide

**Connection:**
- Path: `/wsdata` (distinct from `/ws`).
- Subprotocol: negotiate `esp3d-v1` only — one subprotocol per endpoint, a library limit (see [One subprotocol per endpoint](#one-subprotocol-per-endpoint-library-limit)).
  - **ESP-IDF behavior (ESP3D-X):** the handshake is accepted whatever the client offers. The reply carries `Sec-WebSocket-Protocol: esp3d-v1` only when the client offered it. A client offering no subprotocol gets the full channel (TEXT + V1 binary); a client offering only other names gets no header and closes the connection itself (standard clients: browsers, Python `websockets`).
  - **arduinoWebSockets behavior (ESP3D):** the handshake is accepted whatever the client offers. The reply carries `Sec-WebSocket-Protocol: esp3d-v1` as soon as the client offered any name, without comparing it; a client offering only other names therefore receives a name it did not offer and closes the connection itself.
  - **ESP-IDF 5.4.3 pitfall:** `httpd_ws_get_response_subprotocol()` compares only the first 4 characters (`sizeof` of a pointer), so `esp3d-v2` would be accepted as `esp3d-v1`. A future subprotocol name must differ in its first 4 characters, or be checked by the firmware itself.
- Send one TEXT welcome frame immediately after accept.
- Answer WebSocket ping / close control frames (ESP-IDF: `handle_ws_control_frames = false` lets httpd do it; with `true` the handler must answer them itself).

**Minimum V1 behavior:**

1. **SR → RS** — idle: `O` + version `1` (2-byte payload). Upload/download in progress: state byte + path + name + total + processed + last packet id.
2. **Upload sequence** — accept **SU**, **UP**, **EU**; reply **US**, **PU** (5-byte payload), **UE**; ids from 0; resent **UP** with the last id is re-acknowledged, not rewritten; out-of-sequence **UP** → `PU E`; **EU** with a size different from **SU** → `UE E` and partial file removed.
3. **Download sequence** — accept **SD**; reply **DS** with file size, then **DP** (ids from 0) / **ED**; client sends **PD** / **DE**; **NK** restarts from a packet id.
4. **Concurrency** — one `/wsdata` client at a time (a second connection gets `error: another client is already connected` and is closed; dead connections are freed by TCP keepalive); one active transfer; return `B` on **US**/**DS** while busy; transfer opcodes are accepted only from the owner; abort the transfer (and remove a partial upload) when the owner disconnects, or sends no binary frame for 30 s.
5. **Text channel** — same socket carries TEXT frames for `[ESP720]`/`[ESP740]` and G-code.

**Error handling (ESP3D-X):**
- Unknown opcode, frame shorter than 4 bytes, or length field larger than the frame: logged and dropped, no reply.
- Payload too short: `E` on the ACK when the step has one (**US**, **PU**, **UE**, **DS**); **PD**, **NK**, **CM** are ignored.

### Testing

```bash
python tools/websocket/ws_transfer_test.py --host <ip> --port <port> status
python tools/websocket/ws_transfer_test.py --host <ip> --port <port> roundtrip <file> /fs
python tools/websocket/ws_transfer_test.py --host <ip> --port <port> timeout /fs
```

Browser: `tools/websocket/wsterm.html` (ESP3D and ESP3D-X repositories) — profile **Data /wsdata (V1 tools)**.
Other utilities: ESP3D-X repository, `docs/guides/tools.md`.

### Reference implementations

- **ESP3D-X** server: `main/modules/websocket_server/esp3d_ws_data_service.cpp` / `.h`. Constants: `WS_OP_*`, `WS_STATUS_*`, `WS_BINARY_PROTOCOL_V1`. Packet size: `ESP3D_WS_TRANSFER_PACKET_SIZE`.
- **ESP3D** server: `esp3d/src/modules/websocket/websocket_server.cpp` / `.h`. Same constants: `ESP3D_WS_TRANSFER_PACKET_SIZE`, `ESP3D_WS_TRANSFER_TIMEOUT_MS`.

### Client note (ESP3D-X)

The pendant's WebSocket **client** build targets text streaming to the CNC; it does **not** implement the V1 binary file-transfer client. Third-party servers on the machine tool can implement this document so PC or phone clients perform file transfer over `ws://`.

---

*Document updated 2026-04-17 — merged from `websockets_protocol.md` and `esp3d_websocket_protocol_v1.md`*
*Updated 2026-11-29 — aligned on the ESP3D-X implementation: SD without size, DS with size, NK, packet numbering, CM abort owner-only, little-endian length in every frame drawing. Then, same day: RS during a transfer carries path + name again (implemented), aborted upload removes the partial file, UP sequence check, EU size check, NK part of V1 (not optional), one `/wsdata` client at a time + `session expired` + wrong password keeps the level (aligned on ESP3D). ESP3D still answers RS with state + `1` during a transfer; it will align later.*
*Updated 2026-11-29 (review pass) — behavior that was only in the code is now written down: `/ws` single client and id exchange, `PING` detection, units, line endings; `/wsdata` welcome forms, line buffer (512 bytes, `\r\n`), TEXT routing, one V1 frame per message, file system held, existing directory required, RS path split, NK any id. Fixed: `/wsdata` now answers WebSocket ping / close control frames. Added: 30 s transfer inactivity timeout (stalled client: transfer aborted, partial upload removed).*
*Updated 2026-11-29 (ESP3D answer, `discussions-consensus/`) — `/ws`: `PING:` is read-only (no session refresh), `PONG` when `[ESP510]HTTP=0` (was `PING:0:0`, which disconnected the WebUI), closing rule on expiry, TEXT commands = ESP3D difference. `/wsdata`: welcome ends with `\n`, empty lines ignored for every client, server TEXT frames always valid UTF-8. Then (second ESP3D answer): welcome names the server firmware, ESP3D flush delay noted as a difference.*
*Updated 2026-12-01 — ESP3D implements the complete V1 binary protocol (`esp3d/src/modules/websocket/websocket_server.cpp`): download (`SD`/`DS`/`DP`/`PD`/`NK`/`ED`/`DE`), `RS` with path + name + total + processed + last id during a transfer, `UP` resend / sequence check, `EU` size check, partial upload removed on abort, existing directory required, 30 s transfer timeout. Same constants: `ESP3D_WS_TRANSFER_PACKET_SIZE`, `ESP3D_WS_TRANSFER_TIMEOUT_MS`. Same day (ESP3D-X subprotocol note): one subprotocol per endpoint, ESP-IDF and arduinoWebSockets handshake replies, client rules.*
*Updated 2026-12-04 — realtime commands on `/wsdata` TEXT and HTTP `/command`: start of a line only, `0xC2` UTF-8 prefix dropped (ESP3D-WEBUI note, ESP3D-X note `esp3dx_note_realtime_rx_2026-12-04.md`). ESP3D applies the start-of-line rule too; the extended range is still being discussed. The ESP3D and ESP3D-X copies are merged into this master copy, kept in esp3d.io.*
*Updated 2026-12-04 (later) — extended range decided by the maintainer: `0x80`–`0xA4` for both servers (`0xA5`–`0xBF` are text). The `0xC2` pair is realtime only when sent alone (starts the line and ends the frame), so `¡` `¢` `£` `¤` stay text; HTTP `cmd` must be exactly the pair. Note `esp3dx_note_spec_realtime_range_2026-12-04.md`. Then ESP3D applies the "ends the frame" condition too (note `esp3d_answer_esp3dx_realtime_rx_2026-12-04.md`): the ESP3D difference about it is removed.*

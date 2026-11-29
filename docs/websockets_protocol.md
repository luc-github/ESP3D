 # WebSocket Protocol

There are **two separate WebSocket endpoints** on the same HTTP port. They use **different URI paths and subprotocols**; a client **must** use the correct pair. Negotiating the wrong subprotocol or path means the connection is handled by the **wrong** service — file transfer will **not** work.

| Endpoint | Typical URI | Subprotocol (`Sec-WebSocket-Protocol`) | Role |
|----------|-------------|----------------------------------------|------|
| **Terminal / WebUI** | **`/ws`** | **`webui-v3`** | **BINARY** = raw machine/serial bytes (no V1 header). **TEXT** = `PING`, `NOTIFICATION:`, `currentID:`, etc. |
| **Data (external tools)** | **`/wsdata`** | **`esp3d-v1`** | ESP commands + G-code in **TEXT**; **BINARY** = V1 status and file upload/download (`SR`, `SU`, …). |

**Common mistake:** sending V1 binary opcodes on `/ws`. The server treats binary as stream data, not file-transfer frames — **transfers are impossible on that socket by design**.

## Subprotocols vs capabilities

Both endpoints use the same WebSocket transport (HTTP upgrade, TEXT and BINARY frames). What changes is which service handles the connection — fixed by URI path and negotiated subprotocol — and therefore what each frame type means.

| Subprotocol (with path) | TEXT frames | BINARY frames | File transfer (V1) |
|-------------------------|-------------|---------------|--------------------|
| **`webui-v3`** on **`/ws`** | WebUI protocol (`PING`, `NOTIFICATION:`, …), G-code / commands | Machine / serial stream (raw bytes, no V1 header) | **No** — do not send `SR`/`SU`/… here |
| **`esp3d-v1`** on **`/wsdata`** | ESP commands (e.g. `[ESP720]`), G-code relay | V1 — status (`SR`/`RS`) and upload/download framing | **Yes** |

## Implementation differences: ESP-IDF vs Arduino

Depending on the underlying HTTP server framework, the deployment of these two endpoints differs:

- **ESP-IDF (`httpd_ws`)**: Both `/ws` and `/wsdata` operate on the **same HTTP port** (port 80). The server routes connections to the correct handler strictly based on the requested URI path.
- **Arduino (`WebSocketsServer`)**: The server cannot natively multiplex WebSockets on the main HTTP port 80. Instead, ESP3D creates **two separate TCP listeners on different ports**. Typically, the Terminal WebSocket uses `HTTP_PORT + 1` (e.g., 81), and the Data WebSocket uses the port configured in settings (`ESP_WEBSOCKET_PORT`, **8282** by default). The URI path (`/ws` vs `/wsdata`) is ignored; the client must connect to the correct **port** directly.

The authentication rules below are the same for both implementations: they only depend on the endpoint (`/ws` or `/wsdata`), not on the port or the server framework.

### Authentication domains

When authentication is enabled, the two endpoints are **separate authentication domains**:

| Endpoint | Authentication | Scope |
|----------|----------------|-------|
| `/ws` | WebUI HTTP session cookie, checked at handshake | WebUI terminal and machine stream |
| `/wsdata` | `pwd=` on an ESP command sent on the socket, **per socket** | External tools: commands, G-code, V1 binary transfers |

A WebUI session never authenticates `/wsdata`, and a `/wsdata` login never creates a WebUI session.

---

## 1. Terminal WebSocket — `/ws`, subprotocol `webui-v3`

### Authentication

When authentication is enabled, the handshake must carry a valid WebUI session cookie (`ESPSESSIONID=<sessionId>`, set by the HTTP login). The browser sends it automatically because the WebSocket uses the same host as the WebUI. Without a valid session, the server **rejects the handshake**: the connection is not opened and the already connected client is not affected.

The socket is revoked when its session ends: on WebUI logout (`/login?DISCONNECT=YES` or `[ESP500]LOGOUT`) the server closes it immediately; on session expiry the server closes it when it receives the next frame from the client (the session of the handshake cookie is checked on every received frame; a `PING:<sessionId>` is answered `PING:0:<timeout>` before closing). A server may check more often (before each send, periodically); ESP3D-X does.

When authentication is disabled, no cookie is needed.

### Text mode

Reserved messages between WebUI and ESP. Format: `<label>:<message>`

**ESP → WebUI:**

- `currentID:<id>` — sent on connect; last used ID, becomes the active ID.
- `activeID:<id>` — broadcast when a new client connects; clients without this ID should close.
- `PING:<time left>:<time out>` — **when authentication is enabled and the HTTP session timeout is not 0**: answer to `PING:<sessionId>`, for the session of the socket (the cookie of the handshake; the id after `PING:` is not used). The `PING:` is **read-only**: it does not restart the session, only HTTP requests do, so the WebUI "keep connected" dialog can show and the `[ESP510]HTTP=` timeout applies to an open page.
- `PONG:<server_millis>` — every other case: authentication disabled, HTTP session timeout 0 (no expiry: never `PING:0:0`, the WebUI disconnects on a time left of 0), or bare `PING` without `:`. Monotonic millisecond value.
- The server always answers a `PING`. The answers have no line ending. `<time left>`, `<time out>` and `<server_millis>` are in milliseconds.
- `ERROR:<code>:<message>` — upload error; informs client to stop uploading when HTTP cancellation is not possible.
- `NOTIFICATION:<message>` — forwards `[ESP600]` message to WebUI toast system.
- `SENSOR: <value>[<unit>] <value2>[<unit2>] …` — sensor data (e.g. DHT22).

**WebUI → ESP:**

- `PING:<sessionId>` — heartbeat sent by the WebUI every 5 s, with or without authentication (`none` when there is no cookie). Never forwarded to the machine. A TEXT frame that starts with `PING` is the heartbeat; it must be sent alone in its frame.
- ESP3D ignores any other TEXT on `/ws` (the WebUI sends commands over HTTP). ESP3D-X runs it as commands / G-code (see [differences](#esp3d--esp3d-x-differences)).

The WebUI "keep connected" button sends `GET /command?PING=Yes`: any value is a ping, answered with an empty `200`, never forwarded to the machine. It restarts the HTTP session like any authenticated HTTP request.

### Keepalive / heartbeat

- Clients should read TEXT frames from the server (`PONG:…`, `currentID`, stream lines, etc.).
- Clients must answer WebSocket protocol **ping** frames with a **pong** (RFC 6455; browsers and standard libraries do it automatically). A server may close a client that stops answering pings, to free dead connections (see [Connections](#connections)).
- On **ESP-IDF 5.4.x**, WebSocket `DATA` handlers may see `req->content_len == 0` while a TEXT frame is still pending; the firmware must use `httpd_ws_recv_frame()` to read it, otherwise client `PING` is never handled and heartbeats fail.

### Binary mode — machine stream (not V1)

**ESP → client:** payloads are **raw bytes** from the CNC/serial stream forwarded to the WebUI. There is **no** application header — not the 4-byte `opcode + u16 length` layout used on `/wsdata`.

**How the embedded WebUI decodes binary** (`embedded/src/index.js`): each byte mapped with `String.fromCharCode(byte)` (ISO-8859-1 style). Buffered until `\n` (0x0A) or `\r` (0x0D), then flushed as a line to the console.

**Client → ESP:** inbound binary on `/ws` is **not interpreted** (stub). User commands and G-code are sent as TEXT frames with `\n`/`\r` line discipline.

**Debugging:** use [`tools/websocket/wsterm.html`](../tools/websocket/wsterm.html) — profile **WebUI /ws (stream)**.

---

## 2. Data WebSocket — `/wsdata`, subprotocol `esp3d-v1`

This endpoint carries the **ESP3D WebSocket Protocol V1**: binary file-transfer and status frames, plus a text channel for ESP commands.

### Scope

| In scope | Out of scope |
|----------|-------------|
| Binary frames: status, upload, download, abort | Terminal WebSocket (`webui-v3`) |
| Text channel on the same socket (ESP commands, listings) | HTTP upload / WebDAV |
| Ordering, timeouts, capability probe | WebUI session cookie (used by `/ws` only) |
| Authentication with `pwd=` on the text channel (when enabled) | |

### Authentication

**Authentication disabled:** after connect, the client reads the welcome TEXT frame, then may send binary **SR**, text commands or G-code without any extra step.

**Authentication enabled:** every new connection starts as **guest**. A guest can only:
- receive the welcome frame and authentication errors;
- send ESP commands (`[ESPxxx]`), to authenticate.

Everything else is refused until the client is authenticated:
- TEXT that is not an ESP command (G-code, free text) and realtime commands (`?`, `!`, `~`, 0x18…): refused with a TEXT error `error: authentication required, use [ESP500] pwd=<password>`;
- **every** binary opcode (`SR`, `SU`, `UP`, `EU`, `SD`, `PD`, `DE`, `CM`): refused with the status byte `L` (login required, see [Frame types](#frame-types)). The refusal happens **before** any change of transfer state, file system or machine;
- machine / serial stream output and transfer data are **not sent** to a guest.

**Login:** any ESP command carrying a valid `pwd=<user or admin password>` authenticates the socket. The recommended form is `[ESP500]`, because it answers the resulting level:

```text
[ESP500] pwd=<password>\n      →  user   (or admin)
```

- A wrong password returns an explicit error, and the socket keeps its current level.
- `[ESP500]LOGOUT` sets the socket back to guest (answer `guest`).
- The authentication only applies to the socket that sent the command (**per socket**), and lasts until it disconnects. A reconnection always starts as guest.
- Passwords are sent in clear text, like the HTTP login.

**Session lifetime:** the authentication lasts until disconnection, `[ESP500]LOGOUT`, or session expiry. The expiry delay is implementation-dependent: in ESP3D it is the `stream session timeout` setting (`[ESP510]STREAM=<minutes>`, 0 = no expiry, default), counted from the last frame (TEXT or BINARY) received from the client; on expiry the server sends `session expired`. Clients must be ready to receive `session expired`, `error: authentication required` or status `L` at any time, and then authenticate again.

**Transfer and session:** a transfer belongs to the session of its socket. When the socket loses its authentication (`[ESP500]LOGOUT`, expiry) or disconnects, the server aborts the ongoing transfer at once: file closed, file system and transfer slot freed, no reply.

### Protocol version

V1 is identified explicitly when the server answers SR while idle: see [Capability probe](#capability-probe) below. Future revisions may increment the version byte or add opcodes; clients must ignore unknown opcodes if they only need a subset.

### Two client checks

| Step | What it validates | Failure means |
|------|-------------------|---------------|
| **(1) WebSocket handshake** | TCP + HTTP upgrade to `/wsdata` with `esp3d-v1` negotiated | Wrong host/port, 404, subprotocol rejected — no data channel |
| **(2) Status command SR → RS** | After socket open (and login if authentication is enabled), send binary **SR** and receive **RS** within timeout | Endpoint open but no V1 binary handler — **do not infer V1 from handshake alone**. `RS` with `L` means login required, not missing V1 support |

### Connections

- `/wsdata` accepts **one client** at a time (ESP3D and ESP3D-X). A second client is refused with a TEXT error `error: another client is already connected`, then closed; the first client is not affected. The message is sent just before the close: a client that closes first may not see it, and must then treat the close itself as the refusal.
- The authentication is kept **per socket**: a new connection never inherits or erases the level of another socket, and output is filtered per recipient.
- Clients must answer WebSocket **ping** frames (RFC 6455). The server **may** close a client that misses several pings, so that a dead connection does not keep the slot. ESP3D does this, with a delay of about 15 s: after a network loss, a client may have to wait this delay before it can reconnect.

### On connect

The server sends **one** welcome TEXT frame first: `Welcome to <firmware> V<version>.\n`, or with authentication enabled `Welcome to <firmware> V<version>, please enter a command with credentials.\n`. `<firmware>` is the server firmware name (`ESP3D`, `ESP3D-X`) and `<version>` its version, for example `Welcome to ESP3D V3.1.4.\n`. Clients must **read** it before assuming the next message is a command reply, and must not parse it beyond the `Welcome` prefix. The welcome is not a proof of authentication.

### Text mode

Used for ESP commands and G-code relay (e.g. `[ESP720]` list flash, `[ESP740]` list SD). Answers to TEXT commands and machine output are sent in **TEXT** frames; **BINARY** frames are only V1 frames. Every server TEXT frame is valid UTF-8 (browsers and most libraries close the connection on an invalid frame). A server never splits a multi-byte character across two frames: an incomplete sequence at the end of a frame is kept for the next frame. Bytes from the machine that are not valid UTF-8 are replaced by a substitute character; Both firmwares use `?`. Use **`json=yes`** for directory listings — one JSON object, faster and unambiguous. Plain-text listings end with `Total:…` / `Available:…` lines without a final `ok`.

**Line termination:** client TEXT is accumulated until `\n` or `\r`; each one ends a line. A line may span several frames and one frame may carry several lines. A frame without a line ending is received but does not run the command yet (ESP3D: pending bytes without a line ending are processed after a short flush delay). Tools should send `[ESP720]…\n`.

**Empty lines:** empty and whitespace-only lines (spaces, tabs, `\r`, `\n`) are dropped for every client: no answer, not forwarded to the machine, no refusal for a guest, not counted as activity. So `\r\n` is harmless.

**Flash paths:** `[ESP720]` takes paths relative to the flash logical root; use `/` for root.

### Binary mode — V1 frame format

Packet data size defaults to **1024 bytes** (`ESP3D_WS_TRANSFER_PACKET_SIZE`).

All frames share the same header:

| Offset | Size | Content |
|--------|------|---------|
| 0 | 2 | Opcode ASCII (e.g. `SR`, `RS`) |
| 2 | 2 | Payload length, **little-endian** |
| 4 | N | Payload |

**Start / ACK status byte** (first byte of **US**, **DS**, **PU**, **UE** where applicable):

| Byte | Hex | Meaning |
|------|-----|---------|
| `O` | 0x4F | ok / idle |
| `E` | 0x45 | error |
| `B` | 0x42 | busy |
| `A` | 0x41 | abort |
| `L` | 0x4C | login required (authentication enabled, socket not authenticated) |

**Unknown status byte:** a client must treat any status byte it does not know as an error. This keeps older clients safe when they receive `L`.

**Guest replies** (authentication enabled, socket not authenticated), same frame layout as the normal replies:

| Request | Reply |
|---------|-------|
| `SR` | `RS` with payload `L` only (1 byte, no version byte) |
| `SU` | `US` with `L` |
| `UP` | `PU` with `L` + packet_id (4B LE, `0xFFFFFFFF` if missing) |
| `EU` | `UE` with `L` |
| `SD` | `DS` with `L` |
| `PD`, `DE`, `CM` | no reply, ignored |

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
| `L` | 0x4C | login required — payload is `L` only |

**Idle (V1):** payload = `O` (0x4F) + `1` (0x01) — protocol version byte.
```
| R | S | 0 | 2 | O | 1 |
```
(hex: `52 53 02 00 4F 01`)

Legacy servers send only `O` (1-byte payload, no version).

**Error:** `E` + 1-byte error code + 1-byte string size + string
```
| R | S | x | x | E | code | len | string... |
```

**Upload in progress:** `U` + path size + path + filename size + filename + total size (4B LE) + processed bytes (4B LE) + last packet id (4B LE)

**Download in progress:** same layout as upload with `D`.

---

#### SU — Start Upload (client → ESP)

```
| S | U | x | x | path_len | path... | name_len | name... | total_size(4B LE) |
```

**US — Upload Start ACK (ESP → client):**
```
| U | S | 0 | 1 | O |   ← transfer can start
```

---

#### UP — Upload Packet (client → ESP)

```
| U | P | x | x | packet_id(4B LE) | data... |
```

**PU — Packet Upload ACK (ESP → client):**

Success (5 bytes): `O` + packet_id (4B LE)
```
| P | U | 0 | 5 | O | id | id | id | id |
```

Error (5 bytes): `E` + packet_id (4B LE). If UP payload was too short to contain an id, id = `0xFFFFFFFF`.
```
| P | U | 0 | 5 | E | id | id | id | id |
```
Clients should treat **PU** with length 1 and `E` only as legacy (pre-correlation).

---

#### EU — End Upload (client → ESP) / UE — Upload End ACK (ESP → client)

Standard end-of-transfer exchange. First byte of **UE** uses `O`/`E`/`B`/`A`/`L`.

---

#### SD — Start Download (client → ESP)

```
| S | D | x | x | path_len | path... | name_len | name... | total_size(4B LE) |
```

**DS — Download Start ACK (ESP → client):**
```
| D | S | 0 | 1 | O |   ← transfer can start
```

---

#### DP — Download Packet (ESP → client)

```
| D | P | x | x | packet_id(4B LE) | data... |
```

**PD — Packet Download ACK (client → ESP):**
```
| P | D | 0 | 5 | O | id | id | id | id |
```

---

#### ED — End Download (ESP → client) / DE — Download End ACK (client → ESP)

Standard end-of-download exchange.

---

#### CM — Command (client → ESP)

```
| C | M | 0 | 1 | cmd |
```

| Code | Hex | Meaning |
|------|-----|---------|
| `A` | 0x41 | abort |

Abort frame:
```
| C | M | 0 | 1 | A |
```

---

### Capability probe

Clients **must** assume no binary file-transfer support until check **(2)** succeeds, even if **(1)** succeeded.

1. After WebSocket is open, consume the **mandatory welcome TEXT** frame.
2. If authentication is enabled (or may be): send `[ESP500] pwd=<password>\n` and check that the answer is `user` or `admin`. A client that does not know whether authentication is enabled may skip this step and do it only when step 4 returns `L`.
3. Send binary **SR** with empty payload (header only: `S`, `R`, length `0` LE).
4. Wait for a binary response (recommended timeout: **2–5 s**).
5. Interpretation:
   - No binary `RS` before timeout → **no binary support** (wrong endpoint/subprotocol or old firmware).
   - `RS` with `L` → **login required**: authenticate (step 2), then send **SR** again. It is not a "no V1" answer.
   - Binary `RS` with non-empty payload → binary status channel present; first payload byte = transfer state.
   - Idle (`O`), payload ≥ 2 bytes: byte 1 = protocol version; value `1` = V1 as defined here.
   - Idle (`O`), payload 1 byte: legacy server — clients may still attempt V1 but explicit version byte is preferred.

---

### Server implementation guide

**Connection:**
- Path: `/wsdata` (distinct from `/ws`).
- Subprotocol: negotiate `esp3d-v1`. Reject clients offering only `webui-v3` for this URI.
- Send one TEXT welcome frame immediately after accept.

**Authentication (when enabled) — required for every implementation:**

1. Every new socket starts as guest; a reconnection never restores a previous authentication.
2. Authentication is per socket; a socket never benefits from another socket's login, and `/ws` and `/wsdata` never share authentication.
3. Any ESP command with a valid `pwd=` authenticates the socket; a wrong password returns an explicit error.
4. Before handling TEXT that is not an ESP command, a realtime command or **any** binary opcode, check the socket level; refuse a guest **before** changing transfer state, file system or machine (TEXT error / status `L`).
5. Never send machine / serial stream output or transfer data to a guest socket; check the recipient on every send / broadcast, not "at least one client is authenticated".
6. When a socket loses its authentication (logout, expiry), abort its ongoing transfer at once (file closed, file system freed).
7. When authentication is disabled, keep the behavior unchanged (no login, `SR` public).

**Minimum V1 behavior:**

1. **SR → RS** — idle: `O` + version `1` (2-byte payload). Upload/download in progress: state byte + path + filename + sizes.
2. **Upload sequence** — accept **SU**, **UP**, **EU**; reply **US**, **PU** (5-byte payload), **UE**.
3. **Download sequence** — accept **SD**; reply **DS** with file size, then **DP** / **ED**; client sends **PD** / **DE**.
4. **Concurrency** — one active transfer per connection; return `B` on **US**/**DS** if busy.
5. **Text channel** — same socket carries TEXT frames for `[ESP720]`/`[ESP740]` and G-code.

**Error handling:**
- Invalid opcode: log/drop; optional TEXT error is product-specific.
- Payload too short: respond with `E` on the relevant ACK if the protocol defines one for that step.

### Testing

```bash
python tools/websocket/ws_transfer_test.py --host <ip> --port <port> status
python tools/websocket/ws_transfer_test.py --host <ip> --port <port> roundtrip <file> /fs
```

Browser: [`tools/websocket/wsterm.html`](../tools/websocket/wsterm.html) — profile **Data /wsdata (V1 tools)**.
Other utilities: [`docs/guides/tools.md`](../guides/tools.md).

### Reference implementation

- ESP3D-X (ESP-IDF) server: `main/modules/websocket_server/esp3d_ws_data_service.cpp` / `.h`
- Constants: `WS_OP_*`, `WS_STATUS_*`, `WS_BINARY_PROTOCOL_V1`
- Packet size: `ESP3D_WS_TRANSFER_PACKET_SIZE`
- ESP3D (Arduino) server: `esp3d/src/modules/websocket/websocket_server.cpp` / `.h`

### ESP3D / ESP3D-X differences

The protocol rules above are common. These points are implementation choices and may differ:

| Topic | ESP3D (Arduino) | ESP3D-X (ESP-IDF) |
|-------|-----------------|-------------------|
| Ports | `/ws` on HTTP port + 1 (81), `/wsdata` on `ESP_WEBSOCKET_PORT` (8282) | `/ws` and `/wsdata` on the HTTP port (80) |
| Dead connections | `/ws` and `/wsdata`: WebSocket ping every 5 s, closed after 2 missed pongs; telnet: TCP keepalive | TCP keepalive (httpd `keep_alive_*`), idle 10 s + 2 × 5 s |
| `/ws` TEXT | Only `PING` is handled, other TEXT is ignored (the WebUI sends commands over HTTP) | Commands and G-code are run |

### Client note

The pendant's WebSocket **client** build targets text streaming to the CNC; it does **not** implement the V1 binary file-transfer client. Third-party servers on the machine tool can implement this document so PC or phone clients perform file transfer over `ws://`.

---

*Document updated 2026-04-17 — merged from `websockets_protocol.md` and `esp3d_websocket_protocol_v1.md`*
*Updated 2026-11-03 — authentication of `/ws` and `/wsdata`, status `L`, connection rules*
*Updated 2026-11-29 — UTF-8 TEXT frames (no split character), transfer aborted when the socket loses its session, one `/wsdata` client on both firmwares, differences table*

# ESP3D-Embedded-WebPage

Embedded WebPage used in [ESP3D.io](https://github.com/luc-github/ESP3D) projects.

A small single-page web interface (console, file system, firmware update) built with
webpack, designed to be embedded in the firmware of ESP3D-based boards. It also ships
a mock server that emulates the firmware endpoints, so the page can be developed and
tested without any hardware.

## Features

- **Terminal**: live console output over WebSocket, a custom command input (sent to
  `/command`), an autoscroll toggle, and the last 300 messages kept in memory.
- **FileSystem**: browse directories, upload files (with progress bar), open/download
  files, delete files and directories, create directories, and a space-usage meter.
  The panel is rooted at the firmware `HostPath` when reported (e.g. `/www` on
  grblHAL); when there is no flash FS but an SD card, it uses `/sdfiles` instead.
- **Firmware update**: upload a `.bin` firmware (40-second restart countdown); an
  optional **UI Resources** target appears when the firmware reports
  `WebUpdateResources: Enabled` (uploads to `/updatefw?partition=ui_resources`).
- **Login**: a modal appears on `401` responses; the mock accepts `admin` / `admin`;
  *Disconnect* logs out.
- **WebSocket**: Synchronous mode connects to the IP/port reported by the firmware,
  Asynchronous mode to `/ws` on the page host; subprotocol `webui-v3`. Connection
  loss and takeover by another client are handled.
- The version link opens the board `/config` page, and the page title follows the
  reported hostname.

## Setup

Tested with Node.js v24.23.0 and npm 12.2.3:

```bash
node -v   # v24.23.0
npm -v    # 12.2.3
npm install
```

## Build

One page is built per firmware target (`config/targets.js`): `esp3d`, `esp3dx`,
`esp3dlib`, `grblhal`. The targets differ only by the links of the menu buttons.

```bash
npm ci                    # clean install from package-lock.json
npm run buildall          # every target (same as npm run build / npm run pack)
npm run esp3d             # one target (also esp3dx, esp3dlib, grblhal)
npm run build -- --target esp3dx --out dist/esp3dx
```

Each target is built into `dist/<target>/` (or `--out <dir>`, single target only):

| File | Content |
| --- | --- |
| `index.html.gz` | single-file page (inlined, minified JS/CSS), gzip - the file the firmware embeds |
| `index.html.br` | same page, brotli |
| `favicon.ico.gz` | `assets/favicon.ico`, gzip |

The plain `index.html` is removed after the build. Nothing outside this
repository is written, unless `--copy-to <dir>` (or the `EMBEDDED_COPY_TO`
environment variable) is given: `index.html.gz` and `favicon.ico.gz` are then
also copied into `<dir>` (e.g. a firmware staging folder). `npm run
convert-assets` re-runs that post-build step alone (`node
config/buildassets.js [--target <id>] [--out <dir>] [--copy-to <dir>]`).

### Use as a submodule

The repository is used as a git submodule by the firmware (`embedded/` in
ESP3D and ESP3D-X). The firmware build runs, inside the submodule, `npm ci` and
the build of its own target, then reads `dist/<target>/index.html.gz`:

| Firmware | Command (in the submodule) | Read by the firmware |
| --- | --- | --- |
| ESP3D | `npm run esp3d` | `dist/esp3d/index.html.gz` -> `esp3d/src/modules/http/embedded.h` |
| ESP3D-X | `npm run build -- --target esp3dx --out dist/esp3dx` | `dist/esp3dx/index.html.gz`, `favicon.ico.gz` -> `main/embedded/` |

Keep the gzip page small: it is stored in the ESP flash (ESP3D-X fails its
build at 15 KB). `python tools/release_bundle_sizes.py` writes the size per
target into `dist/BUNDLE_SIZES.md`.

## Development

```bash
npm run dev
```

Starts the mock server and the webpack dev server together, then opens
<http://localhost:8088>. The dev server (port 8088) proxies every request to the
mock (port 8080), so the page talks to the mock APIs.

### Parameters

| Command | Effect |
| --- | --- |
| `npm run dev` | Plain HTTP dev mode at <http://localhost:8088> |
| `npm run dev secure` | HTTPS mode at <https://localhost:8443> (requires Caddy, see below) |
| `npm run dev root=www` | Mock server serves the page from HostPath `/www` (fixtures in `server/public/www/`) |
| `npm run dev auth` | Mock server requires authentication (`admin` / `admin`) |

The parameters can be combined in any order, e.g.:

```bash
npm run dev secure root=www auth
```

### Secure mode (HTTPS)

`secure` mode puts [Caddy](https://caddyserver.com) in front of the dev servers to
provide TLS (no native TLS on purpose: a self-signed certificate breaks the `wss`
handshake).

Install Caddy - any of these works, as long as it is reachable as `caddy`:

| Platform | Install |
| --- | --- |
| Windows | `winget install CaddyServer.Caddy` |
| macOS | `brew install caddy` |
| Linux | official packages for all major distros: <https://caddyserver.com/docs/install> (or e.g. `sudo snap install caddy`) |

Caddy is looked up in the `CADDY` environment variable, then in `PATH`, then in
the winget install folder (Windows). It can also be started by hand with
`caddy run --config config/Caddyfile`.

**Trust Caddy's local CA** (required for the `wss` tests): Caddy tries to install
its root certificate into the system trust store on first run - Windows shows a
confirmation dialog, macOS asks for the password, Linux needs root (retry with
`caddy trust` or `sudo caddy trust`). If a browser still warns, import the root
certificate manually - it lives at `<data directory>/pki/authorities/local/root.crt`
(`~/.local/share/caddy` on Linux, `~/Library/Application Support/Caddy` on macOS):

- macOS:
  `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "$HOME/Library/Application Support/Caddy/pki/authorities/local/root.crt"`
- Linux, Chrome/Edge (NSS database, needs `libnss3-tools`):
  `certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n caddy-local -i ~/.local/share/caddy/pki/authorities/local/root.crt`
- Linux, system store (curl, wget, ...):
  `sudo cp ~/.local/share/caddy/pki/authorities/local/root.crt /usr/local/share/ca-certificates/caddy-local.crt && sudo update-ca-certificates`
- Firefox has its own store: import the certificate via Settings -> Privacy &
  Security -> Certificates.

Ports used in secure mode:

| URL | Target |
| --- | --- |
| <https://localhost:8443> | webpack dev server (port 8088, dev bundle) |
| <https://localhost> | same, on default port 443 (`http://localhost` redirects) |
| <https://localhost:8445> | mock server (port 8080, packaged page) |
| <wss>://localhost:8444 | mock WebSocket (port 81) |

Notes:

- `secure` mode also serves the packaged page, so build the target first
  (`dist/<target>/index.html.gz` is required, e.g. `npm run esp3d`). The launcher copies it into `server/public/`
  (or under the host path with `root=`) only when no packaged page exists there
  yet - manually placed fixtures (e.g. a `.br` variant) are never overwritten,
  and a warning is printed when the copy is older than `dist/`.
- The mock reports WebSocketPort 8444 in this mode, so the plain `http://` URLs
  do not get a working WebSocket.
- On 8443 the `/ws` path is the webpack HMR socket: test the Asynchronous mode
  (`/ws` on the page host) on the packaged page at 8445.

### Mock server

`npm run server` (nodemon) runs `config/server.js`, an Express mock of the
firmware web API. It serves the packaged page from `server/public/` (its "flash"
directory): a `.br` variant is used when the browser advertises `br` in
`Accept-Encoding` - which browsers only do over HTTPS, matching the firmware -
otherwise `.gz`, then plain static files.

| Endpoint | Emulates |
| --- | --- |
| `GET /config` | Board status text (target of the page version link) |
| `GET /command?cmd=[ESP800]json...` | Firmware info JSON: `FWVersion`, `Authentication`, `WebCommunication`, `WebSocketIP`/`WebSocketPort`, `HostPath`, ... |
| `GET /command?cmd=ESP420` / `ESP410` / `ESP400` / `ESP111` | Legacy WebUI status / AP list / settings / IP |
| `GET /command?cmd=<other>` | Broadcasts `ok` to the connected WebSocket clients |
| `POST /login` | `USER`/`PASSWORD` (`admin`/`admin` with `auth`), `DISCONNECT=YES` logs out |
| `ALL /files` | Flash file system: list / delete / createdir actions and multipart uploads (`myfiles`), rooted at the HostPath |
| `ALL /sdfiles` | SD card: same API, rooted at `server/sd/` (empty by default - add fixtures to test it) |
| `ALL /updatefw` | Firmware upload (also `?partition=ui_resources` for UI resources) |
| WebSocket on port 81 and `/ws` on the HTTP port | Console stream, subprotocol `webui-v3` (Synchronous / Asynchronous modes) |

Environment variables (all optional):

| Variable | Effect |
| --- | --- |
| `PORT` | HTTP port (default `8080`) |
| `HOSTPATH` | HostPath root for `/files` and the default document - e.g. `/www` on grblHAL; fixtures then live under `server/public/www/` |
| `AUTH=1` | Require authentication (`admin` / `admin`) |
| `WS_PUBLIC_PORT` | `WebSocketPort` reported by `[ESP800]` (default `81`, `8444` in secure mode) |
| `WEBCOMM` | `WebCommunication` reported by `[ESP800]` (default `Synchronous`; set `Asynchronous` for the `/ws` mode) |

The HostPath can also be passed as the first CLI argument:
`npm run server -- /www`. In Git Bash use `//www` instead of `/www` (the leading
slash is mangled into a Windows path; the server rejects it with a hint).

### Other scripts

| Command | Effect |
| --- | --- |
| `npm run front` | webpack dev server only (port 8088, proxies to the mock) |
| `npm run server` | mock server only (nodemon) |
| `node test/mock-smoke.js` | smoke test: packaged page serving, both WebSocket endpoints, `[ESP800]` report and `/files` listing; seeds `server/public/index.html.gz` from `dist/<target>/` when missing |
| `python tools/format_sources.py` | Prettier-format all `.js` / `.css` files in `src/` and `config/` (needs Python and Node) |

### Linux notes

- Binding the WebSocket port (81) needs the `cap_net_bind_service` capability:

  ```bash
  sudo apt-get install libcap2-bin
  sudo setcap cap_net_bind_service=+ep $(readlink -f $(which node))
  ```

- If quotes are displayed incorrectly, check the keyboard layout: `setxkbmap -layout us`.

## License

GPL-3.0-or-later

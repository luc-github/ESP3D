# ESP3D API Key Authentication — Design Spec

Oct 27, 2026 · @Luc LEBOSSE

**Target release:** ESP3D-X `2.0.0a15` (see [release_plan.md](../roadmap/release_plan.md)). Not started: a14 is frozen to tests and bug fixes.

## Overview

ESP3D will accept an API key as an alternative to the user/password pair, at the same two levels (admin, user). The key is derived from the level's password and a random per-device secret, so nothing new is stored except that secret, and the key reveals neither the password nor the secret. Over the network, the key is accepted only on HTTPS.

Scope: ESP32-family targets only.

- **ESP3D-X** (ESP-IDF) implements it first: it is today the only firmware with an HTTPS server, which comes with its Brotli implementation.
- **ESP3D** and **ESP3DLib** on ESP32 follow once they have HTTPS (and Brotli), either through Espressif's `esp_https_server` or by reusing the ESP3D-X code.
- **ESP8266 is out of scope**: not enough RAM for a TLS server, and ESP3D has no HTTPS server there.

Algorithm, formats and command behaviour must be identical on all targets, so a client works unchanged with any of them.

Why add it:

- Tools such as slicers, Home Assistant and scripts send one header per request, with no login flow or session cookie.
- A leaked key does not expose the password, and can be revoked without changing it.
- Slicers already speak this pattern: PrusaSlicer and OrcaSlicer send `X-Api-Key` to OctoPrint-type hosts.

Out of scope: ESP8266, per-client keys, scoped permissions finer than admin/user, and OctoPrint API emulation (a possible follow-up).

## Background

An API key is a long secret the client sends with every request. There is no login step and no session: the server checks the key on each request and grants the level bound to it.

| Transport | Example | Status |
| --- | --- | --- |
| Standard header | `Authorization: Bearer <key>` | Preferred, defined by RFC 6750 |
| Custom header | `X-Api-Key: <key>` | De facto standard (OctoPrint, Moonraker, slicers) |
| Query parameter | `/command?apikey=<key>` | Discouraged: leaks into logs, history and Referer |

No RFC defines "API key" as such. The rules that apply:

- **RFC 6750** defines the `Bearer` scheme of the `Authorization` header.
- **RFC 6648** deprecates `X-` header prefixes; `X-Api-Key` is still kept for compatibility.
- **OWASP** (REST Security Cheat Sheet, API Security Top 10): at least 128 bits of entropy from a cryptographic RNG, keys never in URLs, constant-time comparison, keys revocable, transport over HTTPS only.

On plain HTTP the key would travel in clear to anyone on the LAN. ESP3D therefore applies the OWASP rule strictly: over the network, the key is accepted only on a TLS connection. HTTPS gives confidentiality; the key gives separation from the password and revocability.

## Design choice

The key is an HMAC-SHA256 of the level's password, keyed with a random secret that never leaves the device. This was chosen over three alternatives:

| Option | Formula | Verdict | Reason |
| --- | --- | --- | --- |
| Naive hash | `SHA256(user:password)` | Rejected | Not reversible, but brute-forceable offline: a GPU tests billions of guesses per second, and typical device passwords fall in seconds. The same key appears on every device with the same password. |
| MAC address as salt | `HMAC(MAC, user:password)` | Rejected | The MAC is public: sent in clear in every Wi-Fi frame, visible via ARP, printed on labels, shown by ESP3D. Only 24 bits after the Espressif OUI. It adds uniqueness, not secrecy. |
| Random stored key | `key = random(32)` | Not chosen | Strongest per-key revocation, but adds a stored value per level, and a password change does not invalidate it. |
| **Derived key (chosen)** | `HMAC(device_secret, level:password)` | **Chosen** | Cannot be brute-forced without the secret. Unique per device. Revoked by a password change or a secret regeneration. Only one value to store. |

Accepted trade-off: keys cannot be revoked one by one (for example "the slicer's" without "Home Assistant's"). With one key per level, that is acceptable for ESP3D.

## Device secret lifecycle

The device secret is 32 random bytes, generated once on the device and stored in settings. It is never returned by any command, API or WebUI page.

**Generation.** At authentication service start, if the stored secret is empty, generate it and store it before computing any key. This happens on every boot path, whatever the network state (Wi-Fi, Ethernet, Bluetooth only, or no network at all), so commands over serial can use a key on a device that never had Wi-Fi.

**Entropy.** The hardware RNG only gives true randomness when an entropy source is running. The generator must ensure one is:

| Platform | RNG call | Radio running | Radio not running |
| --- | --- | --- | --- |
| ESP3D / ESP3DLib, ESP32 (Arduino core) | `esp_random()` / `esp_fill_random()` | Use directly | Wrap in `bootloader_random_enable()` / `bootloader_random_disable()` (ADC noise source) |
| ESP3D-X, ESP32 family (ESP-IDF) | `esp_fill_random()` | Use directly | Same wrapper, from `bootloader_random.h` |

The `bootloader_random_enable()` wrapper must not run while Wi-Fi, Bluetooth or the SAR ADC are in use: call it before they start, or skip it when the radio is already up.

**Storage.** One setting holding the 32 bytes (raw, or 64 hex characters if the settings layer only stores strings). Default value: empty.

**Factory reset.** Resets the setting to empty, so all previous keys are invalid. The next service start generates a fresh secret. No special code is needed in the reset path.

**Regeneration.** An admin-only command overwrites the secret with a new random value and recomputes the keys. All existing keys become invalid; passwords are unchanged.

&#91;embedded content: device secret and key lifecycle\]

Only the secret touches flash. A password change recomputes one key; REGENERATE or a factory reset replaces the secret and invalidates both keys.

## Key derivation and verification

Each level has exactly one key, computed in RAM from the secret and that level's password:

```latex
\text{key}_{level} = \text{hex}\big(\text{HMAC-SHA256}(\text{device\_secret},\ \texttt{"esp3d-apikey-v1:"} \,\|\, level \,\|\, \texttt{":"} \,\|\, password_{level})\big)
```

- `level` is the literal string `admin` or `user`.
- The `esp3d-apikey-v1:` prefix separates this use of the secret from any future one and allows a new version without ambiguity.
- Output: 64 lowercase hex characters (256 bits). Clients send it exactly as displayed.
- If a level's password is empty, that level has no key: it cannot be derived or used.

**RAM cache.** The service holds `adminKey` and `userKey` in RAM. They are recomputed on:

1. Service start, after the secret is loaded or generated.
2. A change of the admin or user password.
3. Secret regeneration.
4. Factory reset (via the next service start).

One HMAC-SHA256 takes about a millisecond or less on ESP32, so recomputation cost does not matter.

**Verification.** For each request or command carrying a key:

1. Reject if the length is not 64.
2. Compare against `adminKey`, then `userKey`, each with a constant-time comparison over the full 64 bytes (no early exit).
3. On a match, grant that level. On no match, the result is `guest`, exactly like a wrong password today; the caller returns its usual 401 or error.

If a request carries several credentials (key, Basic auth, session cookie), the highest level obtained wins, consistent with the current behaviour.

## Transport

The key is accepted wherever a password is accepted today, plus two HTTP headers.

| Channel | How the key is sent | Notes |
| --- | --- | --- |
| HTTPS | `Authorization: Bearer <key>` | RFC 6750 form. Coexists with Basic/Digest on the same header: dispatch on the scheme word. |
| HTTPS | `X-Api-Key: <key>` | For slicers and tools that expect the OctoPrint convention. |
| ESP commands over HTTPS `/command` or secure WebSocket (`wss`) | `[ESPxxx] ... pwd=<key>` | Same TLS connection. |
| ESP commands over serial or Bluetooth | `[ESPxxx] ... pwd=<key>` | Local link, no network exposure. Works even if the device never had Wi-Fi. |
| Plain HTTP, `ws`, Telnet, FTP | Refused | A key received there is ignored (result: guest, so the usual 401 or error). The password keeps working as today. |
| Query string `?apikey=` | Not supported | See open questions (snapshot embeds). |

Rules:

- The TLS check is made on the connection that reached the device, never on a header such as `X-Forwarded-Proto`.
- Key-authenticated HTTP requests are stateless: no session is created and no `ESPSESSIONID` cookie is set.
- The header names are matched case-insensitively; the `Bearer` scheme word too (RFC 7235).
- The key is never echoed in a response, a log line or an error message. Debug logs may print only that a key was present, the channel, and the resulting level.

## Management command and settings

One new command, proposed as **`[ESP560]`**: it sits next to the authentication commands (`ESP500` status, `ESP510` session timeout, `ESP550` admin password, `ESP555` user password) and is free in ESP3D 3.1.

| Syntax | Required level | Effect |
| --- | --- | --- |
| `[ESP560] pwd=<password>` | user or admin | Returns the key of the caller's level. A user never sees the admin key. |
| `[ESP560]REGENERATE pwd=<admin password>` | admin | Generates a new device secret, recomputes both keys, returns the new key of the caller's level. All previous keys become invalid. |

- `json=yes` returns the usual envelope: `{"cmd":"560","status":"ok","data":"<key>"}`.
- If the caller's level has no key (empty password), the command returns an error, not an empty key.
- If authentication is not compiled in, the command returns an error: there is nothing to protect.

**Setting.** One new setting, for example `ESP_API_SECRET`:

- 32 bytes, default empty, hidden: not listed by `[ESP400]`, not readable or writable through `[ESP401]`.
- Excluded from settings export and import. Restoring it on another device would clone its keys.
- Changing `ESP550` or `ESP555` must trigger the key recompute.

**WebUI.** In the security pane:

- show the current user's key with a copy button;
- for admin, a Regenerate button with a confirmation that all integrations using a key will stop working;
- a note that changing a password also changes that level's key.

## Platform implementation notes

The algorithm, key format and command behaviour are shared; only these building blocks differ.

| Building block | ESP3D / ESP3DLib, ESP32 (Arduino) | ESP3D-X (ESP-IDF) |
| --- | --- | --- |
| HTTPS server | Not yet: will come with Brotli, via `esp_https_server` or the ESP3D-X code | `esp_https_server`, implemented together with Brotli |
| Is this request on TLS? | Requests served by the HTTPS instance of the chosen server | Requests served by the HTTPS `httpd` instance, separate from any plain one |
| Random bytes | `esp_fill_random()` + `bootloader_random_*` wrapper | `esp_fill_random()` + `bootloader_random_*` wrapper |
| HMAC-SHA256 | mbedTLS: `mbedtls_md_hmac()` with `MBEDTLS_MD_SHA256` | mbedTLS: `mbedtls_md_hmac()` |
| Secret storage | NVS via the settings layer | NVS blob (`nvs_set_blob`) |
| Read headers | Depends on the chosen server | `httpd_req_get_hdr_value_str()` |
| Constant-time compare | Own helper (XOR accumulate over all bytes) | Same, or `mbedtls_ct_memcmp()` |

**ESP3D / ESP3DLib entry points, once HTTPS exists.** Current code locations, to be adapted to the HTTPS server chosen:

- authentication\_service.cpp:52 `getAuthenticatedLevel()`: add the key check on the `pwd` path (commands) and on the HTTP path next to the existing `Authorization` handling (lines 72-81), dispatching on `Bearer` before calling `_webserver->authenticate()`.
- http\_server.cpp:244: add `X-Api-Key` to the collected header list.
- `AuthenticationService::begin()`: load or generate the secret, then compute both keys.
- The `ESP550` and `ESP555` handlers: call the recompute after a successful password change.
- Keep `isadmin()` / `isuser()` password-only. They are also used by FTP and `/login` (FtpServer.cpp:356, handle-login.cpp:62); add a separate key check so accepting a key there is an explicit decision.

**ESP3D-X (ESP-IDF), reference implementation.** Same structure in its authentication component. Check the key only on requests served by the HTTPS server instance. Call `bootloader_random_enable()` only when Wi-Fi and Bluetooth are not started, which is the case early in boot. Declare the `bootloader_support` and `mbedtls` components in `PRIV_REQUIRES`.

**Shared test vectors.** Both firmwares must produce these keys. Secret = the 32 bytes `0x00, 0x01, …, 0x1f`; computed with Python `hmac` + `hashlib.sha256`.

| Level | Password | HMAC message | Expected key |
| --- | --- | --- | --- |
| admin | `admin` | `esp3d-apikey-v1:admin:admin` | `6e69111772d35dcec2a2e87905ccee28705e807434d338e3116c05e949ca353e` |
| user | `user` | `esp3d-apikey-v1:user:user` | `3a378df2c0a7f8a198f62727302ec8d1518405ac1b2d2b2c1b9fa1d956fe2d06` |

## Security, tests and open questions

**Limitations accepted.**

- HTTPS required: no key over the network until a target has an HTTPS server (ESP3D / ESP3DLib today), and never on ESP8266.
- Self-signed certificate: unless clients trust or pin the device certificate, TLS stops passive sniffing but not an active man-in-the-middle.
- A key is a bearer credential: whoever holds it has its level until the password changes or the secret is regenerated.
- No per-client revocation and no finer scopes than admin/user.
- An attacker who reads the flash gets the secret and the passwords anyway; this design does not protect against physical access.

**Test plan.**

- [ ] Test vectors above match on ESP3D-X and, later, on ESP3D / ESP3DLib (ESP32).
- [ ] Fresh flash, no network configured: secret is generated at first boot and `[ESP560]` over serial returns a key.
- [ ] Admin key over HTTPS `Authorization: Bearer` and over `X-Api-Key` gives admin; user key gives user; wrong or truncated key gives guest (401).
- [ ] A valid key over plain HTTP, `ws`, Telnet or FTP gives guest; the same key over HTTPS gives its level.
- [ ] Key in `pwd=` works on serial, Bluetooth, `wss` and HTTPS `/command`.
- [ ] Changing `ESP550` invalidates the old admin key only; changing `ESP555` invalidates the old user key only.
- [ ] `[ESP560]REGENERATE` invalidates both keys; it is refused at user level.
- [ ] Factory reset invalidates both keys and a new secret appears at next boot.
- [ ] Secret never appears in `[ESP400]`, settings export, logs or any response.
- [ ] Two devices with identical passwords produce different keys.
- [ ] Key requests create no session cookie.

**Open questions.**

- [ ] ESP3D / ESP3DLib: `esp_https_server` directly, or reuse of the ESP3D-X HTTPS + Brotli code?
- [ ] Certificate: self-signed and generated on the device, or uploaded by the user? How do slicers handle a self-signed certificate?
- [ ] When both HTTP and HTTPS run, should `[ESP560]` itself be refused over plain HTTP, so the key is never displayed in clear?
- [ ] Is `ESP560` free in ESP3D-X as well?
- [ ] Snapshot embeds (`/snap` in an `<img>`) cannot send headers: allow `?apikey=` over HTTPS behind a build option, or not at all?
- [ ] Key prefix (for example `e3d_`) so secret scanners can detect leaked keys?
- [ ] Follow-up: OctoPrint-compatible upload endpoint (`/api/files/local`) for direct upload from slicers.

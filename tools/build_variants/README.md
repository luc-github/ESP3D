# build_variants

Builds ESP3D configuration variants one after the other, locally or in CI.

A variant is a build target (PlatformIO env or Arduino FQBN) plus a set of
`configuration.h` overrides. The script generates a copy of
`esp3d/configuration.h` with the overrides applied, in
`build/variants/<variant>/esp3d_variant_config.h`, and builds with
`ESP3D_VARIANT_BUILD` defined so `esp3d_config.h` includes that copy.
`esp3d/configuration.h` itself is never modified and `myconfig.h` is ignored.

Variants are defined in [variants.py](variants.py), as feature groups
(`WEB_SERVICES`, `SD_SHARED`, `SD_CARD_SDFAT2`, `SD_CARD_NATIVE`,
`ESP_SCREEN_OLED`, `MINIMAL`, `DEBUG_LOG`; names aligned with the ESP3D-X
service options where the feature exists in both firmwares) rather than one
variant per feature. Each chip (ESP8266, ESP32, S2, S3, C3, C6) has a
`<chip>-full` and a `<chip>-minimal` variant; the other variants make sure
every configuration value is built at least once (`--coverage`). The `light`
tag marks the 4 complex variants built on every branch push, one per
architecture: `esp32-full`, `esp32s3-full`, `esp32c3-full`, `esp8266-full`.

## Usage

```bash
python tools/build_variants/build_variants.py --list
python tools/build_variants/build_variants.py --coverage
python tools/build_variants/build_variants.py --tag light
python tools/build_variants/build_variants.py esp32-network esp8266-mks
python tools/build_variants/build_variants.py --match "^esp8266" --clean
python tools/build_variants/build_variants.py --all --tool pio
python tools/build_variants/build_variants.py --generate-only esp32-oled
```

Each variant has its own build folder, so a second build of the same variant
is incremental.

During the run a progress bar shows the current variant, the elapsed time
and an estimate of the remaining time. The estimate uses the last build
duration of each variant (`size_history.json`), else the mean of the known
durations, and is corrected by the speed of the current run. In a log (CI,
Docker without a terminal) one line per variant is printed instead. The
memory summary table is printed at the end. Results:

- `build/variants/<variant>/build.log`: full build log
- `build/variants/<variant>/size_report.txt`: memory usage and ELF sections
- `build/variants/size_summary.txt`: memory table of the run (also printed)
- `build/variants/report.md` and `report.json`: same data, markdown / JSON
- `build/variants/size_history.json`: last sizes and build duration per
  variant, gives the `Δ flash` column (change since the previous local build)
  and the remaining time estimate

Memory usage is read from the ELF sections, the same way for PlatformIO and
Arduino: flash image (and % of the application partition), static DRAM
(data + bss, + rodata on ESP8266), IRAM, flash code and flash data. On
ESP8266 the IRAM figure is the code only: the core output adds the 32 KB
flash cache (`mmu=3232`), the real limit is 32,768 bytes.

The exit code is non zero if any variant failed.

## Coverage

```bash
python tools/build_variants/build_variants.py --coverage
```

Prints, for each option of `configuration.h` and each of its values, how many
variants build it on each chip, `.` when the value is possible on that chip
but not built, `-` when it is not possible there (sanity check or hardware)
and `x` when it is not built on purpose (SPIFFS, deprecated; camera models
that only differ by their pins). The exit code is 1 if a value is built by no
variant. The reference list of options, values and supported chips is
`OPTIONS` in [variant_coverage.py](variant_coverage.py): update it when an
option or a value is added to `configuration.h`.

## Docker (recommended on the development PC)

```bash
python tools/build_variants/build_variants.py --docker --tag light
python tools/build_variants/build_variants.py --docker esp32-network arduino-esp8266
```

Same options as the native mode, run in the `esp3d-build-variants` image
(built automatically from [docker/Dockerfile](docker/Dockerfile)). The
repository is mounted read-only and **copied inside the container** before
building, so the PC stays usable during the build: editing, VS Code and its
PlatformIO extension, changing branch. The build uses the sources as they
were at launch.

A native build runs in the repository itself: the PlatformIO extension can
delete the temporary `esp3d/esp3d.ino.cpp` during a build
(`undefined reference to setup()`), and files edited meanwhile end up in the
build.

Docker volumes keep the caches between runs:

| Volume | Content |
|---|---|
| `esp3d-variants-pio` | PlatformIO platforms and toolchains |
| `esp3d-variants-arduino` | pinned arduino-cli and Arduino cores (installed on first use) |
| `esp3d-variants-build` | build folders (incremental builds) |
| `esp3d-variants-npm` | npm download cache (used only when the embedded page is rebuilt) |

Results are copied to `build/docker/variants/` (logs, reports, generated
configurations, firmwares). `docker volume rm esp3d-variants-build` forces
full rebuilds.

## Toolchains

- **Node.js**: v24.23.0 / npm 12.2.3 (installed in the Docker image; on the
  PATH for native builds). Only needed when the `embedded/`
  (ESP3D-Embedded-WebPage) sources changed since the last generated
  `esp3d/src/modules/http/embedded.h`: `tools/build_embedded.py` then runs
  `npm ci` (if needed) and `npm run esp3d` in `embedded/`. Otherwise the
  committed `embedded.h` and `favicon.h` are used as is.
- **PlatformIO**: `pio` from the PATH or `~/.platformio/penv`. Platforms are
  pinned in `platformio.ini`.
- **Arduino** (compatibility check only, one variant per chip family): the
  reference toolchain is pinned in `variants.py` (`ARDUINO_CLI_VERSION`,
  `ARDUINO_CORES`: esp32 3.0.4, esp8266 3.1.1). `--setup-arduino` downloads
  that arduino-cli into `build/arduino-cli/bin/` and installs the cores in
  `build/arduino-cli/`, with its own `arduino-cli.yaml`. Nothing installed on
  the PC (Arduino IDE, `~/.arduino15`, arduino-cli in the PATH, cores or
  libraries) is used. Libraries come from the repository `libraries/` folder
  only. Before each Arduino build the versions are checked, a mismatch fails
  the variant.

  ```bash
  python tools/build_variants/build_variants.py --setup-arduino
  ```

## CI

`.github/workflows/build-variants.yml` runs one job per variant, in the same
Docker image as on the PC (`ESP3D_DOCKER_CACHE` replaces the named volumes
with folders cached by `actions/cache`):
everything when a pull request is opened, reopened or marked ready for review
and on release tags, `light` on every branch push (no Arduino, includes new
commits on an open pull request), or by hand
(Actions > build-variants > Run workflow, selection `all`, `tag:light`,
`match:<regex>` or names). The run summary shows the merged memory table.
Artifacts: `build-variants-report` (size_summary.txt, report.md,
report.json) and one `variant-<name>` per variant (log, generated
configuration, size report, firmware).

## Adding a variant

Add an entry in `VARIANTS` in `variants.py`:

```python
"esp32-myfeature": pio("esp32dev", merge(WEB_SERVICES, {"MY_FEATURE": True}),
                       desc="what it covers"),
```

Override values: `True` uncomments the existing line as is, `False` comments
it out, a string sets the value (`"FS_ROOT"`, `'"text"'` for a string).

Board level options that are not in `configuration.h` (USB CDC on boot...)
go in `flags`, passed to PlatformIO through `PLATFORMIO_BUILD_FLAGS` and
added to the env `build_flags`:

```python
"esp32c3-minimal": pio("esp32-c3", merge(MINIMAL, {"USB_CDC_CLIENT_FEATURE": True}),
                       flags="-DARDUINO_USB_CDC_ON_BOOT=1 -DARDUINO_USB_MODE=1"),
```

Then run `--coverage` to check the new value is built.

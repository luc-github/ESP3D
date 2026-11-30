# build_variants

Builds ESP3D configuration variants one after the other, locally or in CI.

A variant is a build target (PlatformIO env or Arduino FQBN) plus a set of
`configuration.h` overrides. The script generates a copy of
`esp3d/configuration.h` with the overrides applied, in
`build/variants/<variant>/esp3d_variant_config.h`, and builds with
`ESP3D_VARIANT_BUILD` defined so `esp3d_config.h` includes that copy.
`esp3d/configuration.h` itself is never modified and `myconfig.h` is ignored.

Variants are defined in [variants.py](variants.py), as feature groups
(network + authentication, shared SD, OLED and peripherals, minimal...)
rather than one variant per feature. The `light` tag marks the 3 complex
variants (ESP32, ESP32-S3, ESP8266) built on every branch push.

## Usage

```bash
python tools/build_variants/build_variants.py --list
python tools/build_variants/build_variants.py --tag light
python tools/build_variants/build_variants.py esp32-network esp8266-mks
python tools/build_variants/build_variants.py --match "^esp8266" --clean
python tools/build_variants/build_variants.py --all --tool pio
python tools/build_variants/build_variants.py --generate-only esp32-oled
```

Each variant has its own build folder, so a second build of the same variant
is incremental. Results:

- `build/variants/<variant>/build.log`: full build log
- `build/variants/<variant>/size_report.txt`: memory usage and ELF sections
- `build/variants/size_summary.txt`: memory table of the run (also printed)
- `build/variants/report.md` and `report.json`: same data, markdown / JSON
- `build/variants/size_history.json`: last sizes per variant, gives the
  `Δ flash` column (change since the previous local build)

Memory usage is read from the ELF sections, the same way for PlatformIO and
Arduino: flash image (and % of the application partition), static DRAM
(data + bss, + rodata on ESP8266), IRAM, flash code and flash data. On
ESP8266 the IRAM figure is the code only: the core output adds the 32 KB
flash cache (`mmu=3232`), the real limit is 32,768 bytes.

The exit code is non zero if any variant failed.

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

Results are copied to `build/docker/variants/` (logs, reports, generated
configurations, firmwares). `docker volume rm esp3d-variants-build` forces
full rebuilds.

## Toolchains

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
"esp32-myfeature": pio("esp32dev", merge(NETWORK_FULL, {"MY_FEATURE": True}),
                       desc="what it covers"),
```

Override values: `True` uncomments the existing line as is, `False` comments
it out, a string sets the value (`"FS_ROOT"`, `'"text"'` for a string).

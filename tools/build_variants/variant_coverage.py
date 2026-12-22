"""Coverage of the configuration values by the build variants.

Used by: python tools/build_variants/build_variants.py --coverage

For each option of configuration.h and each of its values, lists the chips
and variants that build it. The configuration of a variant is computed from
the configuration.h defaults, the variant overrides, the -D flags of its
PlatformIO env and its "flags". Values that no variant builds are listed at
the end. OPTIONS below is the reference list: update it when an option or a
value is added to configuration.h.
"""

import os
import re
from collections import defaultdict

CHIPS = ["esp8266", "esp32", "esp32s2", "esp32s3", "esp32c3", "esp32c6"]
SHORT = {"esp8266": "8266", "esp32": "32", "esp32s2": "S2", "esp32s3": "S3",
         "esp32c3": "C3", "esp32c6": "C6"}
ALL = set(CHIPS)
E32 = ALL - {"esp8266"}
SERIAL2 = {"esp32", "esp32s3"}            # third UART
USB_OTG = {"esp32s2", "esp32s3"}          # USB host
USB_CDC = {"esp32s2", "esp32s3", "esp32c3", "esp32c6"}  # native USB device
SDMMC = {"esp32", "esp32s3"}              # SDIO host
PSRAM = {"esp32", "esp32s2", "esp32s3"}
OFF, ON = "off", "on"
EXCLUDED = "excluded"                     # possible, not built on purpose

# option: (values, {value: chips where it is possible, or EXCLUDED})
# a value missing from the dict is possible on every chip
OPTIONS = {
    "COMMUNICATION_PROTOCOL": (["RAW_SERIAL", "MKS_SERIAL"], {}),
    "MKS flag pins (with MKS)": (["default (0/4)", "custom"], {}),
    "ESP_SERIAL_OUTPUT": (["USE_SERIAL_0", "USE_SERIAL_1", "USE_SERIAL_2"],
                          {"USE_SERIAL_2": SERIAL2}),
    "ESP_SERIAL_BRIDGE_OUTPUT": ([OFF, "USE_SERIAL_1", "USE_SERIAL_2"],
                                 {"USE_SERIAL_2": SERIAL2}),
    "USB_SERIAL_FEATURE": ([OFF, ON], {ON: USB_OTG}),
    "USB_CDC_CLIENT_FEATURE": ([OFF, ON], {ON: USB_CDC}),
    "WIFI_FEATURE": ([OFF, ON], {}),
    "ETH_FEATURE": ([OFF, ON], {ON: E32}),
    "ESP3D_ETH_PHY_TYPE (with ETH)": (["TYPE_ETH_PHY_W5500", "TYPE_ETH_PHY_LAN8720"],
                                      {"TYPE_ETH_PHY_W5500": E32,
                                       "TYPE_ETH_PHY_LAN8720": {"esp32"}}),
    "BLUETOOTH_FEATURE": ([OFF, ON], {ON: {"esp32"}}),
    "BOARD_HAS_PSRAM": ([OFF, ON], {ON: PSRAM}),
    "HTTP_FEATURE": ([OFF, ON], {}),
    "TELNET_FEATURE": ([OFF, ON], {}),
    "WS_DATA_FEATURE": ([OFF, ON], {}),
    "NOTIFICATION_FEATURE": ([OFF, ON], {}),
    "CAPTIVE_PORTAL_FEATURE": ([OFF, ON], {}),
    "MDNS_FEATURE": ([OFF, ON], {}),
    "SSDP_FEATURE": ([OFF, ON], {}),
    "AUTHENTICATION_FEATURE": ([OFF, ON], {}),
    "OTA_FEATURE": ([OFF, ON], {}),
    "WEB_UPDATE_FEATURE": ([OFF, ON], {}),
    "TIMESTAMP_FEATURE (time)": ([OFF, ON], {}),
    "FILESYSTEM_FEATURE": ([OFF, "ESP_LITTLEFS_FILESYSTEM", "ESP_FAT_FILESYSTEM",
                            "ESP_SPIFFS_FILESYSTEM"],
                           {"ESP_FAT_FILESYSTEM": E32,
                            # deprecated, meant to be dropped (maintainer, U11)
                            "ESP_SPIFFS_FILESYSTEM": EXCLUDED}),
    "FILESYSTEM_TIMESTAMP_FEATURE": ([OFF, ON], {}),
    "SD_DEVICE_CONNECTION": ([OFF, "ESP_NOT_SHARED_SD", "ESP_SHARED_SD"], {}),
    "SD_DEVICE (with SD)": (["ESP_SD_NATIVE", "ESP_SDFAT2", "ESP_SDIO"],
                            {"ESP_SDIO": SDMMC}),
    "SD library x mode": (["NATIVE/not shared", "NATIVE/shared", "SDFAT2/not shared",
                           "SDFAT2/shared", "SDIO/not shared", "SDIO/shared"],
                          {"SDIO/not shared": SDMMC, "SDIO/shared": SDMMC}),
    "SDIO_BIT_MODE (with SDIO)": (["SD_ONE_BIT_MODE", "SD_FOUR_BIT_MODE"],
                                  {"SD_ONE_BIT_MODE": SDMMC, "SD_FOUR_BIT_MODE": SDMMC}),
    "SD_CARD_TYPE": ([OFF, "ESP_FYSETC_WIFI_PRO_SDCARD"],
                     {"ESP_FYSETC_WIFI_PRO_SDCARD": {"esp32"}}),
    "SD_TIMESTAMP_FEATURE": ([OFF, ON], {}),
    "SD_UPDATE_FEATURE": ([OFF, ON], {}),
    "GLOBAL_FILESYSTEM_FEATURE": ([OFF, ON], {}),
    "WEBDAV_FEATURE": ([OFF, "FS_ROOT", "FS_FLASH", "FS_SD"], {}),
    "FTP_FEATURE": ([OFF, "FS_ROOT", "FS_FLASH", "FS_SD"], {}),
    "PRINTER_HAS_DISPLAY": ([OFF, ON], {}),
    "DISPLAY_DEVICE": ([OFF, "OLED_I2C_SSD1306_128X64", "OLED_I2C_SSDSH1106_132X64",
                        "TFT_SPI_ST7789_240X240", "TFT_SPI_ST7789_135X240"], {}),
    "BUZZER_DEVICE": ([OFF, ON], {}),
    "SENSOR_DEVICE": ([OFF, "DHT11_DEVICE", "DHT22_DEVICE", "ANALOG_DEVICE",
                       "BMP280_DEVICE", "BME280_DEVICE"], {}),
    "CAMERA_DEVICE": ([OFF, "CAMERA_MODEL_AI_THINKER", "CAMERA_MODEL_XIAO_ESP32S3",
                       "other models"],
                      {"CAMERA_MODEL_AI_THINKER": {"esp32"},
                       "CAMERA_MODEL_XIAO_ESP32S3": {"esp32s3"},
                       # same code, only the pins (pins.h) differ
                       "other models": EXCLUDED}),
    "PIN_RESET_FEATURE": ([OFF, ON], {}),
    "DIRECT_PIN_FEATURE": ([OFF, ON], {}),
    "SERIAL_COMMAND_FEATURE": ([OFF, ON], {}),
    "GCODE_HOST_FEATURE": ([OFF, ON], {}),
    "ESP_GOT_IP_HOOK": ([OFF, ON], {}),
    "ESP_GOT_DATE_TIME_HOOK": ([OFF, ON], {}),
    "ESP_AUTOSTART_SCRIPT": ([OFF, ON], {}),
    "ESP_AUTOSTART_SCRIPT_FILE": ([OFF, ON], {}),
    "ESP_LUA_INTERPRETER_FEATURE": ([OFF, ON], {ON: E32}),
    "ESP_SAVE_SETTINGS": (["SETTINGS_IN_EEPROM", "SETTINGS_IN_PREFERENCES"],
                          {"SETTINGS_IN_PREFERENCES": E32}),
    "ESP_LOG_FEATURE": ([OFF, "LOG_OUTPUT_SERIAL0", "LOG_OUTPUT_SERIAL1",
                         "LOG_OUTPUT_SERIAL2", "LOG_OUTPUT_TELNET",
                         "LOG_OUTPUT_WEBSOCKET", "LOG_OUTPUT_USB_CDC"],
                        {"LOG_OUTPUT_SERIAL2": SERIAL2, "LOG_OUTPUT_USB_CDC": USB_CDC}),
    "ESP_BENCHMARK_FEATURE": ([OFF, ON], {}),
    "Arduino core": (["3.x (PlatformIO)", "2.x (esp32_4_4_7)", "Arduino IDE (arduino-cli)"],
                     {"2.x (esp32_4_4_7)": {"esp32"}}),
}

ARDUINO_CHIP = {"esp32": "esp32", "esp32s3": "esp32s3", "esp32c3": "esp32c3",
                "esp8266": "esp8266"}


def read_config(path):
    """Active defines and commented example values of configuration.h."""
    defaults, examples = {}, {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            m = re.match(r"\s*(//\s*)?#\s*define\s+([A-Z0-9_]+)\s*(.*?)\s*$", line)
            if not m:
                continue
            key, val = m.group(2), m.group(3) or ON
            if m.group(1):
                examples.setdefault(key, val)
            elif key not in defaults:
                defaults[key] = val
    return defaults, examples


def read_envs(path):
    """{env: {"chip": chip, "flags": {key: value}}} from platformio.ini."""
    envs, cur = {}, None
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if line.strip().startswith(";"):
                continue
            m = re.match(r"\[env:(.+)\]", line)
            if m:
                cur = envs.setdefault(m.group(1), {"chip": None, "board": "", "flags": {}})
                continue
            if cur is None:
                continue
            m = re.match(r"\s*(platform|board|board_build\.mcu)\s*=\s*(\S+)", line)
            if m:
                key, val = m.groups()
                if key == "platform" and "8266" in val:
                    cur["chip"] = "esp8266"
                elif key == "board_build.mcu":
                    cur["chip"] = val
                elif key == "board":
                    cur["board"] = val
            parse_flags(line, cur["flags"])
    for env in envs.values():
        if env["chip"] is None:
            board = env["board"].replace("-", "").replace("_", "")
            env["chip"] = next((c for c in ("esp32s2", "esp32s3", "esp32c3", "esp32c6")
                                if c[5:] in board), "esp32")
    return envs


def parse_flags(text, into):
    for key, val in re.findall(r"-D\s*([A-Za-z0-9_]+)(?:=(\S+))?", text):
        into[key] = val or ON


def effective_config(variant, defaults, examples, envs):
    cfg = dict(defaults)
    for key, val in variant["config"].items():
        if val is False:
            cfg.pop(key, None)
        elif val is True:
            cfg.setdefault(key, examples.get(key, ON))
        else:
            cfg[key] = val
    if variant["tool"] == "pio":
        cfg.update(envs.get(variant["target"], {}).get("flags", {}))
        parse_flags(variant.get("flags", ""), cfg)
    if any(k in cfg for k in ("ESP_GOT_DATE_TIME_HOOK", "SD_TIMESTAMP_FEATURE",
                              "FILESYSTEM_TIMESTAMP_FEATURE")):
        cfg["TIMESTAMP_FEATURE"] = ON
    else:
        cfg.pop("TIMESTAMP_FEATURE", None)
    return cfg


def values_of(option, variant, cfg):
    key = option.split(" ")[0]
    get = lambda k: cfg.get(k, OFF)
    has_sd = get("SD_DEVICE_CONNECTION") != OFF
    sd_lib = get("SD_DEVICE") if get("SD_DEVICE") != OFF else "ESP_SD_NATIVE"
    if option == "Arduino core":
        if variant["tool"] == "arduino":
            return ["Arduino IDE (arduino-cli)"]
        return ["2.x (esp32_4_4_7)"] if variant["target"] == "esp32_4_4_7" else ["3.x (PlatformIO)"]
    if option.startswith("MKS flag pins"):
        if get("COMMUNICATION_PROTOCOL") != "MKS_SERIAL":
            return []
        custom = any(k in cfg for k in ("ESP3D_MKS_ESP_FLAG_PIN", "ESP3D_MKS_BOARD_FLAG_PIN"))
        return ["custom" if custom else "default (0/4)"]
    if option.startswith("ESP3D_ETH_PHY_TYPE"):
        return [get("ESP3D_ETH_PHY_TYPE")] if get("ETH_FEATURE") != OFF else []
    if option.startswith("SD_DEVICE ("):
        return [sd_lib] if has_sd else []
    if option == "SD library x mode":
        if not has_sd:
            return []
        lib = {"ESP_SD_NATIVE": "NATIVE", "ESP_SDFAT2": "SDFAT2", "ESP_SDIO": "SDIO"}.get(sd_lib, sd_lib)
        shared = get("SD_DEVICE_CONNECTION") == "ESP_SHARED_SD"
        return [lib + ("/shared" if shared else "/not shared")]
    if option.startswith("SDIO_BIT_MODE"):
        if not (has_sd and sd_lib == "ESP_SDIO"):
            return []
        # sdio_esp32.cpp default: 4 bits
        return [get("SDIO_BIT_MODE") if get("SDIO_BIT_MODE") != OFF else "SD_FOUR_BIT_MODE"]
    if option == "CAMERA_DEVICE":
        val = get(key)
        return [val if val in OPTIONS[option][0] else "other models"]
    val = get(key)
    if OPTIONS[option][0][:2] == [OFF, ON]:
        return [OFF if val == OFF else ON]
    return [val]


def compute(catalog, repo_root):
    defaults, examples = read_config(os.path.join(repo_root, "esp3d", "configuration.h"))
    envs = read_envs(os.path.join(repo_root, "platformio.ini"))
    cover = defaultdict(lambda: defaultdict(set))  # option -> value -> {(chip, variant)}
    chips = {}
    for name, variant in catalog.VARIANTS.items():
        if variant["tool"] == "pio":
            chip = envs.get(variant["target"], {}).get("chip", "?")
        else:
            chip = ARDUINO_CHIP.get(variant["target"], "?")
        chips[name] = chip
        cfg = effective_config(variant, defaults, examples, envs)
        for option in OPTIONS:
            for val in values_of(option, variant, cfg):
                cover[option][val].add((chip, name))
    return cover, chips


def report(catalog, repo_root):
    """Return (text, number of values that no variant builds)."""
    cover, chips = compute(catalog, repo_root)
    out = ["Coverage of configuration values by the build variants",
           "number = variants building the value on that chip, '.' = possible but "
           "not built, '-' = not possible, 'x' = not built on purpose", ""]
    head = ["Option", "Value"] + [SHORT[c] for c in CHIPS] + ["Variants"]
    rows, missing, excluded = [], [], []
    for option, (vals, support) in OPTIONS.items():
        for val in vals:
            possible = support.get(val, ALL)
            hits = cover[option].get(val, set())
            cells = []
            for chip in CHIPS:
                n = sum(1 for (c, _) in hits if c == chip)
                if n:
                    cells.append(str(n))
                elif possible == EXCLUDED:
                    cells.append("x")
                else:
                    cells.append("." if chip in possible else "-")
            names = sorted({v for (_, v) in hits})
            text = ", ".join(names) if len(names) <= 3 else f"{len(names)} variants"
            if not hits:
                if possible == EXCLUDED:
                    excluded.append(f"{option} = {val}")
                    text = "not built on purpose"
                else:
                    missing.append(f"{option} = {val}")
                    text = "NONE"
            rows.append([option, val] + cells + [text])
    widths = [max(len(h), *(len(r[i]) for r in rows)) for i, h in enumerate(head)]
    line = lambda cells: " | ".join(c.ljust(w) for c, w in zip(cells, widths))
    out += [line(head), "-+-".join("-" * w for w in widths)] + [line(r) for r in rows]
    out += ["", "Variants per chip: " + ", ".join(
        f"{SHORT[c]} {sum(1 for n in chips.values() if n == c)}" for c in CHIPS)]
    unknown = sorted(n for n, c in chips.items() if c not in CHIPS)
    if unknown:
        out.append("Unknown chip (env not in platformio.ini?): " + ", ".join(unknown))
    out.append("")
    out.append(f"Not built on purpose ({len(excluded)}): " + ("; ".join(excluded) or "none"))
    out.append(f"Values built by no variant ({len(missing)}):")
    out += [f"  - {m}" for m in missing] or ["  none"]
    return "\n".join(out) + "\n", len(missing)

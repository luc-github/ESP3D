"""ESP3D build variants catalog.

A variant = a build target (PlatformIO env or Arduino FQBN) + a set of
configuration.h overrides. Overrides are applied to a generated copy of
esp3d/configuration.h, the original file is never modified.

Override values:
  True      uncomment the existing line as is (keeps its value if any)
  False     comment the line out (feature disabled)
  "value"   set the value:  #define KEY value

Tags:
  light     built on every push to a branch (keep this set small: one
            complex variant per architecture, no Arduino)
  (all variants are built on pull requests and release tags)

Feature groups are combined instead of one variant per feature: a variant is
a realistic user configuration that exercises several features together.
"""

# ---------------------------------------------------------------------------
# Build targets
# ---------------------------------------------------------------------------

# arduino-cli downloaded by --setup-arduino into build/arduino-cli/bin
# (the one installed on the PC is never used)
ARDUINO_CLI_VERSION = "1.1.1"

# Arduino cores used for compatibility checks (reference versions)
ARDUINO_CORES = {
    "esp32:esp32": {
        "version": "3.0.4",
        "url": "https://espressif.github.io/arduino-esp32/package_esp32_index.json",
        # properties that receive the variant flags, without overriding the
        # core defaults
        "flags_properties": ["build.defines"],
    },
    "esp8266:esp8266": {
        "version": "3.1.1",
        "url": "https://arduino.esp8266.com/stable/package_esp8266com_index.json",
        "flags_properties": ["compiler.cpp.extra_flags", "compiler.c.extra_flags"],
    },
}

ARDUINO_FQBN = {
    "esp32": "esp32:esp32:esp32:PartitionScheme=min_spiffs,CPUFreq=240,FlashMode=qio,FlashSize=4M,DebugLevel=none",
    "esp32s3": "esp32:esp32:esp32s3:PartitionScheme=min_spiffs,CPUFreq=240,FlashMode=qio,FlashSize=4M,DebugLevel=none",
    "esp32c3": "esp32:esp32:esp32c3:PartitionScheme=min_spiffs,CPUFreq=160,FlashMode=qio,FlashSize=4M,DebugLevel=none",
    "esp8266": "esp8266:esp8266:generic:eesz=4M2M,xtal=160,FlashMode=dio,FlashFreq=40,ip=lm2f,dbg=Disabled,vt=flash,exception=disabled,ssl=basic,mmu=3232",
}

# Application partition size when the core does not report it (esp8266:
# eesz=4M2M, same as the PlatformIO esp8266dev env)
ARDUINO_APP_MAX = {
    "esp8266": 1044464,
}

# ---------------------------------------------------------------------------
# Feature groups (names aligned with the ESP3D-X service options when the
# feature exists in both firmwares)
# ---------------------------------------------------------------------------

# Every network service and authentication (ESP3D-X: WEB_SERVICES,
# WEBDAV_SERVICES, ESP3D_AUTHENTICATION, UPDATE_SERVICE)
WEB_SERVICES = {
    "AUTHENTICATION_FEATURE": True,
    "TELNET_FEATURE": True,
    "GLOBAL_FILESYSTEM_FEATURE": True,
    "WEBDAV_FEATURE": "FS_ROOT",
    "FTP_FEATURE": "FS_ROOT",
    "OTA_FEATURE": True,
}

# Printer SD card shared with ESP3D (ESP3D-X: SD_SHARED_SERVICE)
SD_SHARED = {
    "SD_DEVICE_CONNECTION": "ESP_SHARED_SD",
    "SD_DEVICE": "ESP_SD_NATIVE",
    "SD_TIMESTAMP_FEATURE": True,
    "SD_UPDATE_FEATURE": True,
    "GLOBAL_FILESYSTEM_FEATURE": True,
    "WEBDAV_FEATURE": "FS_ROOT",
}

# SdFat2 library on an SD card only used by ESP3D (ESP3D-X: SD_CARD_SERVICE)
SD_CARD_SDFAT2 = {
    "SD_DEVICE_CONNECTION": "ESP_NOT_SHARED_SD",
    "SD_DEVICE": "ESP_SDFAT2",
    "SD_TIMESTAMP_FEATURE": True,
    "FTP_FEATURE": "FS_SD",
}

# Native SD library on an SD card only used by ESP3D
SD_CARD_NATIVE = {
    "SD_DEVICE_CONNECTION": "ESP_NOT_SHARED_SD",
    "SD_DEVICE": "ESP_SD_NATIVE",
    "SD_TIMESTAMP_FEATURE": True,
}

# Screen on the ESP board (I2C OLED) + buzzer + I2C sensor + reset pin
# (ESP3D only: ESP3D-X has TFT_UI_SERVICE)
ESP_SCREEN_OLED = {
    "DISPLAY_DEVICE": "OLED_I2C_SSD1306_128X64",
    "PRINTER_HAS_DISPLAY": True,
    "BUZZER_DEVICE": True,
    "ESP3D_BUZZER_PIN": True,  # 33 as in configuration.h (ESP32)
    "SENSOR_DEVICE": "BMP280_DEVICE",
    "PIN_RESET_FEATURE": True,
    "ESP3D_RESET_PIN": True,
}

# Everything optional removed: catches code that is not guarded by its feature
# (ESP3D-X: every option OFF)
MINIMAL = {
    "HTTP_FEATURE": False,
    "WS_DATA_FEATURE": False,
    "NOTIFICATION_FEATURE": False,
    "CAPTIVE_PORTAL_FEATURE": False,
    "MDNS_FEATURE": False,
    "SSDP_FEATURE": False,
    "FILESYSTEM_FEATURE": False,
    "FILESYSTEM_TIMESTAMP_FEATURE": False,
    "WEB_UPDATE_FEATURE": False,
    "DIRECT_PIN_FEATURE": False,
    "GCODE_HOST_FEATURE": False,
    "ESP_GOT_IP_HOOK": False,
    "ESP_GOT_DATE_TIME_HOOK": False,
    "TELNET_FEATURE": True,
}

# Development build: logs at debug level (compiles every log statement)
DEBUG_LOG = {
    "ESP_LOG_FEATURE": "LOG_OUTPUT_SERIAL0",
    "ESP3D_LOG_LEVEL": "LOG_LEVEL_DEBUG",
    "ESP_BENCHMARK_FEATURE": True,
}

# Native USB CDC on chips whose PlatformIO env does not enable it (C3, C6)
USB_CDC_FLAGS = "-DARDUINO_USB_CDC_ON_BOOT=1 -DARDUINO_USB_MODE=1"


def merge(*groups):
    result = {}
    for group in groups:
        result.update(group)
    return result


def log(output):
    """Log output at debug level (compiles every log statement)."""
    return {"ESP_LOG_FEATURE": output, "ESP3D_LOG_LEVEL": "LOG_LEVEL_DEBUG"}


# ---------------------------------------------------------------------------
# Variants
# ---------------------------------------------------------------------------

def pio(env, config=None, tags=(), desc="", flags=""):
    """flags: extra build flags, passed through PLATFORMIO_BUILD_FLAGS and
    added to the env's build_flags (board level options such as USB CDC)."""
    return {"tool": "pio", "target": env, "config": config or {},
            "tags": list(tags), "desc": desc, "flags": flags}


def arduino(board, config=None, tags=(), desc=""):
    return {"tool": "arduino", "target": board, "config": config or {},
            "tags": list(tags), "desc": desc, "flags": ""}


# Per chip: one "<chip>-full" (as many features as fit) and one
# "<chip>-minimal"; the other variants give every configuration value at
# least one build (python tools/build_variants/build_variants.py --coverage).
VARIANTS = {
    # ---------------- Light set (every push): one per architecture ---------
    "esp32-full": pio("esp32dev", merge(WEB_SERVICES, SD_SHARED,
                                        ESP_SCREEN_OLED, DEBUG_LOG,
                                        {"ESP_SERIAL_OUTPUT": "USE_SERIAL_2"}),
                      tags=["light"],
                      desc="network + auth, shared SD, OLED, debug logs"),
    "esp32s3-full": pio("esp32-s3", merge(WEB_SERVICES, SD_CARD_SDFAT2,
                                          log("LOG_OUTPUT_SERIAL2"), {
                                              "USB_SERIAL_FEATURE": True,
                                              "ESP_SERIAL_BRIDGE_OUTPUT": "USE_SERIAL_1"}),
                        tags=["light"],
                        desc="network + auth, USB-OTG host serial, SdFat2, serial bridge, log serial 2"),
    "esp32c3-full": pio("esp32-c3", merge(WEB_SERVICES, SD_CARD_NATIVE,
                                          log("LOG_OUTPUT_WEBSOCKET"), {
                                              "FTP_FEATURE": "FS_SD",
                                              "SENSOR_DEVICE": "DHT11_DEVICE",
                                              "ESP3D_SENSOR_PIN": "4"}),
                        tags=["light"],
                        desc="network + auth, native SD not shared, DHT11, log websocket"),
    "esp8266-full": pio("esp8266dev", merge(WEB_SERVICES, SD_SHARED, {
        "DISPLAY_DEVICE": "OLED_I2C_SSD1306_128X64",
        "PRINTER_HAS_DISPLAY": True}),
        tags=["light"], desc="network + auth, shared SD, OLED"),

    # ---------------- ESP32 ----------------
    "esp32-default": pio("esp32dev", desc="configuration.h as shipped"),
    "esp32-minimal": pio("esp32dev", MINIMAL,
                         desc="telnet only, every optional feature removed"),
    "esp32-network": pio("esp32dev", merge(WEB_SERVICES, log("LOG_OUTPUT_TELNET")),
                         desc="authentication + all network services, log telnet"),
    "esp32-sd-shared": pio("esp32dev", merge(SD_SHARED, {
        "SD_CARD_TYPE": "ESP_FYSETC_WIFI_PRO_SDCARD"}),
        desc="shared printer SD card (FYSETC WiFi Pro), SD update, WebDav"),
    "esp32-sdfat2": pio("esp32dev", SD_CARD_SDFAT2,
                        desc="SdFat2 library, FTP on SD"),
    "esp32-sdio-shared": pio("esp32dev", {
        "SD_DEVICE_CONNECTION": "ESP_SHARED_SD",
        "SD_DEVICE": "ESP_SDIO",
        "SDIO_BIT_MODE": "SD_FOUR_BIT_MODE",
        "SD_UPDATE_FEATURE": True},
        desc="shared SD card on SDIO 4 bits, SD update"),
    "esp32-oled": pio("esp32dev", ESP_SCREEN_OLED, desc="OLED screen, buzzer, sensor, reset pin"),
    "esp32-tft-135x240": pio("esp32-TTGO_T_Display",
                             {"DISPLAY_DEVICE": "TFT_SPI_ST7789_135X240"},
                             desc="TTGO T-Display screen"),
    "esp32-tft-240x240": pio("esp32-ST7789",
                             {"DISPLAY_DEVICE": "TFT_SPI_ST7789_240X240"},
                             desc="ST7789 240x240 screen"),
    "esp32-bt": pio("esp32-wrover", {"BLUETOOTH_FEATURE": True,
                                     "AUTHENTICATION_FEATURE": True},
                    desc="WiFi + Bluetooth serial + authentication (PSRAM, 8MB)"),
    "esp32-bt-only": pio("esp32-bt-only", {"BLUETOOTH_FEATURE": True,
                                      "WIFI_FEATURE": False,
                                      "ESP_GOT_IP_HOOK": False,
                                      "ESP_GOT_DATE_TIME_HOOK": False},
                         desc="Bluetooth without network"),
    "esp32-eth": pio("esp32dev", {"ETH_FEATURE": True,
                                  "AUTHENTICATION_FEATURE": True},
                     desc="WiFi + W5500 ethernet (SPI)"),
    "esp32-eth-rmii": pio("esp32dev", {
        "ETH_FEATURE": True,
        "ESP3D_ETH_PHY_TYPE": "TYPE_ETH_PHY_LAN8720",
        "ESP3D_ETH_CLK_MODE": "MODE_ETH_CLOCK_GPIO0_IN",
        "ESP3D_ETH_PHY_POWER_PIN": "16",
        "ESP3D_ETH_PHY_MDC_PIN": "23",
        "ESP3D_ETH_PHY_MDIO_PIN": "18"},
        desc="WiFi + LAN8720 RMII ethernet (WT32-ETH01 pins)"),
    "esp32-mks": pio("esp32dev", {"COMMUNICATION_PROTOCOL": "MKS_SERIAL",
                                  "ESP_SERIAL_OUTPUT": "USE_SERIAL_1",
                                  "ESP3D_MKS_ESP_FLAG_PIN": "32",
                                  "ESP3D_MKS_BOARD_FLAG_PIN": "33"},
                     desc="MKS serial protocol on serial 1, custom flag pins 32/33"),
    "esp32-lua": pio("esp32dev", {"ESP_LUA_INTERPRETER_FEATURE": True,
                                  "ESP_AUTOSTART_SCRIPT": '"[ESP300]/FS/init.lua\\n"'},
                     desc="Lua interpreter + autostart script"),
    "esp32-bridge-prefs": pio("esp32dev", merge(log("LOG_OUTPUT_SERIAL1"), {
        "ESP_SERIAL_BRIDGE_OUTPUT": "USE_SERIAL_2",
        "ESP_SAVE_SETTINGS": "SETTINGS_IN_PREFERENCES",
        "FILESYSTEM_FEATURE": "ESP_FAT_FILESYSTEM"}),
        desc="serial bridge on serial 2, settings in preferences, FAT filesystem, log serial 1"),
    "esp32-core-4.4.7": pio("esp32_4_4_7", desc="legacy Arduino core 2.x"),
    "esp32-cam": pio("esp32cam", {
        "CAMERA_DEVICE": "CAMERA_MODEL_AI_THINKER",
        "SD_DEVICE_CONNECTION": "ESP_NOT_SHARED_SD",
        "SD_DEVICE": "ESP_SDIO",
        "SDIO_BIT_MODE": "SD_ONE_BIT_MODE",
        "WEBDAV_FEATURE": "FS_SD"},
        desc="ESP32-CAM camera (PSRAM) + its SD slot (SDIO 1 bit), WebDav on SD"),

    # ---------------- ESP32-S2 ----------------
    "esp32s2-minimal": pio("esp32-s2", MINIMAL,
                           desc="telnet only, every optional feature removed"),
    "esp32s2-full": pio("esp32-s2", merge(WEB_SERVICES, SD_CARD_NATIVE, {
        "USB_SERIAL_FEATURE": True,
        "WEBDAV_FEATURE": "FS_FLASH",
        "FTP_FEATURE": "FS_FLASH",
        "SENSOR_DEVICE": "ANALOG_DEVICE",
        "ESP3D_SENSOR_PIN": "1"}),
        desc="network + auth, USB-OTG host serial, native SD not shared, WebDav/FTP on flash, analog sensor"),
    "esp32s2-mini": pio("wemos_s2_mini", desc="Wemos S2 mini, USB-CDC client"),

    # ---------------- ESP32-S3 ----------------
    "esp32s3-default": pio("esp32-s3", desc="configuration.h as shipped"),
    "esp32s3-minimal": pio("esp32-s3", MINIMAL,
                           desc="telnet only, every optional feature removed"),
    "esp32s3-camera": pio("esp32-s3-xiao", merge(log("LOG_OUTPUT_USB_CDC"), {
        "CAMERA_DEVICE": "CAMERA_MODEL_XIAO_ESP32S3"}),
        desc="XIAO ESP32-S3 camera (PSRAM, USB-CDC client), log USB CDC"),
    "esp32s3-touch-lcd147": pio("esp32_s3_touch_lcd147", desc="USB-CDC client + SDIO 4 bits (board env)"),

    # ---------------- ESP32-C3 / C6 ----------------
    "esp32c3-default": pio("esp32-c3", desc="configuration.h as shipped"),
    "esp32c3-minimal": pio("esp32-c3", merge(MINIMAL, {"USB_CDC_CLIENT_FEATURE": True}),
                           flags=USB_CDC_FLAGS,
                           desc="telnet only + USB-CDC client, every optional feature removed"),
    "esp32c6-default": pio("esp32-c6", desc="configuration.h as shipped"),
    "esp32c6-minimal": pio("esp32-c6", MINIMAL,
                           desc="telnet only, every optional feature removed"),
    "esp32c6-full": pio("esp32-c6", merge(WEB_SERVICES, SD_CARD_SDFAT2, {
        "SENSOR_DEVICE": "BME280_DEVICE",
        "USB_CDC_CLIENT_FEATURE": True}),
        flags=USB_CDC_FLAGS,
        desc="network + auth, SdFat2, BME280 sensor, USB-CDC client"),

    # ---------------- ESP8266 ----------------
    "esp8266-default": pio("esp8266dev", desc="configuration.h as shipped"),
    "esp8266-minimal": pio("esp8285", merge(MINIMAL, {"SERIAL_COMMAND_FEATURE": False}),
                           desc="ESP8285 1MB, telnet only, no serial ESP commands"),
    "esp8266-network": pio("esp8266dev", merge(WEB_SERVICES, log("LOG_OUTPUT_SERIAL1"), {
        "ESP_AUTOSTART_SCRIPT_FILE": True}),
        desc="authentication + all network services, autostart script file, log serial 1"),
    "esp8266-sd-shared": pio("esp8266dev", merge(SD_SHARED, {
        "SD_DEVICE": "ESP_SDFAT2",
        "WEBDAV_FEATURE": "FS_SD"}),
        desc="shared printer SD card with SdFat2, WebDav on SD"),
    "esp8266-sdfat2": pio("esp8266dev", SD_CARD_SDFAT2, desc="SdFat2 library"),
    "esp8266-mks": pio("esp8266dev", {"COMMUNICATION_PROTOCOL": "MKS_SERIAL",
                                      "TELNET_FEATURE": True},
                       desc="MKS serial protocol (MKS WiFi module) + telnet"),
    "esp8266-oled": pio("esp8266dev", merge(ESP_SCREEN_OLED, {
        "ESP3D_BUZZER_PIN": "14",
        "DISPLAY_DEVICE": "OLED_I2C_SSDSH1106_132X64",
        "SENSOR_DEVICE": "DHT22_DEVICE",
        "ESP3D_SENSOR_PIN": "12"}),
        desc="SH1106 OLED screen, buzzer, DHT22 sensor, reset pin"),
    "esp01s-default": pio("esp01s_160mhz", desc="ESP-01S 1MB flash"),

    # ---------------- Arduino IDE compatibility ----------------
    "arduino-esp32": arduino("esp32", desc="Arduino core compatibility"),
    "arduino-esp32s3": arduino("esp32s3", desc="Arduino core compatibility"),
    "arduino-esp32c3": arduino("esp32c3", desc="Arduino core compatibility"),
    "arduino-esp8266": arduino("esp8266", desc="Arduino core compatibility"),
}

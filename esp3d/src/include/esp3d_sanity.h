/*
  esp3d_sanity.h - esp3d sanity check functions

  Copyright (c) 2014 Luc Lebosse. All rights reserved.

  This code is free software; you can redistribute it and/or
  modify it under the terms of the GNU Lesser General Public
  License as published by the Free Software Foundation; either
  version 2.1 of the License, or (at your option) any later version.

  This code is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
  Lesser General Public License for more details.

  You should have received a copy of the GNU Lesser General Public
  License along with This code; if not, write to the Free Software
  Foundation, Inc., 51 Franklin St, Fifth Floor, Boston, MA  02110-1301  USA
*/

#pragma once

/**************************
 * Arduino core version
 * ***********************/
#if ESP_ARDUINO_VERSION_MAJOR == 1
#error "ESP3D does not support Arduino Core 1.x.x"
#endif

/**************************
 * Settings
 * ***********************/
#if (ESP_SAVE_SETTINGS == SETTINGS_IN_PREFERENCES) && \
    defined(ARDUINO_ARCH_ESP8266)
#error Preferences library is not available for ESP8266
#endif

#if !defined(ESP_SAVE_SETTINGS)
#error Choose Preferences or EEPROM for settings
#endif

/**************************
 * Debug
 * ***********************/

#if defined(ESP_LOG_FEATURE)
// always displayed: a log build must not be deployed
#warning ESP_LOG_FEATURE is enabled: development build, do not deploy
#if ESP_LOG_FEATURE == ESP_SERIAL_OUTPUT
#if not defined(ESP_NO_SANITY_CHECK)
#warning You use same serial for output and log
#endif  // SANITY_ESP3D_H
#endif  // ESP_LOG_FEATURE == ESP_SERIAL_OUTPUT
#if (ESP_LOG_FEATURE == LOG_OUTPUT_SERIAL2) && defined(ARDUINO_ARCH_ESP8266)
#error Serial 2 is not available in ESP8266 for log
#endif  // ESP_LOG_FEATURE == LOG_OUTPUT_SERIAL2 ) && ARDUINO_ARCH_ESP8266
#if (ESP_LOG_FEATURE == LOG_OUTPUT_USB_CDC) && !ARDUINO_USB_CDC_ON_BOOT
#error LOG_OUTPUT_USB_CDC needs ARDUINO_USB_CDC_ON_BOOT=1 (native USB board)
#endif  // ESP_LOG_FEATURE == LOG_OUTPUT_USB_CDC && !ARDUINO_USB_CDC_ON_BOOT
#if (ESP_LOG_FEATURE == LOG_OUTPUT_USB_CDC) && defined(USB_CDC_CLIENT_FEATURE)
#if not defined(ESP_NO_SANITY_CHECK)
#warning You use same USB CDC port for client and log
#endif  // ESP_NO_SANITY_CHECK
#endif  // ESP_LOG_FEATURE == LOG_OUTPUT_USB_CDC && USB_CDC_CLIENT_FEATURE
#endif  // ESP_LOG_FEATURE

/**************************
 * Serial
 * ***********************/

#if !defined(ESP_SERIAL_OUTPUT) && COMMUNICATION_PROTOCOL != SOCKET_SERIAL
#error ESP_SERIAL_OUTPUT must be defined
#endif  //! defined(ESP_SERIAL_OUTPUT) && COMMUNICATION_PROTOCOL!=SOCKET_SERIAL

#if COMMUNICATION_PROTOCOL != SOCKET_SERIAL && \
    defined(ESP_SERIAL_BRIDGE_OUTPUT) &&       \
    ESP_SERIAL_OUTPUT == ESP_SERIAL_BRIDGE_OUTPUT
#error ESP_SERIAL_OUTPUT cannot be same as ESP_SERIAL_BRIDGE_OUTPUT
#endif  //! defined(ESP_SERIAL_OUTPUT) && COMMUNICATION_PROTOCOL!=SOCKET_SERIAL

#if (ESP_SERIAL_OUTPUT == USE_SERIAL2) && defined(ARDUINO_ARCH_ESP8266)
#error Serial 2 is not available in ESP8266
#endif  // ESP_SERIAL_OUTPUT == USE_SERIAL_2 ) && ARDUINO_ARCH_ESP8266

#if COMMUNICATION_PROTOCOL == MKS_SERIAL
#if defined(PRINTER_HAS_DISPLAY)
#error MKS serial protocol is not compatible with `PRINTER_HAS_DISPLAY`, comment `PRINTER_HAS_DISPLAY` in configuration.h
#endif  // defined(PRINTER_HAS_DISPLAY)
#if defined(ESP_SERIAL_BRIDGE_OUTPUT)
#error MKS serial protocol is not compatible with serial bridge output
#endif  // defined(ESP_SERIAL_BRIDGE_OUTPUT)
// MKS flag pins
#if ESP3D_MKS_ESP_FLAG_PIN < 0 || ESP3D_MKS_BOARD_FLAG_PIN < 0
#error ESP3D_MKS_ESP_FLAG_PIN and ESP3D_MKS_BOARD_FLAG_PIN must be set for MKS serial protocol
#endif  // flag pins not set
#if ESP3D_MKS_ESP_FLAG_PIN == ESP3D_MKS_BOARD_FLAG_PIN
#error ESP3D_MKS_ESP_FLAG_PIN and ESP3D_MKS_BOARD_FLAG_PIN cannot be the same pin
#endif  // same flag pins
#if ESP3D_MKS_ESP_FLAG_PIN == ESP_RX_PIN || ESP3D_MKS_ESP_FLAG_PIN == ESP_TX_PIN || \
    ESP3D_MKS_BOARD_FLAG_PIN == ESP_RX_PIN || ESP3D_MKS_BOARD_FLAG_PIN == ESP_TX_PIN
#error MKS flag pins cannot be the serial RX/TX pins (ESP_RX_PIN / ESP_TX_PIN)
#endif  // flag pins on serial pins
#if defined(ARDUINO_ARCH_ESP8266)
#if ESP3D_MKS_ESP_FLAG_PIN > 16 || ESP3D_MKS_BOARD_FLAG_PIN > 16 ||       \
    (ESP3D_MKS_ESP_FLAG_PIN >= 6 && ESP3D_MKS_ESP_FLAG_PIN <= 11) || \
    (ESP3D_MKS_BOARD_FLAG_PIN >= 6 && ESP3D_MKS_BOARD_FLAG_PIN <= 11)
#error MKS flag pins must be ESP8266 GPIO 0-5 or 12-16 (6-11 are used by the flash)
#endif  // ESP8266 pins
#endif  // ARDUINO_ARCH_ESP8266
#if defined(ARDUINO_ARCH_ESP32) && defined(SOC_GPIO_PIN_COUNT)
#if ESP3D_MKS_ESP_FLAG_PIN >= SOC_GPIO_PIN_COUNT || \
    ESP3D_MKS_BOARD_FLAG_PIN >= SOC_GPIO_PIN_COUNT
#error MKS flag pins do not exist on this chip
#endif  // pins out of range
#endif  // ARDUINO_ARCH_ESP32 && SOC_GPIO_PIN_COUNT
#if defined(CONFIG_IDF_TARGET_ESP32) && ESP3D_MKS_ESP_FLAG_PIN >= 34
#error ESP3D_MKS_ESP_FLAG_PIN is an output: ESP32 GPIO 34-39 are input only
#endif  // ESP32 input only pins
#endif  // COMMUNICATION_PROTOCOL == MKS_SERIAL

/**************************
 * USB-Serial
 * ***********************/
#if defined(USB_SERIAL_FEATURE) && (!defined(ARDUINO_ARCH_ESP32) || (!defined(CONFIG_IDF_TARGET_ESP32S2) && !defined(CONFIG_IDF_TARGET_ESP32S3)))
#error USB-Serial is only available for ESP32 S2 and S3
#endif

/**************************
 * USB-CDC (native USB device)
 * ***********************/
#if defined(USB_CDC_CLIENT_FEATURE) || (defined(ESP_LOG_FEATURE) && ESP_LOG_FEATURE == LOG_OUTPUT_USB_CDC)
#if !defined(ARDUINO_ARCH_ESP32) || !ARDUINO_USB_CDC_ON_BOOT
#error USB-CDC needs a native USB ESP32 (S2/S3/C3/C6) built with ARDUINO_USB_CDC_ON_BOOT=1
#endif
#if defined(USB_SERIAL_FEATURE)
#error USB-CDC (device) and USB-OTG (host, USB_SERIAL_FEATURE) cannot be used together
#endif
#endif


/**************************
 * Bluetooth
 * ***********************/
// Bluetooth serial needs classic Bluetooth: ESP32 only (not S2/S3/C3/C6)
#if (defined(BLUETOOTH_FEATURE) && !defined(ARDUINO_ARCH_ESP32)) || (defined(BLUETOOTH_FEATURE) && (defined(CONFIG_IDF_TARGET_ESP32S2) || defined(CONFIG_IDF_TARGET_ESP32S3) || defined(CONFIG_IDF_TARGET_ESP32C3) || defined(CONFIG_IDF_TARGET_ESP32C6)))
#error Bluetooth is only available for ESP32
#endif
// WiFi + Bluetooth stacks do not fit in internal RAM / standard app partition
#if defined(BLUETOOTH_FEATURE) && defined(WIFI_FEATURE) && \
    !defined(BOARD_HAS_PSRAM)
#error Bluetooth with WiFi needs a board with PSRAM (BOARD_HAS_PSRAM)
#endif

/**************************
 * Ethernet
 * ***********************/
#if defined(ETH_FEATURE) && defined(ARDUINO_ARCH_ESP8266)
#error Ethernet is not available in ESP8266
#endif
#if defined(ETH_FEATURE) && defined(ARDUINO_ARCH_ESP32)
#if !defined(ESP3D_ETH_PHY_TYPE)
#error ETH_FEATURE needs ESP3D_ETH_PHY_TYPE
#endif  // !ESP3D_ETH_PHY_TYPE
// Only these PHY types have a code path in ethconfig.cpp
#if ESP3D_ETH_PHY_TYPE == TYPE_ETH_PHY_DM9051 || \
    ESP3D_ETH_PHY_TYPE == TYPE_ETH_PHY_KSZ8851
#error This ethernet PHY type is not supported, use TYPE_ETH_PHY_W5500 or a RMII PHY (ESP32)
#endif  // DM9051 || KSZ8851
// RMII PHYs need the internal EMAC, ESP32 only
#if ESP3D_ETH_PHY_TYPE != TYPE_ETH_PHY_W5500 &&                           \
    (defined(CONFIG_IDF_TARGET_ESP32S2) || defined(CONFIG_IDF_TARGET_ESP32S3) || \
     defined(CONFIG_IDF_TARGET_ESP32C3) || defined(CONFIG_IDF_TARGET_ESP32C6))
#error RMII ethernet PHYs need an ESP32 (EMAC), use TYPE_ETH_PHY_W5500 on S2/S3/C3/C6
#endif  // RMII outside ESP32
#if ESP3D_ETH_PHY_TYPE == TYPE_ETH_PHY_W5500
#if defined(ETHERNET_SPI_USE_SPI) && defined(ETHERNET_SPI_USE_SPI2)
#if ETHERNET_SPI_USE_SPI == 1 && ETHERNET_SPI_USE_SPI2 == 1
#error ETHERNET_SPI_USE_SPI and ETHERNET_SPI_USE_SPI2 cannot both be 1
#endif  // both 1
#endif  // both defined
// ETHERNET_SPI_USE_SPI2 uses SPI3_HOST, which C3/C6 do not have
#if defined(ETHERNET_SPI_USE_SPI2) && \
    (defined(CONFIG_IDF_TARGET_ESP32C3) || defined(CONFIG_IDF_TARGET_ESP32C6))
#if ETHERNET_SPI_USE_SPI2 == 1
#error ETHERNET_SPI_USE_SPI2 is not available on ESP32 C3/C6, use ETHERNET_SPI_USE_SPI
#endif  // ETHERNET_SPI_USE_SPI2 == 1
#endif  // ETHERNET_SPI_USE_SPI2 && C3/C6
#endif  // W5500
#endif  // ETH_FEATURE && ARDUINO_ARCH_ESP32

/**************************
 * Hooks
 * ***********************/
#if defined(ESP_AUTOSTART_SCRIPT) || defined(ESP_AUTOSTART_SCRIPT_FILE) || \
    defined(ESP_GOT_IP_HOOK) || defined(ESP_GOT_DATE_TIME_HOOK)
#ifndef GCODE_HOST_FEATURE
#error GCODE_HOST_FEATURE is necessary for ESP_AUTOSTART_SCRIPT/ESP_AUTOSTART_SCRIPT_FILE/ESP_GOT_IP_HOOK/ESP_GOT_DATE_TIME_HOOK
#endif  // ifndef GCODE_HOST_FEATURE
#endif  // #if defined(ESP_AUTOSTART_SCRIPT) ||
        // defined(ESP_AUTOSTART_SCRIPT_FILE) || defined(ESP_GOT_IP_HOOK) ||
        // defined(ESP_GOT_DATE_TIME_HOOK)

#if defined(ESP_GOT_IP_HOOK) || defined(ESP_GOT_DATE_TIME_HOOK)
#if !defined(WIFI_FEATURE) && !defined(ETH_FEATURE)
#error Hooks need at least one network defined (WIFI_FEATURE or ETH_FEATURE)
#endif  //! defined(WIFI_FEATURE) && !defined(ETH_FEATURE)
#endif  // #if defined(ESP_GOT_IP_HOOK) || defined(ESP_GOT_DATE_TIME_HOOK)

/**************************
 * Filesystem
 * ***********************/
#if FILESYSTEM_FEATURE == ESP_FAT_FILESYSTEM && defined(ARDUINO_ARCH_ESP8266)
#error Fat FS is not available in ESP8266
#endif
#if FILESYSTEM_FEATURE == ESP_SPIFFS_FILESYSTEM && defined(ARDUINO_ARCH_ESP8266)
#error ESP_SPIFFS_FILESYSTEM is no more available in ESP8266, use ESP_LITTLEFS_FILESYSTEM instead
#endif

/**************************
 * Camera
 * ***********************/
#if defined(CAMERA_DEVICE) && defined(ARDUINO_ARCH_ESP8266)
#error Camera is not available in ESP8266
#endif

/**************************
 * Buzzer
 * ***********************/
#if defined(BUZZER_DEVICE) && !defined(ESP3D_BUZZER_PIN)
#error BUZZER_DEVICE needs ESP3D_BUZZER_PIN to be defined
#endif

/**************************
 * SD
 * ***********************/
#if defined(SD_DEVICE) && defined(ARDUINO_ARCH_ESP8266)
#if SD_DEVICE == ESP_SDIO
#error SDIO is not available in ESP8266
#endif
#endif
// SDIO needs the SD/MMC host: ESP32 and ESP32-S3 only
#if defined(SD_DEVICE) && defined(ARDUINO_ARCH_ESP32)
#if SD_DEVICE == ESP_SDIO &&                                    \
    (defined(CONFIG_IDF_TARGET_ESP32S2) || defined(CONFIG_IDF_TARGET_ESP32C3) || \
     defined(CONFIG_IDF_TARGET_ESP32C6))
#error SDIO is only available on ESP32 and ESP32-S3, use ESP_SD_NATIVE or ESP_SDFAT2
#endif  // SDIO on S2/C3/C6
#endif  // SD_DEVICE && ARDUINO_ARCH_ESP32

#if defined(SD_DEVICE_CONNECTION) && defined(PIN_RESET_FEATURE) && \
    ESP3D_RESET_PIN != -1
#if SD_DEVICE_CONNECTION == ESP_SHARED_SD && \
    ESP_FLAG_SHARED_SD_PIN == ESP3D_RESET_PIN
#error ESP_FLAG_SHARED_SD_PIN and ESP3D_RESET_PIN are same, it is not allowed.
#endif
#endif

#if SD_CARD_TYPE == ESP_FYSETC_WIFI_PRO_SDCARD && \
    (SD_DEVICE != ESP_SD_NATIVE || SD_DEVICE_CONNECTION != ESP_SHARED_SD)
#error ESP_FYSETC_WIFI_PRO_SDCARD only works with ESP_SD_NATIVE and ESP_SHARED_SD
#define ESP_NO_SANITY_CHECK 1
#endif  // SD_CARD_TYPE == ESP_FYSETC_WIFI_PRO_SDCARD && SD_DEVICE !=
        // ESP_SD_NATIVE && SD_DEVICE_CONNECTION!=ESP_SHARED_SD

/**************************
 * FTP
 * ***********************/
#if defined(FTP_FEATURE) && !defined(GLOBAL_FILESYSTEM_FEATURE)
#if FTP_FEATURE == FS_ROOT
#error FTP_FEATURE == FS_ROOT is not available because GLOBAL_FILESYSTEM_FEATURE is not enabled
#endif
#endif

#if defined(FTP_FEATURE) && !defined(FILESYSTEM_FEATURE)
#if FTP_FEATURE == FS_FLASH
#error FTP_FEATURE == FS_FLASH is not available because FILESYSTEM_FEATURE is not enabled
#endif
#endif

#if defined(FTP_FEATURE) && !defined(SD_DEVICE)
#if FTP_FEATURE == FS_SD
#error FTP_FEATURE == FS_SD is not available because SD_DEVICE is not enabled
#endif
#endif

/**************************
 * WebDav
 * ***********************/
#if defined(WEBDAV_FEATURE) && !defined(GLOBAL_FILESYSTEM_FEATURE)
#if WEBDAV_FEATURE == FS_ROOT
#error WEBDAV_FEATURE == FS_ROOT is not available because GLOBAL_FILESYSTEM_FEATURE is not enabled
#endif
#endif

#if defined(WEBDAV_FEATURE) && !defined(FILESYSTEM_FEATURE)
#if WEBDAV_FEATURE == FS_FLASH
#error WEBDAV_FEATURE == FS_FLASH is not available because FILESYSTEM_FEATURE is not enabled
#endif
#endif

#if defined(WEBDAV_FEATURE) && !defined(SD_DEVICE)
#if WEBDAV_FEATURE == FS_SD
#error WEBDAV_FEATURE == FS_SD is not available because SD_DEVICE is not enabled
#endif
#endif

/**************************
 * Update
 * ***********************/
#if defined(SD_UPDATE_FEATURE) && !defined(SD_DEVICE)
#error SD_UPDATE_FEATURE is not available because SD_DEVICE is not enabled
#endif

/**************************
 * Lua
 * ***********************/
#if defined(ESP_LUA_INTERPRETER_FEATURE) && (defined(ARDUINO_ARCH_ESP8266) ||  defined(ARDUINO_ARCH_ESP8285))
#error ESP_LUA_INTERPRETER_FEATURE is not available for  ESP8266 and ESP8285   
#endif  // SANITY_CHECK

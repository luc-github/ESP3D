/*
  mks_service.cpp -  mks communication service functions class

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

#include "../../include/esp3d_config.h"
#if COMMUNICATION_PROTOCOL == MKS_SERIAL
#include "../../core/esp3d_message.h"
#include "../../core/esp3d_settings.h"
#include "../http/http_server.h"
#include "../network/netconfig.h"
#include "../serial/serial_service.h"
#if defined(TELNET_FEATURE )
#include "../telnet/telnet_server.h"
#endif// TELNET_FEATURE 
#include "../wifi/wificonfig.h"
#include "mks_service.h"
#if defined(ARDUINO_ARCH_ESP32)
#include <esp_mac.h>
#endif  // ARDUINO_ARCH_ESP32

// Flag pins: ESP3D_MKS_ESP_FLAG_PIN / ESP3D_MKS_BOARD_FLAG_PIN (esp3d_pins.h)
// Flag pins values
#define BOARD_READY_FLAG_VALUE LOW

// Frame offsets
#define MKS_FRAME_HEAD_OFFSET 0
#define MKS_FRAME_TYPE_OFFSET 1
#define MKS_FRAME_DATALEN_OFFSET 2
#define MKS_FRAME_DATA_OFFSET 4

// Frame flags
#define MKS_FRAME_HEAD_FLAG (char)0xa5
#define MKS_FRAME_TAIL_FLAG (char)0xfc

// Network states
#define MKS_FRAME_NETWORK_OK_STATE (char)0x0a
#define MKS_FRAME_NETWORK_FAIL_STATE (char)0x05
#define MKS_FRAME_NETWORK_ERROR_STATE (char)0x0e

// Network modes
#define MKS_FRAME_NETWORK_AP_MODE (char)0x01
#define MKS_FRAME_NETWORK_STA_MODE (char)0x02
#define MKS_FRAME_NETWORK_APSTA_MODE (char)0x03

// Cloud states
#define MKS_FRAME_CLOUD_BINDED_STATE (char)0x12
#define MKS_FRAME_CLOUD_NOT_BINDED_STATE (char)0x11
#define MKS_FRAME_CLOUD_DISCONNECTED_STATE (char)0x10
#define MKS_FRAME_CLOUD_DISABLED_STATE (char)0x00

// Data types
#define MKS_FRAME_DATA_NETWORK_TYPE (char)0x0
#define MKS_FRAME_DATA_COMMAND_TYPE (char)0x1
#define MKS_FRAME_DATA_FIRST_FRAGMENT_TYPE (char)0x2
#define MKS_FRAME_DATA_FRAGMENT_TYPE (char)0x3
#define MKS_FRAME_DATA_HOTSPOTS_LIST_TYPE (char)0x4
#define MKS_FRAME_DATA_STATIC_IP_TYPE (char)0x5

#define MKS_TYPE_NET (char)0x0
#define MKS_TYPE_PRINTER (char)0x1
// MKS_TYPE_TRANSFER (0x2) is in mks_service.h
#define MKS_TYPE_EXCEPTION (char)0x3
#define MKS_TYPE_CLOUD (char)0x4
#define MKS_TYPE_UNBIND (char)0x5
#define MKS_TYPE_WID (char)0x6
#define MKS_TYPE_SCAN_WIFI (char)0x7
#define MKS_TYPE_MANUAL_IP (char)0x8
#define MKS_TYPE_WIFI_CTRL (char)0x9

#define CONNECT_STA 0x1
#define DISCONNECT_STA 0x2
#define REMOVE_STA_INFO 0x3

#define UNKNOW_STATE 0x0
#define ERROR_STATE 0x1
#define SUCCESS_STATE 0x2
// Sent by the development version of Marlin when the file is open
#define STARTED_STATE 0x3

// Printer states (M997)
#define PRINTER_UNKNOWN 0
#define PRINTER_IDLE 1
#define PRINTER_BUSY 2

// Fragment number that never follows the previous one
#define ABORT_FRAGMENT_NUMBER 0x7FFFFFFF

// Marlin ignores the whole list when it holds 20 hotspots or more
#define NB_HOTSPOT_MAX 19
// Marlin keeps a hotspot name only if it is shorter than 32 bytes
#define HOTSPOT_NAME_MAX_SIZE 31

// Timeouts (ms) to wait for the board ready line
// upload fragments, scan result: the board may be busy writing the file
#define FRAME_WAIT_TO_SEND_TIMEOUT 2000
// G-code and network frames, sent from the main loop: in command mode the
// ready line is low unless the board is leaving an upload (failed upload: up
// to 10.5 s), so do not block the loop for long
#define COMMAND_FRAME_WAIT_TIMEOUT 500
#define NET_FRAME_REFRESH_TIME 10000

#define UPLOAD_BAUD_RATE 1958400

// A frame whose bytes stop for longer than this is dropped
#define FRAME_BYTE_TIMEOUT 500

// one more byte: the decoder ends the data with 0x00
#if ESP3D_SERIAL_BUFFER_SIZE < (MKS_FRAME_RX_DATA_MAX_SIZE + 1)
#error ESP3D_SERIAL_BUFFER_SIZE is too small for the MKS frame decoder
#endif

// Decoder states
#define RX_WAIT_HEAD 0
#define RX_TYPE 1
#define RX_LEN_LOW 2
#define RX_LEN_HIGH 3
#define RX_DATA 4
#define RX_TAIL 5

// Pending frames queue: written by the serial receive task on ESP32, read by
// the main loop
#if defined(ARDUINO_ARCH_ESP32)
static portMUX_TYPE _pendingMux = portMUX_INITIALIZER_UNLOCKED;
#define PENDING_LOCK() portENTER_CRITICAL(&_pendingMux)
#define PENDING_UNLOCK() portEXIT_CRITICAL(&_pendingMux)
#else
#define PENDING_LOCK()
#define PENDING_UNLOCK()
#endif  // ARDUINO_ARCH_ESP32

bool MKSService::_started = false;
uint8_t MKSService::_frame[MKS_FRAME_SIZE] = {0};
char MKSService::_moduleId[22] = {0};
volatile uint8_t MKSService::_uploadStatus = UNKNOW_STATE;
volatile uint8_t MKSService::_printerState = PRINTER_UNKNOWN;
bool MKSService::_holdPendingFrames = false;
uint32_t MKSService::_lastGcodeFrameTime = 0;
uint32_t MKSService::_gcodeFrameGap = 0;
long MKSService::_commandBaudRate = 115200;
bool MKSService::_uploadMode = false;
bool MKSService::_netFrameRequested = false;
uint32_t MKSService::_lastNetFrameTime = 0;
uint8_t MKSService::_rxState = RX_WAIT_HEAD;
uint8_t MKSService::_rxType = 0;
size_t MKSService::_rxDataLen = 0;
uint32_t MKSService::_rxLastByteTime = 0;
MKSService::PendingFrame MKSService::_pendingFrames[MKS_PENDING_FRAMES_COUNT];
uint8_t MKSService::_pendingHead = 0;
uint8_t MKSService::_pendingCount = 0;

void MKSService::resetDecoder() {
  _rxState = RX_WAIT_HEAD;
  _rxDataLen = 0;
}

// Frame: head 0xA5, type, data length (2 bytes, LSB first), data, tail 0xFC.
// The tail is checked at its position (4 + data length), so a 0xFC in the
// data does not end the frame. A byte that breaks a frame is checked again as
// a possible head, so a broken frame does not hide the next one.
bool MKSService::decodeByte(uint8_t c, uint8_t *data, size_t &size,
                            uint8_t &type) {
  uint32_t now = millis();
  if (_rxState != RX_WAIT_HEAD &&
      (now - _rxLastByteTime) > FRAME_BYTE_TIMEOUT) {
    esp3d_log_e("Frame timeout, partial frame dropped");
    resetDecoder();
  }
  _rxLastByteTime = now;
  switch (_rxState) {
    case RX_WAIT_HEAD:
      break;
    case RX_TYPE:
      if (isFrame((char)c)) {
        _rxType = c;
        _rxState = RX_LEN_LOW;
        return false;
      }
      esp3d_log_e("Wrong frame type %x", c);
      resetDecoder();
      break;
    case RX_LEN_LOW:
      _rxDataLen = c;
      _rxState = RX_LEN_HIGH;
      return false;
    case RX_LEN_HIGH:
      _rxDataLen |= ((size_t)c) << 8;
      if (_rxDataLen > MKS_FRAME_RX_DATA_MAX_SIZE) {
        esp3d_log_e("Frame data length too big: %d", _rxDataLen);
        resetDecoder();
        break;
      }
      size = 0;
      _rxState = (_rxDataLen == 0) ? RX_TAIL : RX_DATA;
      return false;
    case RX_DATA:
      data[size] = c;
      size++;
      if (size >= _rxDataLen) {
        _rxState = RX_TAIL;
      }
      return false;
    case RX_TAIL:
      resetDecoder();
      if (isTail((char)c)) {
        data[size] = 0x0;
        type = _rxType;
        readStatusFrame(type, data, size);
        return true;
      }
      esp3d_log_e("Wrong frame tail %x", c);
      size = 0;
      break;
    default:
      resetDecoder();
      break;
  }
  // waiting for a head: other bytes are ignored
  if (isHead((char)c)) {
    _rxState = RX_TYPE;
    size = 0;
  } else {
    esp3d_log("Byte outside frame ignored: %x", c);
  }
  return false;
}

bool MKSService::queueFrame(const uint8_t type, const uint8_t *dataFrame,
                            const size_t dataSize) {
  if (dataSize > MKS_PENDING_FRAME_DATA_SIZE) {
    esp3d_log_e("Frame type %d too big (%d), ignored", type, dataSize);
    return false;
  }
  bool done = false;
  PENDING_LOCK();
  if (_pendingCount < MKS_PENDING_FRAMES_COUNT) {
    PendingFrame &frame = _pendingFrames[(_pendingHead + _pendingCount) %
                                         MKS_PENDING_FRAMES_COUNT];
    frame.type = type;
    frame.size = (uint8_t)dataSize;
    if (dataSize > 0) {
      memcpy(frame.data, dataFrame, dataSize);
    }
    _pendingCount++;
    done = true;
  }
  PENDING_UNLOCK();
  if (!done) {
    esp3d_log_e("Frame queue full, frame type %d ignored", type);
  }
  return done;
}

void MKSService::handlePendingFrames() {
  if (_holdPendingFrames) {
    return;
  }
  PendingFrame frame;
  while (true) {
    bool found = false;
    PENDING_LOCK();
    if (_pendingCount > 0) {
      memcpy(&frame, &_pendingFrames[_pendingHead], sizeof(PendingFrame));
      _pendingHead = (_pendingHead + 1) % MKS_PENDING_FRAMES_COUNT;
      _pendingCount--;
      found = true;
    }
    PENDING_UNLOCK();
    if (!found) {
      return;
    }
    handleFrame(frame.type, frame.data, frame.size);
  }
}

bool MKSService::isHead(const char c) { return (c == MKS_FRAME_HEAD_FLAG); }
bool MKSService::isTail(const char c) { return (c == MKS_FRAME_TAIL_FLAG); }
bool MKSService::isCommand(const char c) { return (c == MKS_TYPE_TRANSFER); }
bool MKSService::isFrame(const char c) {
  if ((c >= MKS_TYPE_NET) && (c <= MKS_TYPE_WIFI_CTRL)) {
    return true;
  }
  return false;
}

bool MKSService::dispatch(ESP3DMessage *message) {
  if (!message || !_started) {
    return false;
  }
  if (message->size > 0 && message->data) {
    if (sendGcodeFrame((const char *)message->data, message->size)) {
      esp3d_message_manager.deleteMsg(message);
      return true;
    }
  }
  return false;
}

bool MKSService::begin() {
  // setup the pins
  pinMode(ESP3D_MKS_BOARD_FLAG_PIN, INPUT);
  pinMode(ESP3D_MKS_ESP_FLAG_PIN, OUTPUT);
  sendFrameDone();
  _started = true;
  // Module ID: "HJNLM000" + station MAC address in hex = 20 characters, the
  // only length Marlin accepts. Read when the Wi-Fi may not be started yet
  // (begin() runs at boot): on ESP32 WiFi.macAddress() needs the station
  // interface, so the MAC comes from esp_read_mac()
  uint8_t mac[6] = {0};
#if defined(ARDUINO_ARCH_ESP32)
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
#else
  WiFi.macAddress(mac);
#endif  // ARDUINO_ARCH_ESP32
  snprintf(_moduleId, sizeof(_moduleId), "HJNLM000%02X%02X%02X%02X%02X%02X",
           mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
  commandMode(true);
  requestNetworkFrame();
  return true;
}

void MKSService::commandMode(bool fromSettings) {
  if (fromSettings) {
    _commandBaudRate = ESP3DSettings::readUint32(ESP_BAUD_RATE);
  }
  esp3d_log("Cmd Mode");
  _uploadMode = false;
  esp3d_serial_service.updateBaudRate(_commandBaudRate);
}

bool MKSService::uploadMode() {
  // The ready line stays low while the board opens the file. The development
  // version of Marlin reports a failure, still at the command baud rate
  uint32_t startTime = millis();
  while ((millis() - startTime) < MKS_FIRST_FRAGMENT_DELAY) {
    if (_uploadStatus == ERROR_STATE) {
      esp3d_log_e("The board cannot create the file");
      return false;
    }
    waitForBoard();
  }
  esp3d_log("Upload Mode");
  _uploadMode = true;
  esp3d_serial_service.updateBaudRate(UPLOAD_BAUD_RATE);
  return true;
}

bool MKSService::endUploadMode() {
  // back to the command baud rate first: the result frame uses it
  commandMode();
  uint32_t startTime = millis();
  uint32_t levelTime = startTime;  // start of the current level of the line
  bool isHigh = false;
  bool isLeaving = false;  // the line was high for long enough
  bool isSaved = false;
  while ((millis() - startTime) < MKS_UPLOAD_RESULT_TIMEOUT) {
    if (_uploadStatus == SUCCESS_STATE) {
      isSaved = true;
      break;
    }
    if (_uploadStatus == ERROR_STATE) {
      break;
    }
    bool high =
        (digitalRead(ESP3D_MKS_BOARD_FLAG_PIN) != BOARD_READY_FLAG_VALUE);
    if (high != isHigh) {
      isHigh = high;
      levelTime = millis();
      if (high) {
        isLeaving = false;
      }
    } else if (high) {
      isLeaving = (millis() - levelTime) >= MKS_UPLOAD_LEAVE_MIN_TIME;
    } else if (isLeaving &&
               (millis() - levelTime) >= MKS_UPLOAD_READY_MIN_TIME) {
      isSaved = true;
      break;
    }
    waitForBoard();
  }
  if (!isSaved) {
    esp3d_log_e("The board did not save the file");
  }
  requestNetworkFrame();
  return isSaved;
}

void MKSService::abortUploadMode() {
  if (_uploadMode) {
    // The board has no cancel frame and waits 8 s for the next fragment: a
    // wrong fragment number makes it stop at once and delete the file. Never
    // send a last fragment here: the board would keep a truncated file
    if (!sendFragment(nullptr, 0, ABORT_FRAGMENT_NUMBER)) {
      esp3d_log_e("Cannot stop the upload on the board");
    }
    requestNetworkFrame();
  }
  commandMode();
}

uint MKSService::getFragmentID(uint32_t fragmentNumber, bool isLast) {
  esp3d_log("Fragment: %d %s", fragmentNumber, isLast ? " is last" : "");
  if (isLast) {
    fragmentNumber |= (1 << 31);
  } else {
    fragmentNumber &= ~(1 << 31);
  }
  esp3d_log("Fragment is now: %d", fragmentNumber);
  return fragmentNumber;
}

bool MKSService::sendFirstFragment(const char *filename, size_t filesize) {
  if (!filename) {
    return false;
  }
  size_t fileNameLen = strlen(filename);
  // Marlin overflows its name buffer past MKS_FILENAME_MAX_SIZE, and drops
  // the frame if the data length is not name length + 5
  if (fileNameLen == 0 || fileNameLen > MKS_FILENAME_MAX_SIZE) {
    esp3d_log_e("Invalid file name length: %d", fileNameLen);
    return false;
  }
  size_t dataLen = fileNameLen + 5;
  if (dataLen + MKS_FRAME_OVERHEAD > MKS_FRAME_SIZE) {
    return false;
  }
  clearFrame();
  // Head Flag
  _frame[MKS_FRAME_HEAD_OFFSET] = MKS_FRAME_HEAD_FLAG;
  // Type Flag
  _frame[MKS_FRAME_TYPE_OFFSET] = MKS_FRAME_DATA_FIRST_FRAGMENT_TYPE;
  // Fragment size
  _frame[MKS_FRAME_DATALEN_OFFSET] = dataLen & 0xff;
  _frame[MKS_FRAME_DATALEN_OFFSET + 1] = dataLen >> 8;
  // FileName size
  _frame[MKS_FRAME_DATA_OFFSET] = (uint8_t)fileNameLen;
  // File Size
  _frame[MKS_FRAME_DATA_OFFSET + 1] = filesize & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 2] = (filesize >> 8) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 3] = (filesize >> 16) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 4] = (filesize >> 24) & 0xff;
  // Filename
  memcpy(&_frame[MKS_FRAME_DATA_OFFSET + 5], filename, fileNameLen);
  // Tail Flag
  _frame[dataLen + 4] = MKS_FRAME_TAIL_FLAG;
  esp3d_log("Filename: %s  Filesize: %d", filename, filesize);
  for (uint i = 0; i < dataLen + 5; i++) {
    esp3d_log("%c %x", _frame[i], _frame[i]);
  }
  _uploadStatus = UNKNOW_STATE;
  if (canSendFrame(FRAME_WAIT_TO_SEND_TIMEOUT)) {
    if (esp3d_serial_service.writeBytes(_frame, dataLen + 5) == (dataLen + 5)) {
      esp3d_log("First fragment Ok");
      sendFrameDone();
      return true;
    }
  }
  esp3d_log("Failed");
  sendFrameDone();
  return false;
}

bool MKSService::sendFragment(const uint8_t *dataFrame, const size_t dataSize,
                              uint fragmentID) {
  uint dataLen = dataSize + 4;
  esp3d_log("Fragment datalen:%d", dataSize);
  // Head Flag
  _frame[MKS_FRAME_HEAD_OFFSET] = MKS_FRAME_HEAD_FLAG;
  // Type Flag
  _frame[MKS_FRAME_TYPE_OFFSET] = MKS_FRAME_DATA_FRAGMENT_TYPE;
  // Fragment size
  _frame[MKS_FRAME_DATALEN_OFFSET] = dataLen & 0xff;
  _frame[MKS_FRAME_DATALEN_OFFSET + 1] = dataLen >> 8;
  // Fragment ID
  _frame[MKS_FRAME_DATA_OFFSET] = fragmentID & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 1] = (fragmentID >> 8) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 2] = (fragmentID >> 16) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 3] = (fragmentID >> 24) & 0xff;
  // data
  if ((dataSize > 0) && (dataFrame != nullptr)) {
    memcpy(&_frame[MKS_FRAME_DATA_OFFSET + 4], dataFrame, dataSize);
  }
  if (dataSize < MKS_FRAME_DATA_MAX_SIZE) {
    clearFrame(dataLen + 4);
  }
  // Tail Flag
  _frame[dataLen + 4] = MKS_FRAME_TAIL_FLAG;
  /* for (uint i =0; i< dataLen + 5 ; i++) {
           esp3d_log("%c %x",_frame[i],_frame[i]);
       }*/
  if (canSendFrame(FRAME_WAIT_TO_SEND_TIMEOUT)) {
    _uploadStatus = UNKNOW_STATE;
    if (esp3d_serial_service.writeBytes(_frame, MKS_FRAME_SIZE) ==
        MKS_FRAME_SIZE) {
      esp3d_log("Ok");
      sendFrameDone();
      return true;
    }
    esp3d_log_e("Error with size sent");
  }
  esp3d_log_e("Failed");
  sendFrameDone();
  return false;
}

// Hotspot list (type 0x04), always sent after a scan request: the board waits
// for it, so a list with no hotspot is sent when nothing is found.
// Data: count, then for each hotspot: name length, name, RSSI.
void MKSService::sendWifiHotspots() {
  size_t dataOffset = 1;
  uint8_t total_hotspots = 0;
  uint8_t currentmode = WiFi.getMode();
  // the scan needs the station interface
  if (currentmode == WIFI_AP) {
    WiFi.mode(WIFI_AP_STA);
  } else if (currentmode == WIFI_OFF) {
    WiFi.mode(WIFI_STA);
  }
  // clean memory
  WiFi.scanDelete();
  int n = WiFi.scanNetworks();
  esp3d_log("scan done: %d", n);
  clearFrame();
  _frame[MKS_FRAME_HEAD_OFFSET] = MKS_FRAME_HEAD_FLAG;
  _frame[MKS_FRAME_TYPE_OFFSET] = MKS_FRAME_DATA_HOTSPOTS_LIST_TYPE;
  // n < 0: scan failed, sent as an empty list
  for (int i = 0; i < n && total_hotspots < NB_HOTSPOT_MAX; ++i) {
    int32_t signal_rssi = WiFi.RSSI(i);
    String ssid = WiFi.SSID(i);
    size_t ssid_name_length = ssid.length();
    esp3d_log("%d: %s (%d) %s", i + 1, ssid.c_str(), signal_rssi,
              (WiFi.encryptionType(i) == ENC_TYPE_NONE) ? " " : "*");
    if (ssid_name_length == 0) {
      esp3d_log("Hidden network, ignored");
      continue;
    }
    if (ssid_name_length > HOTSPOT_NAME_MAX_SIZE) {
      esp3d_log("Name too long, ignored");
      continue;
    }
    if (signal_rssi < MIN_RSSI) {
      esp3d_log("Signal too low, ignored");
      continue;
    }
    // NB_HOTSPOT_MAX x (HOTSPOT_NAME_MAX_SIZE + 2) + 1 fits in a frame
    _frame[MKS_FRAME_DATA_OFFSET + dataOffset] = (uint8_t)ssid_name_length;
    memcpy(&_frame[MKS_FRAME_DATA_OFFSET + dataOffset + 1], ssid.c_str(),
           ssid_name_length);
    _frame[MKS_FRAME_DATA_OFFSET + dataOffset + ssid_name_length + 1] =
        (uint8_t)(int8_t)signal_rssi;
    dataOffset += ssid_name_length + 2;
    total_hotspots++;
  }
  // clean memory
  WiFi.scanDelete();
  // Restore mode
  if (WiFi.getMode() != currentmode) {
    WiFi.mode((WiFiMode_t)currentmode);
  }
  _frame[MKS_FRAME_DATA_OFFSET] = total_hotspots;
  _frame[MKS_FRAME_DATA_OFFSET + dataOffset] = MKS_FRAME_TAIL_FLAG;
  _frame[MKS_FRAME_DATALEN_OFFSET] = dataOffset & 0xff;
  _frame[MKS_FRAME_DATALEN_OFFSET + 1] = (dataOffset >> 8) & 0xff;
  esp3d_log("%d hotspots, size of data in frame %d ", total_hotspots,
            dataOffset);
  size_t frameLen = dataOffset + MKS_FRAME_OVERHEAD;
  if (canSendFrame(FRAME_WAIT_TO_SEND_TIMEOUT)) {
    if (esp3d_serial_service.writeBytes(_frame, frameLen) == frameLen) {
      esp3d_log("Ok");
    } else {
      esp3d_log_e("Send scan failed");
    }
  } else {
    esp3d_log_e("Cannot send scan");
  }
  sendFrameDone();
}

void MKSService::handleFrame(const uint8_t type, const uint8_t *dataFrame,
                             const size_t dataSize) {
  esp3d_log("Command is %d", type);
  switch (type) {
    // wifi setup
    case MKS_TYPE_NET:
      esp3d_log("************MKS_TYPE_NET*************");
      messageWiFiConfig(dataFrame, dataSize);
      break;
    // not supported in Marlin
    // Confirmed as private source
    case MKS_TYPE_PRINTER:
      // ignored
      esp3d_log("************MKS_TYPE_PRINTER*************");
      break;
    // File transfer if not command
    case MKS_TYPE_TRANSFER:
      // todo
      esp3d_log("************MKS_TYPE_TRANSFER*************");
      break;
    // Error when doing transfer
    case MKS_TYPE_EXCEPTION:
      esp3d_log("************MKS_TYPE_EXCEPTION*************");
      messageException(dataFrame, dataSize);
      break;
    // not supported (cloud)
    case MKS_TYPE_CLOUD:
      // ignored
      esp3d_log("************MKS_TYPE_CLOUD*************");
      break;
    // not supported (cloud): unbind the cloud user
    case MKS_TYPE_UNBIND:
      // ignored
      esp3d_log("************MKS_TYPE_UNBIND*************");
      break;
    // never sent by Marlin (the PDF scan request, Marlin uses 0x07)
    case MKS_TYPE_WID:
      // ignored
      esp3d_log("************MKS_TYPE_WID*************");
      break;
    // hot spot list
    case MKS_TYPE_SCAN_WIFI:
      esp3d_log("************MKS_TYPE_SCAN_WIFI*************");
      sendWifiHotspots();
      break;
    // setup Manual IP
    // not supported in Marlin, so do same for the moment
    case MKS_TYPE_MANUAL_IP:
      // ignored
      esp3d_log("************MKS_TYPE_MANUAL_IP*************");
      break;
    // On/Off Wifi
    case MKS_TYPE_WIFI_CTRL:
      esp3d_log("************MKS_TYPE_WIFI_CTRL*************");
      messageWiFiControl(dataFrame, dataSize);
      break;
    default:
      esp3d_log_e("Unknown frame type %d", type);
      break;
  }
}

void MKSService::messageWiFiControl(const uint8_t *dataFrame,
                                    const size_t dataSize) {
  if (dataSize != 1) {
    return;
  }
  switch (dataFrame[0]) {
    case CONNECT_STA:
      esp3d_log("CONNECT_STA");
      if (!NetConfig::started()) {
        NetConfig::begin();
      }
      break;
    case DISCONNECT_STA:
      esp3d_log("DISCONNECT_STA");
      if (NetConfig::started()) {
        NetConfig::end();
      }
      break;
    case REMOVE_STA_INFO:
      // forget the station credentials only, other settings are kept
      esp3d_log("REMOVE_STA_INFO");
      if (NetConfig::started()) {
        NetConfig::end();
      }
      if (!ESP3DSettings::writeString(ESP_STA_SSID, "") ||
          !ESP3DSettings::writeString(ESP_STA_PASSWORD, "")) {
        esp3d_log_e("Cannot clear station credentials");
      }
      break;
    default:
      esp3d_log_e("WiFi control flag not supported");
      return;
  }
  // tell the board the new state at once
  requestNetworkFrame();
}

// Upload result: already read by readStatusFrame() when the frame was received
void MKSService::messageException(const uint8_t *dataFrame,
                                  const size_t dataSize) {
  if (dataSize != 1) {
    return;
  }
  switch (dataFrame[0]) {
    case ERROR_STATE:
      esp3d_log_e("Transfer: error");
      break;
    case SUCCESS_STATE:
      esp3d_log("Transfer: success");
      break;
    case STARTED_STATE:
      esp3d_log("Transfer: started");
      break;
    default:
      esp3d_log_e("Transfer: unknown state %d", dataFrame[0]);
      break;
  }
}

// Called by the decoder for each frame received, so that an upload handler
// that blocks the main loop sees the answers of the board
void MKSService::readStatusFrame(const uint8_t type, const uint8_t *data,
                                 const size_t size) {
  if (type == MKS_TYPE_EXCEPTION) {
    if (size == 1 && (data[0] == ERROR_STATE || data[0] == SUCCESS_STATE)) {
      _uploadStatus = data[0];
    }
  } else if (type == MKS_TYPE_TRANSFER) {
    // "M997 IDLE", "M997 PRINTING" or "M997 PAUSE"
    if (size >= 9 && memcmp(data, "M997 ", 5) == 0) {
      _printerState =
          (memcmp(&data[5], "IDLE", 4) == 0) ? PRINTER_IDLE : PRINTER_BUSY;
    }
  }
}

// Wait a little while the main loop is blocked by an upload handler, and keep
// receiving: ESP32 has a serial receive task, ESP8266 reads in the main loop
void MKSService::waitForBoard() {
#if defined(ARDUINO_ARCH_ESP8266)
  _holdPendingFrames = true;
  esp3d_serial_service.handle();
  _holdPendingFrames = false;
#endif  // ARDUINO_ARCH_ESP8266
  ESP3DHal::wait(1);
}

// No answer is not idle: Marlin does not answer while it pauses or resumes
bool MKSService::isPrinterIdle() {
  for (uint8_t i = 0; i < MKS_PRINTER_STATE_TRIES; i++) {
    _printerState = PRINTER_UNKNOWN;
    if (sendGcodeFrame("M997")) {
      uint32_t startTime = millis();
      while ((millis() - startTime) < MKS_PRINTER_STATE_TIMEOUT) {
        if (_printerState != PRINTER_UNKNOWN) {
          return _printerState == PRINTER_IDLE;
        }
        waitForBoard();
      }
    }
  }
  esp3d_log_e("No answer to M997");
  return false;
}

void MKSService::messageWiFiConfig(const uint8_t *dataFrame,
                                   const size_t dataSize) {
  String savedSsid;
  String savedPassword;
  bool needrestart = false;
  // Data: mode (1), ssid length (1), ssid, password length (1), password
  if (!dataFrame || dataSize < 3) {
    esp3d_log_e("Invalid data");
    return;
  }
  if ((dataFrame[0] != MKS_FRAME_NETWORK_AP_MODE) &&
      (dataFrame[0] != MKS_FRAME_NETWORK_STA_MODE)) {
    esp3d_log_e("Invalid mode");
    return;
  }
  bool isAP = (dataFrame[0] == MKS_FRAME_NETWORK_AP_MODE);
  size_t ssidLen = dataFrame[1];
  if ((ssidLen == 0) || (ssidLen > MAX_SSID_LENGTH) ||
      (3 + ssidLen > dataSize)) {
    esp3d_log_e("Invalid ssid size");
    return;
  }
  size_t passwordLen = dataFrame[2 + ssidLen];
  if ((passwordLen > MAX_PASSWORD_LENGTH) ||
      (3 + ssidLen + passwordLen > dataSize)) {
    esp3d_log_e("Invalid password size");
    return;
  }
  // get SSID and password
  char ssid[MAX_SSID_LENGTH + 1];
  char password[MAX_PASSWORD_LENGTH + 1];
  memcpy(ssid, &dataFrame[2], ssidLen);
  ssid[ssidLen] = '\0';
  memcpy(password, &dataFrame[3 + ssidLen], passwordLen);
  password[passwordLen] = '\0';
  // same rules as the settings commands; a 0x00 byte would cut the value
  if ((strlen(ssid) != ssidLen) || (strlen(password) != passwordLen) ||
      !ESP3DSettings::isValidStringSetting(
          ssid, isAP ? ESP_AP_SSID : ESP_STA_SSID) ||
      !ESP3DSettings::isValidStringSetting(
          password, isAP ? ESP_AP_PASSWORD : ESP_STA_PASSWORD)) {
    esp3d_log_e("Invalid ssid or password");
    return;
  }
  if (isAP) {
    if (ESP3DSettings::readByte(ESP_RADIO_MODE) != ESP_WIFI_AP) {
      ESP3DSettings::writeByte(ESP_RADIO_MODE, ESP_WIFI_AP);
      needrestart = true;
    }
    savedSsid = ESP3DSettings::readString(ESP_AP_SSID);
    savedPassword = ESP3DSettings::readString(ESP_AP_PASSWORD);
    if (savedSsid != ssid) {
      ESP3DSettings::writeString(ESP_AP_SSID, ssid);
      needrestart = true;
    }
    if (savedPassword != password) {
      ESP3DSettings::writeString(ESP_AP_PASSWORD, password);
      needrestart = true;
    }
  } else {
    if (ESP3DSettings::readByte(ESP_RADIO_MODE) != ESP_WIFI_STA) {
      ESP3DSettings::writeByte(ESP_RADIO_MODE, ESP_WIFI_STA);
      needrestart = true;
    }
    savedSsid = ESP3DSettings::readString(ESP_STA_SSID);
    savedPassword = ESP3DSettings::readString(ESP_STA_PASSWORD);
    if (savedSsid != ssid) {
      ESP3DSettings::writeString(ESP_STA_SSID, ssid);
      needrestart = true;
    }
    if (savedPassword != password) {
      ESP3DSettings::writeString(ESP_STA_PASSWORD, password);
      needrestart = true;
    }
    if (needrestart) {
      // change also to DHCP for new value
      ESP3DSettings::writeByte(ESP_STA_IP_MODE, DHCP_MODE);
    }
  }
  if (needrestart) {
    esp3d_log("Modifications done - restarting network");
    NetConfig::begin();
  }
  // The board resends its configuration on each network frame that does not
  // match it. Answer at once to a change only: some values never match (wrong
  // password: AP fallback; 32-character SSID: ignored by Marlin), and an
  // immediate answer would start an endless exchange. The periodic network
  // frame answers the other ones.
  if (needrestart) {
    requestNetworkFrame();
  }
}

bool MKSService::canSendFrame(uint32_t timeout) {
  esp3d_log("Is board ready for frame?");
  digitalWrite(ESP3D_MKS_ESP_FLAG_PIN, BOARD_READY_FLAG_VALUE);
  uint32_t startTime = millis();
  while ((millis() - startTime) < timeout) {
    if (digitalRead(ESP3D_MKS_BOARD_FLAG_PIN) == BOARD_READY_FLAG_VALUE) {
      esp3d_log("Yes");
      return true;
    }
    // not 0: on ESP32 it would not give time to the other tasks
    ESP3DHal::wait(1);
  }
  esp3d_log_e("Board not ready after %d ms (board flag pin %d still high)",
              timeout, ESP3D_MKS_BOARD_FLAG_PIN);
  return false;
}

void MKSService::sendFrameDone() {
  digitalWrite(ESP3D_MKS_ESP_FLAG_PIN, !BOARD_READY_FLAG_VALUE);
}

bool MKSService::sendGcodeFrame(const char *cmd) {
  if (!cmd) {
    return false;
  }
  return sendGcodeFrame(cmd, strlen(cmd));
}

// The message is split on '\r' and '\n' and empty lines are skipped. All lines
// are checked first, so a message with a line over MKS_GCODE_LINE_MAX_SIZE is
// rejected before anything is sent. Lines are grouped in a frame as long as the
// board FIFO can take them. A numbered line (N...) starts a frame: Marlin skips
// the line number on the first line of a frame only.
bool MKSService::sendGcodeFrame(const char *cmd, size_t len) {
  if (_uploadMode || !cmd) {
    return false;
  }
  for (uint8_t pass = 0; pass < 2; pass++) {
    size_t pos = 0;
    size_t dataLen = 0;
    uint8_t lines = 0;
    while (pos < len) {
      size_t end = pos;
      while (end < len && cmd[end] != '\n' && cmd[end] != '\r') {
        end++;
      }
      size_t lineLen = end - pos;
      if (lineLen > 0) {
        if (pass == 0) {
          if (lineLen > MKS_GCODE_LINE_MAX_SIZE) {
            esp3d_log_e("Command too long for a frame: %d", lineLen);
            return false;
          }
        } else {
          if (dataLen > 0 &&
              (cmd[pos] == 'N' ||
               dataLen + lineLen + 2 > MKS_GCODE_FRAME_DATA_MAX_SIZE)) {
            if (!sendGcodeData(dataLen, lines)) {
              return false;
            }
            dataLen = 0;
            lines = 0;
          }
          if (dataLen == 0) {
            clearFrame();
          }
          memcpy(&_frame[MKS_FRAME_DATA_OFFSET + dataLen], &cmd[pos], lineLen);
          dataLen += lineLen;
          lines++;
          _frame[MKS_FRAME_DATA_OFFSET + dataLen++] = '\r';
          _frame[MKS_FRAME_DATA_OFFSET + dataLen++] = '\n';
        }
      }
      pos = end + 1;
    }
    if (dataLen > 0 && !sendGcodeData(dataLen, lines)) {
      return false;
    }
  }
  return true;
}

// Frame type 0x01: the lines are already in _frame, each one with "\r\n"
bool MKSService::sendGcodeData(size_t dataLen, uint8_t lines) {
  size_t frameLen = dataLen + MKS_FRAME_OVERHEAD;
  _frame[MKS_FRAME_HEAD_OFFSET] = MKS_FRAME_HEAD_FLAG;
  _frame[MKS_FRAME_TYPE_OFFSET] = MKS_FRAME_DATA_COMMAND_TYPE;
  _frame[MKS_FRAME_DATALEN_OFFSET] = dataLen & 0xff;
  _frame[MKS_FRAME_DATALEN_OFFSET + 1] = (dataLen >> 8) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + dataLen] = MKS_FRAME_TAIL_FLAG;
  esp3d_log("Size of data in frame %d ", dataLen);
  uint32_t elapsed = millis() - _lastGcodeFrameTime;
  if (elapsed < _gcodeFrameGap) {
    ESP3DHal::wait(_gcodeFrameGap - elapsed);
  }
  bool res = false;
  if (canSendFrame(COMMAND_FRAME_WAIT_TIMEOUT)) {
    if (esp3d_serial_service.writeBytes(_frame, frameLen) == frameLen) {
      esp3d_log("Ok");
      res = true;
    }
    _lastGcodeFrameTime = millis();
    _gcodeFrameGap = MKS_GCODE_FRAME_GAP + (lines - 1) * MKS_GCODE_LINE_GAP;
  }
  if (!res) {
    esp3d_log_e("Failed");
  }
  sendFrameDone();
  return res;
}

// Network frame (type 0x00): sent every NET_FRAME_REFRESH_TIME and when asked
// by requestNetworkFrame(). It is also the keep-alive of the link, so it is
// sent while the network is stopped too: then state "link fail", IP 0.0.0.0
// and the saved Wi-Fi settings.
bool MKSService::sendNetworkFrame() {
  IPAddress ip(0, 0, 0, 0);
  uint8_t state = MKS_FRAME_NETWORK_FAIL_STATE;
  uint8_t mode = MKS_FRAME_NETWORK_STA_MODE;
  uint8_t netMode =
      NetConfig::started() ? NetConfig::getMode() : (uint8_t)ESP_NO_NETWORK;
  esp3d_log("Network frame preparation");
  if (netMode == ESP_WIFI_STA) {
    if (WiFi.status() == WL_CONNECTED) {
      ip = NetConfig::localIPAddress();
      state = MKS_FRAME_NETWORK_OK_STATE;
    }
  } else if (netMode == ESP_WIFI_AP || netMode == ESP_AP_SETUP) {
    ip = NetConfig::localIPAddress();
    state = MKS_FRAME_NETWORK_OK_STATE;
    mode = MKS_FRAME_NETWORK_AP_MODE;
  } else {
    // network stopped (or not Wi-Fi): report the saved Wi-Fi settings
    uint8_t radioMode = ESP3DSettings::readByte(ESP_RADIO_MODE);
    if (radioMode == ESP_WIFI_AP || radioMode == ESP_AP_SETUP) {
      mode = MKS_FRAME_NETWORK_AP_MODE;
    }
  }
  bool isAP = (mode == MKS_FRAME_NETWORK_AP_MODE);
  String ssid = ESP3DSettings::readString(isAP ? ESP_AP_SSID : ESP_STA_SSID);
  String password =
      ESP3DSettings::readString(isAP ? ESP_AP_PASSWORD : ESP_STA_PASSWORD);
  String host = ip.toString();
  esp3d_log("Mode %d, state %x, IP %s", mode, state, host.c_str());
  // settings sizes are bounded (SSID 32, password 64): the frame is far
  // below MKS_FRAME_SIZE
  clearFrame();
  _frame[MKS_FRAME_HEAD_OFFSET] = MKS_FRAME_HEAD_FLAG;
  _frame[MKS_FRAME_TYPE_OFFSET] = MKS_FRAME_DATA_NETWORK_TYPE;
  //////////////////////////////////
  // IP Segment
  _frame[MKS_FRAME_DATA_OFFSET] = ip[0];
  _frame[MKS_FRAME_DATA_OFFSET + 1] = ip[1];
  _frame[MKS_FRAME_DATA_OFFSET + 2] = ip[2];
  _frame[MKS_FRAME_DATA_OFFSET + 3] = ip[3];
  //////////////////////////////////
  // Cloud Services port Segment (not read by Marlin): telnet port
  uint16_t telnet_port = 23;
#if defined(TELNET_FEATURE)
  telnet_port = telnet_server.port();
#endif  // TELNET_FEATURE
  _frame[MKS_FRAME_DATA_OFFSET + 4] = (telnet_port) & 0xff;
  _frame[MKS_FRAME_DATA_OFFSET + 5] = ((telnet_port) >> 8) & 0xff;
  //////////////////////////////////
  // State Segment
  _frame[MKS_FRAME_DATA_OFFSET + 6] = state;
  //////////////////////////////////
  // Mode Segment
  _frame[MKS_FRAME_DATA_OFFSET + 7] = mode;
  //////////////////////////////////
  // Wifi_name_len + Wifi_name Segments
  size_t dataOffset = MKS_FRAME_DATA_OFFSET + 8;
  _frame[dataOffset++] = ssid.length();
  memcpy(&_frame[dataOffset], ssid.c_str(), ssid.length());
  dataOffset += ssid.length();
  //////////////////////////////////
  // Wifi_key_len + Wifi_key Segments
  _frame[dataOffset++] = password.length();
  memcpy(&_frame[dataOffset], password.c_str(), password.length());
  dataOffset += password.length();
  //////////////////////////////////
  // Cloud State Segment: disabled (cloud not supported)
  _frame[dataOffset++] = MKS_FRAME_CLOUD_DISABLED_STATE;
  //////////////////////////////////
  // Cloud host len + Cloud host Segments: ESP3D IP instead (not read by
  // Marlin when the cloud is disabled)
  _frame[dataOffset++] = host.length();
  memcpy(&_frame[dataOffset], host.c_str(), host.length());
  dataOffset += host.length();
  //////////////////////////////////
  // Cloud host port Segment: web server port instead
  _frame[dataOffset++] = (HTTP_Server::port()) & 0xff;
  _frame[dataOffset++] = ((HTTP_Server::port()) >> 8) & 0xff;
  //////////////////////////////////
  // Module id len + Module id Segments
  size_t idLen = strlen(_moduleId);
  _frame[dataOffset++] = idLen;
  memcpy(&_frame[dataOffset], _moduleId, idLen);
  dataOffset += idLen;
  //////////////////////////////////
  // FW version len + FW version Segments
  const char *version = "ESP3D_" FW_VERSION;
  size_t versionLen = strlen(version);
  if (versionLen > MKS_VERSION_MAX_SIZE) {
    versionLen = MKS_VERSION_MAX_SIZE;
  }
  _frame[dataOffset++] = versionLen;
  memcpy(&_frame[dataOffset], version, versionLen);
  dataOffset += versionLen;
  //////////////////////////////////
  // Tail Segment
  _frame[dataOffset] = MKS_FRAME_TAIL_FLAG;
  //////////////////////////////////
  // Data len Segment
  size_t dataLen = dataOffset - MKS_FRAME_DATA_OFFSET;
  _frame[MKS_FRAME_DATALEN_OFFSET] = dataLen & 0xff;
  _frame[MKS_FRAME_DATALEN_OFFSET + 1] = (dataLen >> 8) & 0xff;
  esp3d_log("Size of data in frame %d ", dataLen);
  size_t frameLen = dataOffset + 1;
  bool res = false;
  if (canSendFrame(COMMAND_FRAME_WAIT_TIMEOUT)) {
    if (esp3d_serial_service.writeBytes(_frame, frameLen) == frameLen) {
      esp3d_log("Ok");
      res = true;
    }
  }
  sendFrameDone();
  if (!res) {
    esp3d_log_e("Network frame not sent");
  }
  return res;
}

void MKSService::clearFrame(uint start) {
  memset(&_frame[start], 0, sizeof(_frame) - start);
}

// Main loop (Esp3D::handle()), whether the network runs or not
void MKSService::handle() {
  if (!_started || _uploadMode) {
    return;
  }
  if (_netFrameRequested ||
      (millis() - _lastNetFrameTime) > NET_FRAME_REFRESH_TIME) {
    _netFrameRequested = false;
    _lastNetFrameTime = millis();
    sendNetworkFrame();
  }
}
void MKSService::end() { _started = false; }

#endif  // COMMUNICATION_PROTOCOL == MKS_SERIAL

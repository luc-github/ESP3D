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

#ifndef _MKS_SERVICES_H
#define _MKS_SERVICES_H

#define MKS_FRAME_SIZE 1024
// Head (1) + type (1) + data length (2) + tail (1)
#define MKS_FRAME_OVERHEAD 5
// Largest data length of a received frame
#define MKS_FRAME_RX_DATA_MAX_SIZE (MKS_FRAME_SIZE - MKS_FRAME_OVERHEAD)
// Data of an upload fragment: frame minus overhead minus fragment id (4)
#define MKS_FRAME_DATA_MAX_SIZE (MKS_FRAME_SIZE - MKS_FRAME_OVERHEAD - 4)
// Longest command line (without "\r\n"): Marlin copies each line with its
// "\r\n" into a 100-byte buffer and drops longer lines without reply
#define MKS_GCODE_LINE_MAX_SIZE 97
// Longest file name (path included) of the first upload fragment: Marlin
// copies it into a 30-byte buffer without bound check
#define MKS_FILENAME_MAX_SIZE 29
// Received frames other than text (type 0x02) wait in a small queue until
// the main loop handles them: their data is small (network config: 99 bytes)
#define MKS_PENDING_FRAMES_COUNT 2
#define MKS_PENDING_FRAME_DATA_SIZE 128
#include "../../core/esp3d_message.h"

// Type of a received frame that holds text from the board (G-code replies)
#define MKS_TYPE_TRANSFER (char)0x2

class MKSService {
 public:
  static bool begin();
  static bool sendNetworkFrame();
  static bool dispatch(ESP3DMessage* message);
  static bool sendGcodeFrame(const char* cmd);
  // Sends one frame per line of cmd[0..len); false if a line is longer than
  // MKS_GCODE_LINE_MAX_SIZE (nothing sent) or a frame cannot be sent
  static bool sendGcodeFrame(const char* cmd, size_t len);
  static void handle();
  static void handleFrame(const uint8_t type, const uint8_t* dataFrame,
                          const size_t dataSize);
  static void end();
  static bool started() { return _started; }
  static bool isHead(const char c);
  static bool isTail(const char c);
  static bool isFrame(const char c);
  static bool isCommand(const char c);
  // Frame decoder, fed byte by byte by the serial service.
  // data: buffer of at least MKS_FRAME_RX_DATA_MAX_SIZE + 1 bytes, size: its
  // fill level, both owned by the caller. Returns true when a complete frame
  // was received: its type is in type and its data in data[0..size)
  static bool decodeByte(uint8_t c, uint8_t* data, size_t& size,
                         uint8_t& type);
  // Drop any partial frame (baud rate switch, serial restart)
  static void resetDecoder();
  // Keep a received frame (other than text) for the main loop; can be called
  // from the serial receive task (ESP32)
  static bool queueFrame(const uint8_t type, const uint8_t* dataFrame,
                         const size_t dataSize);
  // Handle the queued frames: main loop only
  static void handlePendingFrames();
  static bool sendFirstFragment(const char* filename, size_t filesize);
  static bool sendFragment(const uint8_t* dataFrame, const size_t dataSize,
                           uint fragmentID);
  static uint getFragmentID(uint32_t fragmentNumber, bool isLast = false);
  static void commandMode(bool fromSettings = false);
  static void uploadMode();

 private:
  static uint8_t _uploadStatus;
  static long _commandBaudRate;
  static void sendWifiHotspots();
  static bool sendCommandLine(const char* line, size_t len);
  static void messageWiFiControl(const uint8_t* dataFrame,
                                 const size_t dataSize);
  static void messageException(const uint8_t* dataFrame, const size_t dataSize);
  static void messageWiFiConfig(const uint8_t* dataFrame,
                                const size_t dataSize);
  static void clearFrame(uint start = 0);
  static bool canSendFrame();
  static void sendFrameDone();
  static bool _started;
  static uint8_t _frame[MKS_FRAME_SIZE];
  static char _moduleId[22];
  static bool _uploadMode;
  // Decoder state
  static uint8_t _rxState;
  static uint8_t _rxType;
  static size_t _rxDataLen;
  static uint32_t _rxLastByteTime;
  // Pending frames (ring buffer)
  struct PendingFrame {
    uint8_t type;
    uint8_t size;
    uint8_t data[MKS_PENDING_FRAME_DATA_SIZE];
  };
  static PendingFrame _pendingFrames[MKS_PENDING_FRAMES_COUNT];
  static uint8_t _pendingHead;
  static uint8_t _pendingCount;
};

#endif  //_SERIAL_SERVICES_H

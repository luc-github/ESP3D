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
// After the first upload fragment the board waits 1 s, opens the file, then
// switches to the upload baud rate; its ready line stays low meanwhile, so
// the ESP waits this long (ms) before the first data fragment
#define MKS_FIRST_FRAGMENT_DELAY 2000
// After the last fragment the board closes the file, drives its ready line high
// while it goes back to the command baud rate (at least 400 ms), then low if
// the file is saved. After a failure the line stays high for 10.5 s. The
// development version of Marlin also sends the result (exception frame).
// Longest wait (ms) for the result of an upload
#define MKS_UPLOAD_RESULT_TIMEOUT 8000
// Shortest high level (ms) that means "leaving the upload mode": the line also
// goes high for a short time when the board reception buffer fills up
#define MKS_UPLOAD_LEAVE_MIN_TIME 100
// The line must then stay low for this long (ms): a board that was only slow to
// read the last fragment drives it high again when it leaves the upload mode
#define MKS_UPLOAD_READY_MIN_TIME 1000
// Longest G-code data in a frame: the board copies the lines to a 288-byte
// FIFO and drops, without reply, a line that does not fit; it also needs 96
// free bytes to answer "ok" at once
#define MKS_GCODE_FRAME_DATA_MAX_SIZE 192
// Time (ms) before the next G-code frame, for the first line of a frame and for
// each other line: Marlin 2.1.2.5 drops, without reply, a line received while
// it reads its FIFO or within the next 6 turns of its loop
#define MKS_GCODE_FRAME_GAP 30
#define MKS_GCODE_LINE_GAP 8
// Time (ms) given to the board to answer M997, and number of tries
#define MKS_PRINTER_STATE_TIMEOUT 1000
#define MKS_PRINTER_STATE_TRIES 3
// Marlin ignores a firmware version of 20 characters or more
#define MKS_VERSION_MAX_SIZE 19
#include "../../core/esp3d_message.h"

// Type of a received frame that holds text from the board (G-code replies)
#define MKS_TYPE_TRANSFER (char)0x2

class MKSService {
 public:
  // Started once at boot, after the serial service, and kept running while
  // the network is stopped: the network frame is the link keep-alive (the
  // board resets the ESP after 120 s without any byte)
  static bool begin();
  // Ask for a network frame at the next handle() (network started, stopped
  // or changed)
  static void requestNetworkFrame() { _netFrameRequested = true; }
  static bool dispatch(ESP3DMessage* message);
  static bool sendGcodeFrame(const char* cmd);
  // Sends the lines of cmd[0..len), grouped in frames of at most
  // MKS_GCODE_FRAME_DATA_MAX_SIZE bytes; false if a line is longer than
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
  // After the first fragment: waits for the board (MKS_FIRST_FRAGMENT_DELAY),
  // then switches to the upload baud rate. False if the board reports that it
  // cannot create the file
  static bool uploadMode();
  // Back to command mode after the last fragment: waits for the board to
  // leave its upload mode. Returns true only if the board saved the file
  static bool endUploadMode();
  // Back to command mode after a failed or cancelled upload: makes the board
  // leave its upload mode and delete the partial file
  static void abortUploadMode();
  // Asks the board its state (M997): true only if it answers that it is idle
  static bool isPrinterIdle();

 private:
  static bool sendNetworkFrame();
  static bool _netFrameRequested;
  static uint32_t _lastNetFrameTime;
  // Written by the frame decoder (serial receive task on ESP32)
  static volatile uint8_t _uploadStatus;
  static volatile uint8_t _printerState;
  // Frames that wait for the main loop are kept, not handled, while an HTTP
  // upload handler waits for the board
  static bool _holdPendingFrames;
  static uint32_t _lastGcodeFrameTime;
  static uint32_t _gcodeFrameGap;
  static void waitForBoard();
  static void readStatusFrame(const uint8_t type, const uint8_t* data,
                              const size_t size);
  static long _commandBaudRate;
  static void sendWifiHotspots();
  static bool sendGcodeData(size_t dataLen, uint8_t lines);
  static void messageWiFiControl(const uint8_t* dataFrame,
                                 const size_t dataSize);
  static void messageException(const uint8_t* dataFrame, const size_t dataSize);
  static void messageWiFiConfig(const uint8_t* dataFrame,
                                const size_t dataSize);
  static void clearFrame(uint start = 0);
  // Waits up to timeout ms for the board ready line
  static bool canSendFrame(uint32_t timeout);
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

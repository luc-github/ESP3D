/*
  websocket_server.cpp -  websocket functions class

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

#if defined(HTTP_FEATURE) || defined(WS_DATA_FEATURE) || \
    (defined(ESP_LOG_FEATURE) && ESP_LOG_FEATURE == LOG_OUTPUT_WEBSOCKET)

#include <WebSocketsServer.h>

#include "../../core/esp3d_commands.h"
#include "../../core/esp3d_message.h"
#include "../../core/esp3d_settings.h"
#include "../../core/esp3d_string.h"
#include "../authentication/authentication_service.h"
#include "websocket_server.h"

WebSocket_Server websocket_terminal_server("webui-v3",
                                           ESP3DClientType::webui_websocket);
#if defined(WS_DATA_FEATURE)
WebSocket_Server websocket_data_server("esp3d-v1", ESP3DClientType::websocket);
#endif  // WS_DATA_FEATURE
bool WebSocket_Server::pushMSG(const char *data) {
  if (_websocket_server) {
    esp3d_log_d("[%u]Broadcast %s", _current_id, data);
    return _websocket_server->broadcastTXT(data);
  }
  return false;
}

void WebSocket_Server::enableOnly(uint num) {
  // some sanity check
  if (_websocket_server) {
    for (uint8_t i = 0; i < WEBSOCKETS_SERVER_CLIENT_MAX; i++)
      if (i != num && _websocket_server->clientIsConnected(i)) {
        _websocket_server->disconnect(i);
      }
  }
}

bool WebSocket_Server::dispatch(ESP3DMessage *message) {
  if (!message || !_started) {
    return false;
  }
  if (message->size > 0 && message->data) {
    size_t sentcnt = writeBytes(message->data, message->size);
    if (sentcnt != message->size) {
      return false;
    }
    esp3d_message_manager.deleteMsg(message);
    return true;
  }
  return false;
}

bool WebSocket_Server::pushMSG(uint num, const char *data) {
  if (_websocket_server) {
    esp3d_log_d("[%u]Send %s", num, data);
    return _websocket_server->sendTXT(num, data);
  }
  return false;
}

bool WebSocket_Server::isConnected() {
  if (_websocket_server) {
    return _websocket_server->connectedClients() > 0;
  }
  return false;
}

bool WebSocket_Server::hasOtherClient(uint8_t num) {
  if (_websocket_server) {
    for (uint8_t i = 0; i < WEBSOCKETS_SERVER_CLIENT_MAX; i++) {
      if (i != num && _websocket_server->clientIsConnected(i)) {
        return true;
      }
    }
  }
  return false;
}

void WebSocket_Server::closeClients() {
  if (_websocket_server) {
    _websocket_server->disconnect();
  }
}

void WebSocket_Server::disconnect(uint8_t num) {
  if (_websocket_server) {
    _websocket_server->disconnect(num);
  }
}
#if defined(WS_DATA_FEATURE)
// Events for Websocket bridge
void handle_Websocket_Server_Event(uint8_t num, uint8_t type, uint8_t *payload,
                                   size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      esp3d_log_d("[%u] Disconnected! port %d", num,
                websocket_data_server.port());
      // only the active client owns the authentication and the transfer
      if (num == websocket_data_server.get_currentID()) {
        websocket_data_server.closeTransfer();
        websocket_data_server.initAuthentication();
      }
      break;
    case WStype_CONNECTED: {
      // only one client at a time, dead connections are closed by heartbeat
      if (websocket_data_server.hasOtherClient(num)) {
        esp3d_log_e("[%u] Refused, another client is connected port %d", num,
                    websocket_data_server.port());
        websocket_data_server.pushMSG(
            num, "error: another client is already connected\n");
        websocket_data_server.disconnect(num);
        break;
      }
      websocket_data_server.set_currentID(num);
      websocket_data_server.initAuthentication();
      esp3d_log_d("[%u] Connected! port %d, %s", num,
                websocket_data_server.port(), payload);
      // one welcome frame (protocol V1), with the server firmware name
#if defined(AUTHENTICATION_FEATURE)
      websocket_data_server.pushMSG(
          num, "Welcome to ESP3D V" FW_VERSION
               ", please enter a command with credentials.\n");
#else
      websocket_data_server.pushMSG(num, "Welcome to ESP3D V" FW_VERSION ".\n");
#endif  // AUTHENTICATION_FEATURE
    } break;
    case WStype_TEXT:
      if (num != websocket_data_server.get_currentID()) {
        break;
      }
      esp3d_log_d("[%u] get Text: %s port %d", num, payload,
                websocket_data_server.port());
      websocket_data_server.push2RXbuffer(payload, length);
      break;
    case WStype_BIN:
      if (num != websocket_data_server.get_currentID()) {
        break;
      }
      esp3d_log_d("[%u] get binary length: %u port %d", num, length,
                websocket_data_server.port());
#if defined(AUTHENTICATION_FEATURE)
      // binary frames are activity too (long uploads must not expire)
      esp3d_commands.checkStreamSessionExpiry(ESP3DClientType::websocket);
      esp3d_commands.touchStreamClient(ESP3DClientType::websocket);
#endif  // AUTHENTICATION_FEATURE
      websocket_data_server.handleV1Binary(num, payload, length);
      break;
    default:
      break;
  }
}
#endif  // WS_DATA_FEATURE
#if defined(HTTP_FEATURE)
#if defined(AUTHENTICATION_FEATURE)
// WebUI session of the terminal socket, from the handshake cookie
static String terminal_pending_session;
static String terminal_session;

// true if the session of the terminal socket ended: socket is closed
static bool terminal_session_revoked(uint8_t num) {
  if (AuthenticationService::isValidSession(terminal_session.c_str())) {
    return false;
  }
  esp3d_log("[%u] Session not valid, close terminal socket", num);
  websocket_terminal_server.disconnect(num);
  return true;
}
#endif  // AUTHENTICATION_FEATURE

// Events for Websocket used in WebUI for events and serial bridge
void handle_Websocket_Terminal_Event(uint8_t num, uint8_t type,
                                     uint8_t *payload, size_t length) {
  (void)payload;
  (void)length;
  String msg;
  switch (type) {
    case WStype_DISCONNECTED:
      esp3d_log_d("[%u] Socket Disconnected port %d!", num,
                websocket_terminal_server.port());
      break;
    case WStype_CONNECTED: {
      esp3d_log_d("[%u] Connected! port %d, %s", num,
                websocket_terminal_server.port(), (const char *)payload);
#if defined(AUTHENTICATION_FEATURE)
      terminal_session = terminal_pending_session;
#endif  // AUTHENTICATION_FEATURE
      msg = "currentID:" + String(num);
      // send message to client
      websocket_terminal_server.set_currentID(num);
      websocket_terminal_server.pushMSG(num, msg.c_str());
      msg = "activeID:" + String(num);
      websocket_terminal_server.pushMSG(msg.c_str());
      websocket_terminal_server.enableOnly(num);
      esp3d_log_d("[%u] Socket connected port %d", num,
                websocket_terminal_server.port());
    } break;
    case WStype_TEXT:
      // we do not expect any input but the WebUI heartbeat PING, always
      // answered: PING:<time left>:<time out> for the session of the socket
      // (read only, the session is refreshed by HTTP requests only), or
      // PONG:<server millis> when there is no session time to report
      msg = (const char *)payload;
      if (msg.startsWith("PING")) {
        String response;
#if defined(AUTHENTICATION_FEATURE)
        if (msg.startsWith("PING:") &&
            AuthenticationService::getSessionTimeout() != 0) {
          response = "PING:" + String(AuthenticationService::getSessionRemaining(
                                   terminal_session.c_str()));
          response += ":" + String(AuthenticationService::getSessionTimeout());
        } else
#endif  // AUTHENTICATION_FEATURE
        {
          response = "PONG:" + String(millis());
        }
        websocket_terminal_server.pushMSG(num, response.c_str());
      }
#if defined(AUTHENTICATION_FEATURE)
      // any data received: check the session is still valid (after the ping
      // answer, so the WebUI gets the remaining time 0)
      terminal_session_revoked(num);
#endif  // AUTHENTICATION_FEATURE
        // esp3d_log_d("[IGNORED][%u] get Text: %s  port %d", num, payload,
        // websocket_terminal_server.port());
      break;
    case WStype_BIN:
#if defined(AUTHENTICATION_FEATURE)
      // any data received: check the session is still valid
      terminal_session_revoked(num);
#endif  // AUTHENTICATION_FEATURE
      // we do not expect any input
      // esp3d_log_d("[IGNORED][%u] get binary length: %u  port %d", num,
      // length, websocket_terminal_server.port());
      break;
    default:
      break;
  }
}
#if defined(AUTHENTICATION_FEATURE)
// Check the WebUI session cookie during terminal websocket handshake
bool validate_Terminal_Header(String headerName, String headerValue) {
  if (!headerName.equalsIgnoreCase("Cookie")) {
    return true;
  }
  int pos = headerValue.indexOf("ESPSESSIONID=");
  if (pos == -1) {
    esp3d_log_e("Terminal websocket refused: no session cookie");
    return false;
  }
  int pos2 = headerValue.indexOf(";", pos);
  String sessionID = headerValue.substring(pos + strlen("ESPSESSIONID="),
                                           pos2 == -1 ? headerValue.length()
                                                      : (unsigned int)pos2);
  sessionID.trim();
  if (!AuthenticationService::isValidSession(sessionID.c_str())) {
    esp3d_log_e("Terminal websocket refused: invalid session");
    return false;
  }
  terminal_pending_session = sessionID;
  return true;
}
#endif  // AUTHENTICATION_FEATURE
#endif  // HTTP_FEATURE

int WebSocket_Server::available() { return _RXbufferSize; }
int WebSocket_Server::availableForWrite() {
  return TXBUFFERSIZE - _TXbufferSize;
}
WebSocket_Server::WebSocket_Server(const char *protocol, ESP3DClientType type) {
  _websocket_server = nullptr;
  _started = false;
  _port = 0;
  _current_id = 0;
  _RXbuffer = nullptr;
  _RXbufferSize = 0;
  _protocol = protocol;
  _type = type;
#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
  _transferState = 'O';
  _transferTargetFS = 0;
  _transferExpectedSize = 0;
  _transferProcessedSize = 0;
  _transferLastPacketId = 0xFFFFFFFF;
  _transferLastActivity = 0;
  _transferDownloadEnded = false;
  _transferBuffer = nullptr;
#endif
  initAuthentication();
}
WebSocket_Server::~WebSocket_Server() { end(); }
bool WebSocket_Server::begin(uint16_t port) {
  end();
  if (port == 0) {
    _port = ESP3DSettings::readUint32(ESP_HTTP_PORT) + 1;
  } else {
    _port = port;
    if (ESP3DSettings::readByte(ESP_WEBSOCKET_ON) == 0) {
      return true;
    }
  }
  _websocket_server = new WebSocketsServer(_port, "", _protocol.c_str());
  if (_websocket_server) {
    _websocket_server->begin();
#if defined(HTTP_FEATURE)  // terminal websocket for HTTP
    if (port == 0) {
      _websocket_server->onEvent(handle_Websocket_Terminal_Event);
#if defined(AUTHENTICATION_FEATURE)
      // handshake needs a valid WebUI session cookie
      const char *mandatoryHeaders[] = {"Cookie"};
      _websocket_server->onValidateHttpHeader(validate_Terminal_Header,
                                              mandatoryHeaders, 1);
#endif  // AUTHENTICATION_FEATURE
      _websocket_server->enableHeartbeat(WS_PING_INTERVAL, WS_PONG_TIMEOUT,
                                         WS_PONG_MAX_MISSED);
    }
#endif                        // HTTP_FEATURE
#if defined(WS_DATA_FEATURE)  // terminal websocket for HTTP
    if ((port != 0) && _protocol != "log") {
      _websocket_server->onEvent(handle_Websocket_Server_Event);
      // free the single client slot if the client is dead
      _websocket_server->enableHeartbeat(WS_PING_INTERVAL, WS_PONG_TIMEOUT,
                                         WS_PONG_MAX_MISSED);
      _RXbuffer = (uint8_t *)malloc(RXBUFFERSIZE + 1);
      if (!_RXbuffer) {
        return false;
      }
    }
#endif  // WS_DATA_FEATURE
    _started = true;
  } else {
    end();
  }
  return _started;
}

void WebSocket_Server::end() {
  _current_id = 0;
  _TXbufferSize = 0;
  if (_RXbuffer) {
    free(_RXbuffer);
    _RXbuffer = nullptr;
  }
  _RXbufferSize = 0;
  if (_websocket_server) {
    _websocket_server->close();
    delete _websocket_server;
    _websocket_server = nullptr;
    _port = 0;
  }
  _started = false;
  closeTransfer();
  initAuthentication();
}

// abort: disconnection, session lost, CM A, timeout, error
void WebSocket_Server::closeTransfer() {
#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
  if (_transferState != 'O') {
    esp3d_log("V1 transfer aborted: %s", _transferTarget.c_str());
  }
  finishTransfer(true);
#endif
}

#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
// close the file, release the file system and free the transfer slot;
// removeFile: an upload not completed is removed (a download source never)
void WebSocket_Server::finishTransfer(bool removeFile) {
  if (_transferState != 'O') {
    bool removeUpload = removeFile && (_transferState == 'U');
#if defined(FILESYSTEM_FEATURE)
    if (_transferTargetFS == 1) {
      if (_transferFileFS) {
        _transferFileFS.close();
      }
      if (removeUpload) {
        ESP_FileSystem::remove(_transferFSPath.c_str());
      }
      ESP_FileSystem::releaseFS();
    }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
    if (_transferTargetFS == 2) {
      if (_transferFileSD) {
        _transferFileSD.close();
      }
      if (removeUpload) {
        ESP_SD::remove(_transferFSPath.c_str());
      }
      ESP_SD::setState(ESP_SDCARD_IDLE);
      ESP_SD::releaseFS();
    }
#endif  // SD_DEVICE
  }
  if (_transferBuffer) {
    free(_transferBuffer);
    _transferBuffer = nullptr;
  }
  _transferState = 'O';
  _transferTargetFS = 0;
  _transferExpectedSize = 0;
  _transferProcessedSize = 0;
  _transferLastPacketId = 0xFFFFFFFF;
  _transferDownloadEnded = false;
  _transferTarget = "";
  _transferFSPath = "";
}
#endif  // WS_DATA_FEATURE && (FILESYSTEM_FEATURE || SD_DEVICE)

WebSocket_Server::operator bool() const { return _started; }

void WebSocket_Server::set_currentID(uint8_t current_id) {
  _current_id = current_id;
}
uint8_t WebSocket_Server::get_currentID() { return _current_id; }

// size_t WebSocket_Server::write(uint8_t c) { return write(&c, 1); }

size_t WebSocket_Server::writeBytes(const uint8_t *buffer, size_t size) {
  if (_started) {
    if ((buffer == nullptr) || (!_websocket_server) || (size == 0)) {
      return 0;
    }
    if (_TXbufferSize == 0) {
      _lastTXflush = millis();
    }
    // send full line
    if (_TXbufferSize + size > TXBUFFERSIZE) {
      flushTXbuffer();
    }
    if (_websocket_server->connectedClients() == 0) {
      return 0;
    }
    // need periodic check to force to flush in case of no end
    for (uint i = 0; i < size; i++) {
      // add a sanity check to avoid buffer overflow
      if (_TXbufferSize >= TXBUFFERSIZE) {
        flushTXbuffer();
      }
      _TXbuffer[_TXbufferSize] = buffer[i];
      _TXbufferSize++;
    }
    return size;
  }
  return 0;
}

void WebSocket_Server::push2RXbuffer(uint8_t *sbuf, size_t len) {
   if (!_RXbuffer || !_started || !sbuf) {
    return;
  }
  for (size_t i = 0; i < len; i++) {
    _lastRXflush = millis();
    // realtime command at the start of a line only; a TEXT frame is UTF-8, so
    // a browser sends 0x80-0xA4 as 0xC2 + the byte, realtime only when it
    // ends the frame: the 0xC2 (maybe from the previous frame) is dropped with
    // the emptied line buffer (protocol V1)
    if (esp3d_string::isLineStartRealTimeCommand(sbuf[i], _RXbuffer,
                                                 _RXbufferSize, i == len - 1)) {
      _RXbufferSize = 0;
      flushRXChar(sbuf[i]);
    } else {
      _RXbuffer[_RXbufferSize] = sbuf[i];
      _RXbufferSize++;
      // a line ends at \n or \r (protocol V1)
      if (_RXbufferSize >= RXBUFFERSIZE ||
          _RXbuffer[_RXbufferSize - 1] == '\n' ||
          _RXbuffer[_RXbufferSize - 1] == '\r') {
        flushRXbuffer();
      }
    }
  }
}

void WebSocket_Server::initAuthentication() {
#if defined(AUTHENTICATION_FEATURE)
  _auth = ESP3DAuthenticationLevel::guest;
#else
  _auth = ESP3DAuthenticationLevel::admin;
#endif  // AUTHENTICATION_FEATURE
}
ESP3DAuthenticationLevel WebSocket_Server::getAuthentication() { return _auth; }

void WebSocket_Server::flushRXChar(char c) {
  flushRXData((uint8_t *)&c, 1, ESP3DMessageType::realtimecmd);
}

void WebSocket_Server::flushRXbuffer() {
  _RXbuffer[_RXbufferSize] = 0x0;
  // empty / whitespace only lines are dropped for every client: no answer,
  // not forwarded, not counted as activity (protocol V1)
  bool empty = true;
  for (uint16_t i = 0; i < _RXbufferSize && empty; i++) {
    char c = _RXbuffer[i];
    empty = (c == ' ' || c == '\t' || c == '\r' || c == '\n');
  }
  if (!empty) {
    flushRXData((uint8_t *)_RXbuffer, _RXbufferSize, ESP3DMessageType::unique);
  }
  _RXbufferSize = 0;
}

void WebSocket_Server::flushRXData(const uint8_t *data, size_t size,
                                   ESP3DMessageType type) {
  if (!data || !_started) {
    return;
  }
  ESP3DMessage *message = esp3d_message_manager.newMsg(
      _type, esp3d_commands.getOutputClient(), 
      data, size, _auth);

  if (message) {
    message->type = type;
    esp3d_log_d("Process Message");
    esp3d_commands.process(message);
  } else {
    esp3d_log_e("Cannot create message");
  }
  _lastRXflush = millis();
}

void WebSocket_Server::handle() {
  ESP3DHal::wait(0);
  if (_started) {
    if (_TXbufferSize > 0) {
      if ((_TXbufferSize >= TXBUFFERSIZE) ||
          ((millis() - _lastTXflush) > FLUSHTIMEOUT)) {
        flushTXbuffer();
      }
    }
    if (_RXbufferSize > 0) {
      if ((_RXbufferSize >= RXBUFFERSIZE) ||
          ((millis() - _lastRXflush) > FLUSHTIMEOUT)) {
        flushRXbuffer();
      }
    }
    if (_websocket_server) {
      _websocket_server->loop();
    }
#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
    // stalled owner: no binary frame for 30 s, transfer aborted, no reply
    if (_transferState != 'O' &&
        (millis() - _transferLastActivity) > ESP3D_WS_TRANSFER_TIMEOUT_MS) {
      esp3d_log_e("V1 transfer timeout");
      closeTransfer();
    }
#endif  // WS_DATA_FEATURE && (FILESYSTEM_FEATURE || SD_DEVICE)
  }
}

void WebSocket_Server::flush(void) {
  flushTXbuffer();
  flushRXbuffer();
}

// replace invalid UTF-8 bytes by '?': a TEXT frame must be valid UTF-8 or
// the client closes the connection
static void sanitizeUtf8(uint8_t *buffer, size_t size) {
  size_t i = 0;
  while (i < size) {
    uint8_t c = buffer[i];
    size_t len = 0;
    uint8_t min2 = 0x80;
    uint8_t max2 = 0xBF;
    if (c < 0x80) {
      len = 1;
    } else if (c >= 0xC2 && c <= 0xDF) {
      len = 2;
    } else if (c >= 0xE0 && c <= 0xEF) {
      len = 3;
      if (c == 0xE0) min2 = 0xA0;
      if (c == 0xED) max2 = 0x9F;
    } else if (c >= 0xF0 && c <= 0xF4) {
      len = 4;
      if (c == 0xF0) min2 = 0x90;
      if (c == 0xF4) max2 = 0x8F;
    }
    bool valid = (len > 0) && (i + len <= size);
    for (size_t j = 1; valid && j < len; j++) {
      uint8_t cc = buffer[i + j];
      uint8_t lo = (j == 1) ? min2 : 0x80;
      uint8_t hi = (j == 1) ? max2 : 0xBF;
      if (cc < lo || cc > hi) {
        valid = false;
      }
    }
    if (valid) {
      i += len;
    } else {
      buffer[i] = '?';
      i++;
    }
  }
}

// number of bytes at the end of the buffer that start a multi-byte UTF-8
// character not complete yet (0 if none): they wait for the next frame
static size_t incompleteUtf8Tail(const uint8_t *buffer, size_t size) {
  for (size_t k = 1; k <= 3 && k <= size; k++) {
    uint8_t c = buffer[size - k];
    if (c >= 0x80 && c <= 0xBF) {
      continue;  // continuation byte, look for the lead byte
    }
    size_t len = 0;
    if (c >= 0xC2 && c <= 0xDF) {
      len = 2;
    } else if (c >= 0xE0 && c <= 0xEF) {
      len = 3;
    } else if (c >= 0xF0 && c <= 0xF4) {
      len = 4;
    }
    // ASCII, invalid byte, or complete character: nothing to keep
    return (len > k) ? k : 0;
  }
  return 0;
}

void WebSocket_Server::flushTXbuffer(void) {
  if (_started) {
    if ((_TXbufferSize > 0) && (_websocket_server->connectedClients() > 0)) {
      if (_websocket_server) {
        if (_type == ESP3DClientType::websocket) {
          // data socket: text answers / machine output in TEXT frames, only V1
          // frames are BINARY. A character is never split across 2 frames.
          size_t tail = incompleteUtf8Tail(_TXbuffer, _TXbufferSize);
          size_t size = _TXbufferSize - tail;
          if (size > 0) {
            sanitizeUtf8(_TXbuffer, size);
            _websocket_server->broadcastTXT(_TXbuffer, size);
            esp3d_log_d("WS Broadcast txt port %d: %d bytes", port(),
                        (int)size);
          }
          // keep the incomplete character for the next frame
          memmove(_TXbuffer, _TXbuffer + size, tail);
          _TXbufferSize = tail;
          _lastTXflush = millis();
          return;
        } else {
          _websocket_server->broadcastBIN(_TXbuffer, _TXbufferSize);
          esp3d_log_d("WS Broadcast bin port %d: %d bytes", port(),
                      _TXbufferSize);
        }
      }
      // refresh timout
      _lastTXflush = millis();
    }
  }
  // reset buffer
  _TXbufferSize = 0;
}

#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
// ---------------------------------------------------------------------------
// /wsdata binary protocol V1 (docs/specs/websockets_protocol_V1.md)
// frame: opcode (2 ASCII) + payload length (2 bytes LE) + payload
// ---------------------------------------------------------------------------
#define WS_V1_NO_ID 0xFFFFFFFF
#define WS_V1_FS_NONE 0
#define WS_V1_FS_FLASH 1
#define WS_V1_FS_SD 2

static inline void putLE32(uint8_t *p, uint32_t v) {
  p[0] = v & 0xFF;
  p[1] = (v >> 8) & 0xFF;
  p[2] = (v >> 16) & 0xFF;
  p[3] = (v >> 24) & 0xFF;
}

static inline uint32_t getLE32(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) |
         ((uint32_t)p[3] << 24);
}

void WebSocket_Server::sendV1Frame(uint8_t num, char op0, char op1,
                                   const uint8_t *data, size_t len) {
  if (!_websocket_server || len > 0xFFFF) {
    return;
  }
  uint8_t stackbuf[32];
  uint8_t *buf = (len + 4 <= sizeof(stackbuf)) ? stackbuf
                                               : (uint8_t *)malloc(len + 4);
  if (!buf) {
    esp3d_log_e("V1: cannot allocate frame %c%c", op0, op1);
    return;
  }
  buf[0] = op0;
  buf[1] = op1;
  buf[2] = len & 0xFF;
  buf[3] = (len >> 8) & 0xFF;
  if (len > 0 && data) {
    memcpy(buf + 4, data, len);
  }
  _websocket_server->sendBIN(num, buf, len + 4);
  if (buf != stackbuf) {
    free(buf);
  }
}

void WebSocket_Server::sendV1Status(uint8_t num, char op0, char op1,
                                    uint8_t status) {
  sendV1Frame(num, op0, op1, &status, 1);
}

void WebSocket_Server::sendV1PacketStatus(uint8_t num, char op0, char op1,
                                          uint8_t status, uint32_t id) {
  uint8_t data[5];
  data[0] = status;
  putLE32(data + 1, id);
  sendV1Frame(num, op0, op1, data, 5);
}

// RS: idle = O + version, transfer = state + path + name + total + processed
// + last packet id
void WebSocket_Server::sendV1TransferStatus(uint8_t num) {
  if (_transferState == 'O') {
    uint8_t data[2] = {'O', ESP3D_WS_PROTOCOL_VERSION};
    sendV1Frame(num, 'R', 'S', data, 2);
    return;
  }
  // target split at its last '/', a file at the root gives path '/'
  int pos = _transferTarget.lastIndexOf('/');
  String path = (pos > 0) ? _transferTarget.substring(0, pos) : String("/");
  String name = _transferTarget.substring(pos + 1);
  size_t path_len = path.length() > 255 ? 255 : path.length();
  size_t name_len = name.length() > 255 ? 255 : name.length();
  size_t len = 1 + 1 + path_len + 1 + name_len + 12;
  uint8_t *data = (uint8_t *)malloc(len);
  if (!data) {
    esp3d_log_e("V1: cannot allocate RS");
    return;
  }
  size_t i = 0;
  data[i++] = _transferState;
  data[i++] = (uint8_t)path_len;
  memcpy(data + i, path.c_str(), path_len);
  i += path_len;
  data[i++] = (uint8_t)name_len;
  memcpy(data + i, name.c_str(), name_len);
  i += name_len;
  putLE32(data + i, _transferExpectedSize);
  putLE32(data + i + 4, _transferProcessedSize);
  putLE32(data + i + 8, _transferLastPacketId);
  sendV1Frame(num, 'R', 'S', data, len);
  free(data);
}

// SU / SD payload: path_len + path + name_len + name [+ size (4B LE)]
// sets _transferTarget / _transferFSPath, fs = target file system
bool WebSocket_Server::parseV1Target(const uint8_t *pdata, uint16_t plen,
                                     bool withSize, uint32_t &size,
                                     uint8_t &fs) {
  fs = WS_V1_FS_NONE;
  if (plen < 1) {
    return false;
  }
  uint8_t path_len = pdata[0];
  if (plen < 2U + path_len) {
    return false;
  }
  uint8_t name_len = pdata[1 + path_len];
  if (plen < 2U + path_len + name_len + (withSize ? 4U : 0U) ||
      name_len == 0) {
    return false;
  }
  String path;
  path.reserve(path_len + 1);
  for (uint8_t i = 0; i < path_len; i++) {
    path += (char)pdata[1 + i];
  }
  String name;
  name.reserve(name_len);
  for (uint8_t i = 0; i < name_len; i++) {
    name += (char)pdata[2 + path_len + i];
  }
  if (path.length() == 0 || path[0] != '/') {
    path = "/" + path;
  }
  // a trailing '/' on the path is dropped
  while (path.length() > 1 && path.endsWith("/")) {
    path.remove(path.length() - 1);
  }
  while (name.startsWith("/")) {
    name.remove(0, 1);
  }
  if (name.length() == 0 || name.endsWith("/")) {
    return false;
  }
  String target = path;
  if (!target.endsWith("/")) {
    target += "/";
  }
  target += name;
  if (target.length() > ESP3D_WS_TRANSFER_MAX_PATH) {
    esp3d_log_e("V1: path too long");
    return false;
  }
  if (withSize) {
    size = getLE32(pdata + 2 + path_len + name_len);
  }
#if defined(FILESYSTEM_FEATURE)
  if (target.startsWith("/fs/")) {
    fs = WS_V1_FS_FLASH;
  }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
  if (target.startsWith("/sd/")) {
    fs = WS_V1_FS_SD;
  }
#endif  // SD_DEVICE
  if (fs == WS_V1_FS_NONE) {
    esp3d_log_e("V1: invalid or unsupported file system prefix");
    return false;
  }
  _transferTarget = target;
  _transferFSPath = target.substring(3);
  return true;
}

// open _transferFSPath on file system fs and hold the file system; on failure
// nothing stays held. Write: the directory must exist (none is created),
// an existing file is overwritten. Read: the file must exist, not a directory.
bool WebSocket_Server::openV1File(uint8_t fs, uint8_t mode) {
  int pos = _transferFSPath.lastIndexOf('/');
  String parent = (pos > 0) ? _transferFSPath.substring(0, pos) : String("/");
  bool ok = false;
#if defined(FILESYSTEM_FEATURE)
  if (fs == WS_V1_FS_FLASH) {
    if (!ESP_FileSystem::accessFS()) {
      esp3d_log_e("V1: cannot access flash file system");
      return false;
    }
    const char *p = _transferFSPath.c_str();
    if (mode == ESP_FILE_WRITE) {
      if (ESP_FileSystem::exists(parent.c_str())) {
        if (ESP_FileSystem::exists(p)) {
          ESP_FileSystem::remove(p);
        }
        _transferFileFS = ESP_FileSystem::open(p, ESP_FILE_WRITE);
        ok = _transferFileFS;
      }
    } else if (ESP_FileSystem::exists(p)) {
      _transferFileFS = ESP_FileSystem::open(p, ESP_FILE_READ);
      ok = _transferFileFS;
      if (ok && _transferFileFS.isDirectory()) {
        _transferFileFS.close();
        ok = false;
      }
    }
    if (!ok) {
      esp3d_log_e("V1: cannot open '%s' (flash)", p);
      ESP_FileSystem::releaseFS();
    }
  }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
  if (fs == WS_V1_FS_SD) {
    if (!ESP_SD::accessFS()) {
      esp3d_log_e("V1: cannot access SD");
      return false;
    }
    const char *p = _transferFSPath.c_str();
    if (ESP_SD::getState(true) != ESP_SDCARD_NOT_PRESENT) {
      ESP_SD::setState(ESP_SDCARD_BUSY);
      if (mode == ESP_FILE_WRITE) {
        if (ESP_SD::exists(parent.c_str())) {
          if (ESP_SD::exists(p)) {
            ESP_SD::remove(p);
          }
          _transferFileSD = ESP_SD::open(p, ESP_FILE_WRITE);
          ok = _transferFileSD;
        }
      } else if (ESP_SD::exists(p)) {
        _transferFileSD = ESP_SD::open(p, ESP_FILE_READ);
        ok = _transferFileSD;
        if (ok && _transferFileSD.isDirectory()) {
          _transferFileSD.close();
          ok = false;
        }
      }
      if (!ok) {
        ESP_SD::setState(ESP_SDCARD_IDLE);
      }
    } else {
      esp3d_log_e("V1: SD card not present");
    }
    if (!ok) {
      esp3d_log_e("V1: cannot open '%s' (SD)", p);
      ESP_SD::releaseFS();
    }
  }
#endif  // SD_DEVICE
  return ok;
}

// SU -> US
void WebSocket_Server::startV1Upload(uint8_t num, const uint8_t *pdata,
                                     uint16_t plen) {
  if (_transferState != 'O') {
    sendV1Status(num, 'U', 'S', 'B');
    return;
  }
  uint32_t size = 0;
  uint8_t fs = WS_V1_FS_NONE;
  if (!parseV1Target(pdata, plen, true, size, fs) ||
      !openV1File(fs, ESP_FILE_WRITE)) {
    sendV1Status(num, 'U', 'S', 'E');
    return;
  }
  esp3d_log_d("SU: '%s' size=%u", _transferTarget.c_str(), size);
  _transferState = 'U';
  _transferTargetFS = fs;
  _transferExpectedSize = size;
  _transferProcessedSize = 0;
  _transferLastPacketId = WS_V1_NO_ID;
  _transferDownloadEnded = false;
  _transferLastActivity = millis();
  sendV1Status(num, 'U', 'S', 'O');
}

// UP -> PU
void WebSocket_Server::handleV1UploadPacket(uint8_t num, const uint8_t *pdata,
                                            uint16_t plen) {
  uint32_t id = (plen >= 4) ? getLE32(pdata) : WS_V1_NO_ID;
  if (_transferState != 'U' || plen < 4) {
    esp3d_log_e("UP: refused, state=%c plen=%u", _transferState, plen);
    sendV1PacketStatus(num, 'P', 'U', 'E', id);
    return;
  }
  // resent packet (its PU was lost): acknowledged again, not written twice
  if (_transferLastPacketId != WS_V1_NO_ID && id == _transferLastPacketId) {
    sendV1PacketStatus(num, 'P', 'U', 'O', id);
    return;
  }
  // ids from 0, +1 per packet (WS_V1_NO_ID + 1 == 0)
  if (id != (uint32_t)(_transferLastPacketId + 1)) {
    esp3d_log_e("UP: out of sequence id=%u expected=%u", id,
                (uint32_t)(_transferLastPacketId + 1));
    sendV1PacketStatus(num, 'P', 'U', 'E', id);
    return;
  }
  size_t chunk_size = plen - 4;
  size_t written = 0;
  if (chunk_size > 0) {
#if defined(FILESYSTEM_FEATURE)
    if (_transferTargetFS == WS_V1_FS_FLASH && _transferFileFS) {
      written = _transferFileFS.write(pdata + 4, chunk_size);
    }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
    if (_transferTargetFS == WS_V1_FS_SD && _transferFileSD) {
      written = _transferFileSD.write(pdata + 4, chunk_size);
    }
#endif  // SD_DEVICE
  }
  if (written != chunk_size) {
    esp3d_log_e("UP: write error, written %u / %u", written, chunk_size);
    // write failed: upload aborted, partial file removed
    closeTransfer();
    sendV1PacketStatus(num, 'P', 'U', 'E', id);
    return;
  }
  _transferProcessedSize += written;
  _transferLastPacketId = id;
  sendV1PacketStatus(num, 'P', 'U', 'O', id);
}

// EU -> UE
void WebSocket_Server::endV1Upload(uint8_t num) {
  if (_transferState != 'U') {
    sendV1Status(num, 'U', 'E', 'E');
    return;
  }
  if (_transferProcessedSize != _transferExpectedSize) {
    esp3d_log_e("EU: size mismatch, received %u expected %u",
                _transferProcessedSize, _transferExpectedSize);
    closeTransfer();
    sendV1Status(num, 'U', 'E', 'E');
    return;
  }
  esp3d_log_d("EU: '%s' done, %u bytes", _transferTarget.c_str(),
              _transferProcessedSize);
  finishTransfer(false);
  sendV1Status(num, 'U', 'E', 'O');
}

// SD -> DS, then first DP (or ED for an empty file)
void WebSocket_Server::startV1Download(uint8_t num, const uint8_t *pdata,
                                       uint16_t plen) {
  if (_transferState != 'O') {
    sendV1Status(num, 'D', 'S', 'B');
    return;
  }
  uint32_t unused = 0;
  uint8_t fs = WS_V1_FS_NONE;
  if (!parseV1Target(pdata, plen, false, unused, fs)) {
    sendV1Status(num, 'D', 'S', 'E');
    return;
  }
  // DP frame: header (4) + packet id (4) + data
  _transferBuffer = (uint8_t *)malloc(8 + ESP3D_WS_TRANSFER_PACKET_SIZE);
  if (!_transferBuffer) {
    esp3d_log_e("SD: cannot allocate packet buffer");
    sendV1Status(num, 'D', 'S', 'E');
    return;
  }
  if (!openV1File(fs, ESP_FILE_READ)) {
    free(_transferBuffer);
    _transferBuffer = nullptr;
    sendV1Status(num, 'D', 'S', 'E');
    return;
  }
  uint32_t size = 0;
#if defined(FILESYSTEM_FEATURE)
  if (fs == WS_V1_FS_FLASH) {
    size = _transferFileFS.size();
  }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
  if (fs == WS_V1_FS_SD) {
    size = _transferFileSD.size();
  }
#endif  // SD_DEVICE
  esp3d_log_d("SD: '%s' size=%u", _transferTarget.c_str(), size);
  _transferState = 'D';
  _transferTargetFS = fs;
  _transferExpectedSize = size;
  _transferProcessedSize = 0;
  _transferLastPacketId = 0;
  _transferDownloadEnded = false;
  _transferLastActivity = millis();
  uint8_t data[5];
  data[0] = 'O';
  putLE32(data + 1, size);
  sendV1Frame(num, 'D', 'S', data, 5);
  // first packet sent at once, an empty file gives ED directly
  sendV1DownloadPacket(num, 0);
}

// DP with packet id, or ED when id is past the end of the file
void WebSocket_Server::sendV1DownloadPacket(uint8_t num, uint32_t id) {
  if (_transferState != 'D' || !_transferBuffer || !_websocket_server) {
    return;
  }
  uint64_t offset = (uint64_t)id * ESP3D_WS_TRANSFER_PACKET_SIZE;
  if (offset >= _transferExpectedSize) {
    sendV1Frame(num, 'E', 'D', nullptr, 0);
    _transferDownloadEnded = true;
    return;
  }
  size_t n = 0;
  bool ok = false;
#if defined(FILESYSTEM_FEATURE)
  if (_transferTargetFS == WS_V1_FS_FLASH && _transferFileFS) {
    ok = _transferFileFS.seek((uint32_t)offset);
    if (ok) {
      n = _transferFileFS.read(_transferBuffer + 8,
                               ESP3D_WS_TRANSFER_PACKET_SIZE);
    }
  }
#endif  // FILESYSTEM_FEATURE
#if defined(SD_DEVICE)
  if (_transferTargetFS == WS_V1_FS_SD && _transferFileSD) {
    ok = _transferFileSD.seek((uint32_t)offset);
    if (ok) {
      n = _transferFileSD.read(_transferBuffer + 8,
                               ESP3D_WS_TRANSFER_PACKET_SIZE);
    }
  }
#endif  // SD_DEVICE
  if (!ok || n == 0 || n > ESP3D_WS_TRANSFER_PACKET_SIZE) {
    // read error: download aborted, the client sees its timeout
    esp3d_log_e("DP: read error at offset %u", (uint32_t)offset);
    closeTransfer();
    return;
  }
  size_t len = 4 + n;
  _transferBuffer[0] = 'D';
  _transferBuffer[1] = 'P';
  _transferBuffer[2] = len & 0xFF;
  _transferBuffer[3] = (len >> 8) & 0xFF;
  putLE32(_transferBuffer + 4, id);
  _transferLastPacketId = id;
  _transferProcessedSize = (uint32_t)offset + n;
  _transferDownloadEnded = false;
  _websocket_server->sendBIN(num, _transferBuffer, 4 + len);
}

// authentication enabled, socket not authenticated: status L where the
// request has a status reply, nothing otherwise
void WebSocket_Server::handleV1Guest(uint8_t num, const char *op,
                                     const uint8_t *pdata, uint16_t plen) {
  esp3d_log_e("V1 Binary: op=%s refused, login required", op);
  if (strcmp(op, "SR") == 0 || strcmp(op, "SU") == 0 ||
      strcmp(op, "EU") == 0 || strcmp(op, "SD") == 0) {
    // reply opcode is the request opcode reversed: SR->RS, SU->US...
    sendV1Status(num, op[1], op[0], 'L');
  } else if (strcmp(op, "UP") == 0) {
    sendV1PacketStatus(num, 'P', 'U', 'L',
                       (plen >= 4) ? getLE32(pdata) : WS_V1_NO_ID);
  }
  // PD, DE, NK, CM: no reply
}
#endif  // WS_DATA_FEATURE && (FILESYSTEM_FEATURE || SD_DEVICE)

void WebSocket_Server::handleV1Binary(uint8_t num, uint8_t *payload,
                                      size_t length) {
#if defined(WS_DATA_FEATURE) && \
    (defined(FILESYSTEM_FEATURE) || defined(SD_DEVICE))
  // too short, or length field larger than the frame: dropped, no reply
  if (length < 4) {
    esp3d_log_e("V1 Binary: frame too short (%u)", length);
    return;
  }
  char op[3] = {(char)payload[0], (char)payload[1], 0};
  uint16_t plen = payload[2] | (payload[3] << 8);
  if (length < 4U + plen) {
    esp3d_log_e("V1 Binary: op=%s length %u > frame", op, plen);
    return;
  }
  const uint8_t *pdata = payload + 4;
  esp3d_log_d("V1 Binary: length=%u, op=%s, plen=%u", length, op, plen);

#if defined(AUTHENTICATION_FEATURE)
  // guest: refused before any change of transfer state
  if (_auth == ESP3DAuthenticationLevel::guest) {
    handleV1Guest(num, op, pdata, plen);
    return;
  }
#endif  // AUTHENTICATION_FEATURE

  // every binary frame from the owner restarts the transfer timeout
  if (_transferState != 'O') {
    _transferLastActivity = millis();
  }

  if (strcmp(op, "SR") == 0) {
    sendV1TransferStatus(num);
  } else if (strcmp(op, "SU") == 0) {
    startV1Upload(num, pdata, plen);
  } else if (strcmp(op, "UP") == 0) {
    handleV1UploadPacket(num, pdata, plen);
  } else if (strcmp(op, "EU") == 0) {
    endV1Upload(num);
  } else if (strcmp(op, "SD") == 0) {
    startV1Download(num, pdata, plen);
  } else if (strcmp(op, "PD") == 0) {
    // ignored when no download is waiting for a PD
    if (_transferState != 'D' || _transferDownloadEnded || plen < 5) {
      return;
    }
    uint32_t id = getLE32(pdata + 1);
    if (pdata[0] == 'O' && id == _transferLastPacketId) {
      sendV1DownloadPacket(num, id + 1);
    } else {
      // other status or wrong id: download aborted silently
      esp3d_log_e("PD: status=%c id=%u expected %u, download aborted",
                  pdata[0], id, _transferLastPacketId);
      closeTransfer();
    }
  } else if (strcmp(op, "NK") == 0) {
    // restart the download from packet_id
    if (_transferState != 'D' || plen < 4) {
      return;
    }
    sendV1DownloadPacket(num, getLE32(pdata));
  } else if (strcmp(op, "DE") == 0) {
    if (_transferState == 'D') {
      esp3d_log_d("DE: '%s' done", _transferTarget.c_str());
      finishTransfer(false);
    }
  } else if (strcmp(op, "CM") == 0) {
    // abort: no reply, partial upload removed
    if (plen >= 1 && pdata[0] == 'A' && _transferState != 'O') {
      esp3d_log_d("CM: transfer aborted by client");
      closeTransfer();
    }
  } else {
    esp3d_log_e("V1 Binary: unknown opcode %s, dropped", op);
  }
#else
  (void)num;
  push2RXbuffer(payload, length);
#endif  // WS_DATA_FEATURE && (FILESYSTEM_FEATURE || SD_DEVICE)
}

#endif  // HTTP_FEATURE || WS_DATA_FEATURE

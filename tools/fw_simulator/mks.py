#!/usr/bin/python
# MKS serial protocol (board side) for the firmware simulator.
#
# MKSSerial wraps the serial port: the simulated firmware reads and writes
# plain text as usual, and this class turns it into MKS frames.
#   - frames from ESP3D: 0x00 network info, 0x01 G-code (given to the
#     firmware as text), 0x02 first fragment / 0x03 fragment (file upload),
#     0x04 hotspot list
#   - text written by the firmware is sent in 0x02 frames, one per line
#   - requests to ESP3D: scan (0x07), Wi-Fi control (0x09), network config
#     (0x00)
# Frame: 0xA5, type, data length (2 bytes, LSB first), data, 0xFC.
# The IO4 handshake cannot go through a serial port: tie the ESP3D board flag
# pin (ESP3D_MKS_BOARD_FLAG_PIN, default GPIO 4) to GND so ESP3D always sees
# the board as ready. The end of an upload is reported with an exception frame
# (0x03), as the development version of Marlin does: without it ESP3D waits for
# a pulse on this pin and reports a failed upload.
# M997 (printer state) is answered here: ESP3D asks it before an upload.
import time
import esp3d_common as common

HEAD = 0xA5
TAIL = 0xFC
UPLOAD_BAUD_RATE = 1958400

# ESP3D -> board
ESP_TYPE_NET = 0x00
ESP_TYPE_GCODE = 0x01
ESP_TYPE_FIRST_FRAGMENT = 0x02
ESP_TYPE_FRAGMENT = 0x03
ESP_TYPE_HOTSPOTS = 0x04
# board -> ESP3D
BOARD_TYPE_NET = 0x00
BOARD_TYPE_TEXT = 0x02
BOARD_TYPE_EXCEPTION = 0x03
BOARD_TYPE_SCAN = 0x07
BOARD_TYPE_WIFI_CTRL = 0x09

WAIT_HEAD, TYPE, LEN_L, LEN_H, DATA, TAIL_STATE = range(6)


def encode(frame_type, data=b""):
    size = len(data)
    return bytes([HEAD, frame_type, size & 0xFF, (size >> 8) & 0xFF]) + bytes(data) + bytes([TAIL])


def log(msg, color=common.bcolors.COL_CYAN):
    print(color + "[MKS] " + msg + common.bcolors.END_COL)


class MKSSerial:
    def __init__(self, ser, follow_upload_baud=True):
        self.ser = ser
        self.command_baud = ser.baudrate
        self.follow_upload_baud = follow_upload_baud
        self.text_in = bytearray()   # G-code received, for the firmware
        self.text_out = bytearray()  # firmware output not yet sent
        self.state = WAIT_HEAD
        self.frame_type = 0
        self.data_len = 0
        self.data = bytearray()
        self.upload_name = ""
        self.upload_size = 0
        self.upload_received = 0

    # ---- what the firmware simulator uses ----
    @property
    def in_waiting(self):
        self.poll()
        return len(self.text_in)

    def read(self, size=1):
        self.poll()
        out = bytes(self.text_in[:size])
        del self.text_in[:size]
        return out

    def readline(self):
        self.poll()
        pos = self.text_in.find(b"\n")
        if pos == -1:
            out = bytes(self.text_in)
            self.text_in.clear()
        else:
            out = bytes(self.text_in[:pos + 1])
            del self.text_in[:pos + 1]
        return out

    def write(self, data):
        self.text_out.extend(data)
        while True:
            pos = self.text_out.find(b"\n")
            if pos == -1:
                break
            line = bytes(self.text_out[:pos + 1])
            del self.text_out[:pos + 1]
            self.ser.write(encode(BOARD_TYPE_TEXT, line))
        return len(data)

    def flush(self):
        self.ser.flush()

    # ---- requests to ESP3D ----
    def send_scan(self):
        log("Send scan request (0x07)")
        self.ser.write(encode(BOARD_TYPE_SCAN))

    def send_wifi_control(self, action):
        # 1 = connect, 2 = disconnect, 3 = forget network
        log("Send Wi-Fi control (0x09) action {}".format(action))
        self.ser.write(encode(BOARD_TYPE_WIFI_CTRL, bytes([action])))

    def send_network_config(self, mode, ssid, password):
        # mode 1 = AP, 2 = STA
        s, p = ssid.encode("utf-8"), password.encode("utf-8")
        log("Send network config (0x00) mode {} ssid '{}'".format(mode, ssid))
        self.ser.write(encode(BOARD_TYPE_NET, bytes([mode, len(s)]) + s + bytes([len(p)]) + p))

    # ---- decoder of ESP3D frames ----
    def poll(self):
        n = self.ser.in_waiting
        if n:
            for c in self.ser.read(n):
                self.decode(c)

    def decode(self, c):
        if self.state == TYPE:
            self.frame_type = c
            self.state = LEN_L
            return
        if self.state == LEN_L:
            self.data_len = c
            self.state = LEN_H
            return
        if self.state == LEN_H:
            self.data_len |= c << 8
            self.data = bytearray()
            if self.data_len > 1019:
                log("Bad data length {}".format(self.data_len), common.bcolors.COL_RED)
                self.state = WAIT_HEAD
            else:
                self.state = DATA if self.data_len else TAIL_STATE
                return
        elif self.state == DATA:
            self.data.append(c)
            if len(self.data) >= self.data_len:
                self.state = TAIL_STATE
            return
        elif self.state == TAIL_STATE:
            self.state = WAIT_HEAD
            if c == TAIL:
                self.handle_frame(self.frame_type, bytes(self.data))
                return
            log("Bad tail 0x{:02X}".format(c), common.bcolors.COL_RED)
        # waiting for a head
        if c == HEAD:
            self.state = TYPE
        else:
            log("Byte outside frame: 0x{:02X}".format(c), common.bcolors.COL_ORANGE)

    def handle_frame(self, frame_type, data):
        if frame_type == ESP_TYPE_GCODE and data.strip() == b"M997":
            log("M997: answer IDLE")
            self.ser.write(encode(BOARD_TYPE_TEXT, b"ok\r\n"))
            self.ser.write(encode(BOARD_TYPE_TEXT, b"M997 IDLE\r\n"))
        elif frame_type == ESP_TYPE_GCODE:
            self.text_in.extend(data)
            if not data.endswith(b"\n"):
                self.text_in.extend(b"\n")
        elif frame_type == ESP_TYPE_NET:
            self.show_network(data)
        elif frame_type == ESP_TYPE_HOTSPOTS:
            self.show_hotspots(data)
        elif frame_type == ESP_TYPE_FIRST_FRAGMENT:
            self.first_fragment(data)
        elif frame_type == ESP_TYPE_FRAGMENT:
            self.fragment(data)
        else:
            log("Unknown frame type 0x{:02X} ({} bytes)".format(frame_type, len(data)),
                common.bcolors.COL_ORANGE)

    def show_network(self, d):
        try:
            ip = ".".join(str(b) for b in d[0:4])
            port = d[4] | (d[5] << 8)
            state = {0x0A: "connected", 0x05: "link fail", 0x0E: "error"}.get(d[6], hex(d[6]))
            mode = {1: "AP", 2: "STA", 3: "AP+STA"}.get(d[7], hex(d[7]))
            pos = 8
            ssid = d[pos + 1:pos + 1 + d[pos]].decode("utf-8", "replace")
            pos += 1 + d[pos]
            pos += 1 + d[pos]  # password, not shown
            pos += 1           # cloud state
            pos += 1 + d[pos]  # cloud host
            pos += 2           # cloud port
            module_id = d[pos + 1:pos + 1 + d[pos]].decode("utf-8", "replace")
            pos += 1 + d[pos]
            version = d[pos + 1:pos + 1 + d[pos]].decode("utf-8", "replace")
            log("Network: {} {} ssid '{}' ip {} port {} id {} fw {}".format(
                mode, state, ssid, ip, port, module_id, version))
        except IndexError:
            log("Network frame too short ({} bytes)".format(len(d)), common.bcolors.COL_RED)

    def show_hotspots(self, d):
        if not d:
            log("Hotspots: empty frame", common.bcolors.COL_ORANGE)
            return
        names = []
        pos = 1
        try:
            for _ in range(d[0]):
                size = d[pos]
                name = d[pos + 1:pos + 1 + size].decode("utf-8", "replace")
                rssi = d[pos + 1 + size]
                rssi = rssi - 256 if rssi > 127 else rssi
                names.append("{} ({})".format(name, rssi))
                pos += size + 2
        except IndexError:
            log("Hotspot frame too short", common.bcolors.COL_RED)
        log("Hotspots ({}): {}".format(d[0], ", ".join(names)))

    def first_fragment(self, d):
        if len(d) < 5 or len(d) != d[0] + 5:
            log("Bad first fragment ({} bytes)".format(len(d)), common.bcolors.COL_RED)
            return
        self.upload_size = d[1] | (d[2] << 8) | (d[3] << 16) | (d[4] << 24)
        self.upload_name = d[5:5 + d[0]].decode("utf-8", "replace")
        self.upload_received = 0
        log("Upload start: '{}' size {}".format(self.upload_name, self.upload_size))
        if self.follow_upload_baud:
            self.ser.baudrate = UPLOAD_BAUD_RATE
            self.state = WAIT_HEAD

    def fragment(self, d):
        if len(d) < 4:
            log("Bad fragment", common.bcolors.COL_RED)
            return
        frag = d[0] | (d[1] << 8) | (d[2] << 16) | (d[3] << 24)
        if frag == 0x7FFFFFFF:
            log("Upload aborted by ESP3D", common.bcolors.COL_ORANGE)
            if self.follow_upload_baud:
                self.ser.baudrate = self.command_baud
                self.state = WAIT_HEAD
            return
        last = bool(frag & 0x80000000)
        self.upload_received += len(d) - 4
        if last:
            # the last fragment is padded: only the file size is meaningful
            log("Upload end: '{}' fragment {} received {} (announced {})".format(
                self.upload_name, frag & 0x7FFFFFFF, self.upload_received, self.upload_size))
            if self.follow_upload_baud:
                self.ser.baudrate = self.command_baud
                self.state = WAIT_HEAD
            # the board needs some time to leave its upload mode
            time.sleep(0.6)
            log("Upload saved: send exception frame (0x03) code 2")
            self.ser.write(encode(BOARD_TYPE_EXCEPTION, bytes([2])))
        elif (frag & 0x7FFFFFFF) % 50 == 0:
            log("Fragment {} ({} bytes so far)".format(frag, self.upload_received))

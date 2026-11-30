# Module client

## Summary

A module client is a class that represent a client, it handle commands from outside to the ESP3D, and handle commands from ESP3D to outside.

WebDav, FTP ,SSDP , MDNS are not module client, they are modules that handle in/out data differently.

The main clients are : Serial, USB Serial, Telnet, WebSocket are kind of full duplex, the http client is a half duplex client for everything but ESP3D commands, in that case it is a full duplex client.

## General description of data flow

The module client fill a buffer char by char until char `\n` or `r` is found or buffer is full,  the data come from outside, serial port, usb port, telnet, websocket.
The catch of the commands is done by specific library, and the library inform the module client that a command is received, the module client will then dispatch the command to the ESP3D.

To do that the module client will add some context data to the command, the context data is the client type, the authentication level, the origin of the command, the target of the command, the size of the data, and the data itself. It is called a message.

there 3 cases: 

* If a command is not recognized as ESP3D command  and origin is not the printer/cnc the message will be transfered to the communication module client with the printer/cnc.

* If the command is recognized as ESP3D command what ever the origin, the message will be transfered to the ESP3D, and the message will change the origin as the target to answer the command.

* If a command is not recognized as ESP3D command and origin is the printer/cnc the message will be dispatched all clients.

The messages are stored in a FIFO which can be accessed from different thread on the ESP32 when it is done by differents functions on ESP8266 sequentially.

Note: Each message is a unique object, it is not possible to send the same message twice, in case of multiple client the message will be duplicated.

Note 2: message are dynamicaly allocated in memory, which means that when dispatch is done or failed the message must be freed to avoid any memory leak.

## Serial

Serial is a full duplex client, it is the default output client for printer/cnc. It use the native Serial library of the ESP32 and ESP8266.
### Output -> ESP3D
The Serial API allow to hook a function to be called when some data is received.
 `Serials[_serialIndex]->onReceive(receiveSerialCb);`

 When called the function read the data char by char until char `\n` or `r` is found or buffer is full, if it is the case the data is packaged as message and dispatched to the FIFO list by the flush function.

 The FIFO list is accessed from different thread/function on the ESP32,  it is done by differents functions sequentially on ESP8266 .

 The handle function is the one that will dispatch the message to the defined target.

### ESP3D -> Output

When dispatched the message is packaged and sent to the targeted output client. It is delivered to client module by the function `dispatch(ESP3DMessage *message)`.

The message data will be delivered to the client module by the function `writeBytes(const uint8_t *buffer, size_t size)` and using the available function `availableForWrite()` to know how many data can be sent will dispatch the data to Serial.

## USB Serial

USB Serial is a full duplex client, it is optional output client for ESP32 S2/S3 only. It use the esp32-usb-serial library.
The Library has 2 intialization functions: `usb_serial_init()` and `usb_serial_create_task()` which handle usb events.
if no need to handle usb events just call `usb_serial_init()` and do not call `usb_serial_create_task()`.
Additionaly USB Serial client has a dedicated task that check if there is any supported USB Serial device connected, it try all drivers one by one until it find one that match the supported ones.
If device is found it willhook a usb event function and a onreceive function to handle data.

## USB CDC (native USB device)

USB CDC is a full duplex user client (like telnet or websocket), it is not an output client: the printer/cnc stays on the serial port (UART0) or on USB host ([ESP950]).
It is for boards without USB-UART chip, where the ESP32 USB connector is the native USB (ESP32 S2/S3/C3/C6), the PC connects to ESP3D through this port.

It needs `USB_CDC_CLIENT_FEATURE` and `ARDUINO_USB_CDC_ON_BOOT=1`, and is not compatible with `USB_SERIAL_FEATURE` (same USB controller).
With `ARDUINO_USB_CDC_ON_BOOT=1`, `Serial` is the native USB and UART0 is `Serial0`, ESP3D uses `Serial0` for the printer.
Available environments in platformio.ini: `wemos_s2_mini` (TinyUSB, `ARDUINO_USB_MODE=0`) and `esp32_s3_touch_lcd147` (USB-Serial-JTAG, `ARDUINO_USB_MODE=1`).

### PC -> ESP3D

The handle function polls the port, fills the buffer until `\n` is found, buffer is full or no data comes for 1.5 s, then the message is dispatched to the output client (or processed if it is an ESP3D command). Realtime commands are sent immediately.
Authentication works like serial client: `pwd=` with `ESP_SECURE_SERIAL`, and authentication is reset when the PC disconnects.

### ESP3D -> PC

Data are sent using `availableForWrite()` with a short timeout, if no PC reads the port the data are dropped instead of blocking ESP3D.
Printer/cnc responses are sent to the PC only when the port is opened by the PC.

### Settings, commands and log

* `[ESP935]<ENABLE/DISABLE/CLOSE>` enable / disable (at next boot) / stop the client, `service/usb_cdc` setting in [ESP400], `USB_CDC_active` in esp3dcnf.ini
* `LOG_OUTPUT_USB_CDC` sends the log to the same port, a warning is displayed at build time if the client is also enabled because log and responses are mixed
* `LOG_USB_CDC_WAIT_MS` wait up to x ms at boot for the PC to open the port, to get the first log lines

## Authentication of user clients

With `AUTHENTICATION_FEATURE`, the user clients (telnet, websocket data, bluetooth, USB CDC, serial bridge) start as `guest` at each connection. A guest client can only send ESP3D commands: G-code, free text and realtime commands are refused with an error, and the printer/cnc output is not sent to it, until it authenticates with `pwd=` on an ESP3D command (`[ESP500] pwd=<password>` is the recommended one).
USB CDC and serial bridge are locked only if the serial security setting (`ESP_SECURE_SERIAL`) is enabled. The serial / USB host link to the printer/cnc is not concerned.
Only one client of each type is connected at a time, a second one is refused.
See [authentication](authentication.md) for details.

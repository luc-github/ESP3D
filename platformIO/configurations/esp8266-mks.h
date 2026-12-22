// Configuration of env:esp8266-mks (platformio.ini)
// Only the options that differ from esp3d/configuration.h, applied by
// platformIO/extra_script.py:
//   #define KEY        enable a feature
//   #define KEY value  set a value
//   #undef KEY         disable a feature

// MKS serial protocol (MKS WiFi module, MKS boards and TFT)
#define COMMUNICATION_PROTOCOL MKS_SERIAL

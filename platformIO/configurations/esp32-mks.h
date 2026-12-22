// Configuration of env:esp32-mks (platformio.ini)
// Only the options that differ from esp3d/configuration.h, applied by
// platformIO/extra_script.py:
//   #define KEY        enable a feature
//   #define KEY value  set a value
//   #undef KEY         disable a feature

// MKS serial protocol
#define COMMUNICATION_PROTOCOL MKS_SERIAL

// MKS flag pins: ESP output (MKS module IO0, default 0) and board ready input
// (MKS module IO4, default 4)
#define ESP3D_MKS_ESP_FLAG_PIN 32
#define ESP3D_MKS_BOARD_FLAG_PIN 33

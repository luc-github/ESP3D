/*
  printer_link_service.h - Exclusive printer serial link ownership
*/
#pragma once

#include "../../include/esp3d_config.h"
#include <stddef.h>

using PrinterLinkRxHandler = void (*)(const uint8_t *data, size_t size, void *context);

class PrinterLinkService final {
 public:
  bool acquire(const char *owner, PrinterLinkRxHandler handler = nullptr,
               void *context = nullptr);
  bool release(const char *owner);
  bool captured() const { return _captured; }
  const char *owner() const { return _owner.c_str(); }
  bool consumeRx(const uint8_t *data, size_t size);

 private:
  volatile bool _captured = false;
  String _ownerKey;
  String _owner;
  PrinterLinkRxHandler _handler = nullptr;
  void *_context = nullptr;
};

extern PrinterLinkService printer_link_service;

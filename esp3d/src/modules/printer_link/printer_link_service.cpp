/*
  printer_link_service.cpp - Exclusive printer serial link ownership
*/
#include "printer_link_service.h"

PrinterLinkService printer_link_service;

bool PrinterLinkService::acquire(const char *owner, PrinterLinkRxHandler handler,
                                void *context) {
  if (!owner || !owner[0] || _captured) return false;

  _ownerKey = owner;
  _owner = owner;
  _owner.trim();
  _owner.replace(":", "_");
  _owner.replace("\r", "_");
  _owner.replace("\n", "_");
  if (!_owner.length()) {
    _ownerKey = "";
    return false;
  }

  _handler = handler;
  _context = context;
  _captured = true;
  return true;
}

bool PrinterLinkService::release(const char *owner) {
  if (!_captured || !owner || _ownerKey != owner) return false;

  _captured = false;
  _handler = nullptr;
  _context = nullptr;
  _ownerKey = "";
  _owner = "";
  return true;
}

bool PrinterLinkService::consumeRx(const uint8_t *data, size_t size) {
  if (!_captured) return false;
  if (_handler && data && size) _handler(data, size, _context);
  return true;
}

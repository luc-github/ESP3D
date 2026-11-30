/*
  esp3d_version.h - ESP3D version file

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

#ifndef _VERSION_ESP3D_H
#define _VERSION_ESP3D_H

// version and sources location
#define FW_VERSION_NUMBER "3.1.4"
// log is development only: show it in version to avoid deploying it
// (configuration.h is included before this file by esp3d_config.h)
#if defined(ESP_LOG_FEATURE)
#define FW_VERSION FW_VERSION_NUMBER "-DEBUG"
#else
#define FW_VERSION FW_VERSION_NUMBER
#endif  // ESP_LOG_FEATURE
#define REPOSITORY "https://github.com/luc-github/ESP3D/tree/3.0"

#endif  //_VERSION_ESP3D_H

[English](README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | **简体中文** | [繁體中文](README.zh-tw.md)

# ESP3D 3.X ![ESP3D](https://img.shields.io/badge/dynamic/json?label=ESP3D&query=$.version&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
<img src="https://github.com/luc-github/ESP3D/blob/3.X/images/Screen/logo2.png">

适用于 ESP8266/ESP8285 和 ESP32（原版、pico、S2、S3、C3、C6）的固件，用于 3D 打印机、沙画桌和 CNC。

要编译 ESP3D，您需要根据自己的需求编辑 configuration.h。
您也可以使用 [![Development  Version](https://img.shields.io/badge/ESP3D-Configurator-red?style=for-the-badge&logo=preact)](https://luc-github.github.io/) 生成该文件，这会大大简化此步骤，
或点击这里：<https://luc-github.github.io/>

ESP3D 3.X 使用 [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)，但它是根据您的系统及其固件构建的：[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=WebUI%20Packages)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X/dist/)。

因此您需要使用正确的版本：[ESP3D-Configurator](https://luc-github.github.io/) 也可以帮助您下载符合需求的版本。

![Development](https://img.shields.io/badge/dynamic/json?label=Development&query=$.devt&color=green&style=plastic&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)
![GitHub last commit (branch)](https://img.shields.io/github/last-commit/luc-github/ESP3D/3.X?style=plastic)
[![github-ci](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml/badge.svg?branch=3.X)](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml)

文档和安装说明请访问 [esp3d.io](https://esp3d.io/zh-cn/esp3d/version-3x/)。

## 从源代码构建

克隆仓库及其子模块（内置备用页面）：

```bash
git clone --recursive https://github.com/luc-github/ESP3D.git
# 或者，在已有的克隆中：
git submodule update --init
```

小型内置备用页面（当文件系统中没有 `index.html` 时，或使用 `/?forcefallback=yes` 时提供）位于
`embedded/` 处的
[`ESP3D-Embedded-WebPage`](https://github.com/luc-github/ESP3D-Embedded-WebPage)
子模块中。其 `esp3d` 目标会转换为
`esp3d/src/modules/http/embedded.h` 和 `favicon.h`，这两个文件已提交到 ESP3D，
因此使用 Arduino IDE / arduino-cli 的构建以及没有 Node.js 的构建都可以直接进行。

- **重新构建内置页面的前提条件：** PATH 中有 Node.js **v24.23.0** 和 npm
  **12.2.3**（`build_variants.py --docker` 镜像中已包含）。
- **自动：** PlatformIO（`platformIO/extra_script.py`）和
  `tools/build_variants/build_variants.py` 会在每次构建时检查子模块的源文件，
  仅在其发生更改（或头文件缺失）时重新构建页面。如果子模块未初始化，则使用已提交的头文件。
- **手动：**

  ```bash
  python tools/build_embedded.py          # 仅在 embedded/ 更改时重新构建
  python tools/build_embedded.py --force  # 强制执行 npm ci + webpack 构建
  python tools/build_embedded.py --check  # 如果 embedded.h 不是最新则失败
  ```

- **构建固件：** `pio run -e esp32dev`，或
  `python tools/build_variants/build_variants.py --docker --tag light`（参见
  [tools/build_variants/README.md](tools/build_variants/README.md)，英文）。

> [!WARNING]
>### 免责声明
> 本软件按“原样”提供，不附带任何形式的明示或默示保证，包括但不限于对适销性、特定用途适用性和非侵权的保证。在任何情况下，无论是在合同、侵权或其他诉讼中，作者或版权持有人均不对因本软件、使用本软件或与本软件相关的其他行为而产生的任何索赔、损害或其他责任负责。
> 在使用本软件及其组件之前，请务必仔细阅读并理解本免责声明。如果您不同意本免责声明的任何部分，请不要使用本软件。

# SSDP 发现工具
   * Windows / Linux / OSX：
       - NetNeighbor：<https://github.com/luc-github/NetNeighbor/>
       ![image](images/overview-hero.png)
   
   * Android：
       - SSDP/UPnP Scanner：<https://play.google.com/store/apps/details?id=com.vgc.ssdpscan>

## 赞助商
<div align="center">
   <div style="display:flex; flex-wrap:wrap; gap:20px; justify-content:center; margin-bottom:20px">
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-0.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-0.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-1.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-1.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-2.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-2.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-3.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-3.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-4.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-4.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-5.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-5.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-6.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-6.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-7.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-7.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-8.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-8.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/diamond-9.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/diamond-9.svg" style="max-width:400px; width:auto; height:auto"></a>
   </div>
   <div style="display:flex; flex-wrap:wrap; gap:20px; justify-content:center; margin-bottom:20px">
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-0.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-0.svg?v=1" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-1.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-1.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-2.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-2.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-3.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-3.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-4.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-4.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-5.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-5.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-6.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-6.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-7.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-7.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-8.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-8.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/platinum-9.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/platinum-9.svg" style="max-width:400px; width:auto; height:auto"></a>
   </div>
   <div style="display:flex; flex-wrap:wrap; gap:20px; justify-content:center; margin-bottom:20px">
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-0.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-0.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-1.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-1.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-2.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-2.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-3.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-3.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-4.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-4.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-5.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-5.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-6.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-6.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-7.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-7.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-8.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-8.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/gold-9.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/gold-9.svg" style="max-width:400px; width:auto; height:auto"></a>
   </div>
   <div style="display:flex; flex-wrap:wrap; gap:20px; justify-content:center; margin-bottom:20px">
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-0.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-0.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-1.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-1.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-2.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-2.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-3.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-3.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-4.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-4.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-5.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-5.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-6.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-6.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-7.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-7.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-8.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-8.svg" style="max-width:400px; width:auto; height:auto"></a>
       <a href="https://luc-github.github.io/sponsors/esp3d/silver-9.html" target="_blank" rel="noopener noreferrer"><img src="https://luc-github.github.io/sponsors/esp3d/silver-9.svg" style="max-width:400px; width:auto; height:auto"></a>
   </div>
   支持 ESP3D 的开发 - <a href="https://esp3d.io/zh-cn/sponsoring/" target="_blank" rel="noopener noreferrer">成为赞助商</a>

</div>

<center><a href="https://esp3d.io/donate/?project=ESP3D"><img src="https://raw.githubusercontent.com/luc-github/luc-github/main/btn_donate.png"/></a></center>

# 交流

请使用 Discord：[![discord](https://img.shields.io/discord/752822148795596940?color=blue&label=discord&logo=discord)](https://discord.gg/Z4ujTwE)

# 致谢：内置代码 / 参考代码

- FTP 服务器来自 Jean-Michel Gallego https://github.com/gallegojm/Arduino-Ftp-Server
- WebDav 服务器来自 David Gauchard https://github.com/d-a-v/ESPWebDAV
- MKS 支持来自 https://github.com/makerbase-mks/MKS-WIFI
- Pushover 支持来自 https://github.com/ArduinoHannover/Pushover
- 电子邮件支持来自 https://github.com/CosmicBoris/ESP8266SMTP 和 https://www.electronicshub.org/send-an-email-using-esp8266/
- Telegram 支持来自 https://medium.com/@xabaras/sending-a-message-to-a-telegram-channel-the-easy-way-eb0a0b32968
- HomeAssistant 支持来自 https://developers.home-assistant.io/docs/api/rest/

# 致谢：库

- WebSockets 来自 Markus Sattler https://github.com/Links2004/arduinoWebSockets
- BMx280MI 来自 Gregor Christandl https://bitbucket.org/christandlg/bmx280mi
- DHT 传感器来自 beegee_tokyo http://desire.giesecke.tk/index.php/2018/01/30/esp32-dht11/
- ESP32SSDP 来自 luc-github https://github.com/luc-github/ESP32SSDP
- EspLuaEngine 来自 luc-github https://github.com/luc-github/EspLuaEngine ，灵感来自 François Dugast 的 ESP8266-Arduino-Lua https://github.com/fdu/ESP8266-Arduino-Lua
- esp32-usb-serial 来自 luc-github https://github.com/luc-github/esp32-usb-serial ，基于 Espressif 的 USB 主机组件
- 用于 SSD1306 显示屏的 ESP8266 和 ESP32 OLED 驱动来自 Daniel Eichhorn, Fabrice Weinberg https://github.com/ThingPulse/esp8266-oled-ssd1306
- LVGL 来自 LVGL Kft https://github.com/lvgl/lvgl
- SdFat 来自 Bill Greiman https://github.com/greiman/SdFat
- TFT_eSPI 来自 Bodmer https://github.com/Bodmer/TFT_eSPI
- ESP8266 核心来自 https://github.com/esp8266/Arduino
- ESP32 核心来自 https://github.com/espressif/arduino-esp32

## 贡献者 ✨

感谢所有这些出色的人：请参阅[贡献者列表](README.md#contributors-)。

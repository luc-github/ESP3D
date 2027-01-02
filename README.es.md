[English](README.md) | [Français](README.fr.md) | **Español** | [Italiano](README.it.md) | [Deutsch](README.de.md) | [简体中文](README.zh-cn.md) | [繁體中文](README.zh-tw.md)

# ESP3D 3.X ![ESP3D](https://img.shields.io/badge/dynamic/json?label=ESP3D&query=$.version&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
<img src="https://github.com/luc-github/ESP3D/blob/3.X/images/Screen/logo2.png">

Firmware para ESP8266/ESP8285 y ESP32 (original, pico, S2, S3, C3, C6), utilizado con impresoras 3D, mesas de arena y CNC.

Para compilar ESP3D, debe modificar el archivo configuration.h según sus necesidades.
También puede generarlo con [![Development  Version](https://img.shields.io/badge/ESP3D-Configurator-red?style=for-the-badge&logo=preact)](https://luc-github.github.io/), que simplifica mucho este paso,
o haciendo clic aquí: https://luc-github.github.io/

ESP3D 3.X utiliza [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X), pero la interfaz se compila según su sistema y el firmware de este: [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=WebUI%20Packages)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X/dist/).

Por lo tanto, debe utilizar la versión correcta: el [ESP3D-Configurator](https://luc-github.github.io/) también puede ayudarle a descargar la que corresponde a sus necesidades.

![Development](https://img.shields.io/badge/dynamic/json?label=Development&query=$.devt&color=green&style=plastic&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)
![GitHub last commit (branch)](https://img.shields.io/github/last-commit/luc-github/ESP3D/3.X?style=plastic)
[![github-ci](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml/badge.svg?branch=3.X)](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml)


Consulte [esp3d.io](https://esp3d.io/es/esp3d/version-3x/) para la documentación y la instalación.

## Compilar desde el código fuente

Clone el repositorio con su submódulo (la página de respaldo integrada):

```bash
git clone --recursive https://github.com/luc-github/ESP3D.git
# o, en un clon existente:
git submodule update --init
```

La pequeña página de respaldo integrada (que se sirve cuando no hay ningún `index.html` en el
sistema de archivos, o con `/?forcefallback=yes`) se encuentra en el submódulo
[`ESP3D-Embedded-WebPage`](https://github.com/luc-github/ESP3D-Embedded-WebPage),
en `embedded/`. Su destino `esp3d` se convierte en
`esp3d/src/modules/http/embedded.h` y `favicon.h`, que están incluidos en el repositorio de
ESP3D para que las compilaciones con Arduino IDE / arduino-cli y las compilaciones sin Node.js
funcionen directamente.

- **Requisito previo para recompilar la página integrada:** Node.js **v24.23.0** y npm
  **12.2.3** en el PATH (ya incluidos en la imagen de
  `build_variants.py --docker`).
- **Automático:** PlatformIO (`platformIO/extra_script.py`) y
  `tools/build_variants/build_variants.py` comprueban el código fuente del submódulo en cada
  compilación y solo recompilan la página cuando ha cambiado (o cuando faltan los archivos
  de cabecera). Si el submódulo no está inicializado, se utilizan los archivos de cabecera del repositorio.
- **Manual:**

  ```bash
  python tools/build_embedded.py          # recompila solo si embedded/ ha cambiado
  python tools/build_embedded.py --force  # fuerza npm ci + la compilación de webpack
  python tools/build_embedded.py --check  # falla si embedded.h no está actualizado
  ```

- **Compilación del firmware:** `pio run -e esp32dev`, o
  `python tools/build_variants/build_variants.py --docker --tag light` (consulte
  [tools/build_variants/README.md](tools/build_variants/README.md), en inglés).

> [!WARNING]
>### Descargo de responsabilidad
> El software se proporciona «tal cual», sin garantía de ningún tipo, expresa o implícita, incluidas, entre otras, las garantías de comerciabilidad, idoneidad para un propósito particular y no infracción. En ningún caso los autores o los titulares de los derechos de autor serán responsables de ninguna reclamación, daño u otra responsabilidad, ya sea en una acción contractual, extracontractual o de otro tipo, que surja del software, de su uso o de otras operaciones con el software, o que esté relacionada con ellos.
> Es esencial que lea atentamente y comprenda este descargo de responsabilidad antes de utilizar este software y sus componentes. Si no está de acuerdo con alguna parte de este descargo de responsabilidad, no utilice el software.

# Herramientas de detección SSDP
   * Windows / Linux / OSX:
       - NetNeighbor : https://github.com/luc-github/NetNeighbor/
       ![image](images/overview-hero.png)
   
   * Android :
       - SSDP/UPnP Scanner : https://play.google.com/store/apps/details?id=com.vgc.ssdpscan
       

## Patrocinadores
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
   Apoye el desarrollo de ESP3D - <a href="https://esp3d.io/es/sponsoring/" target="_blank" rel="noopener noreferrer">Conviértase en patrocinador</a>

</div>     

     

<center><a href="https://esp3d.io/donate/?project=ESP3D"><img src="https://raw.githubusercontent.com/luc-github/luc-github/main/btn_donate.png"/></a></center>

# Chat

Utilice Discord: [![discord](https://img.shields.io/discord/752822148795596940?color=blue&label=discord&logo=discord)](https://discord.gg/Z4ujTwE)

# Créditos: código integrado / código de inspiración

- El servidor FTP proviene de Jean-Michel Gallego https://github.com/gallegojm/Arduino-Ftp-Server
- El servidor WebDav proviene de David Gauchard https://github.com/d-a-v/ESPWebDAV
- La compatibilidad con MKS proviene de https://github.com/makerbase-mks/MKS-WIFI
- La compatibilidad con Pushover proviene de https://github.com/ArduinoHannover/Pushover
- La compatibilidad con el correo electrónico proviene de https://github.com/CosmicBoris/ESP8266SMTP y https://www.electronicshub.org/send-an-email-using-esp8266/
- La compatibilidad con Telegram proviene de https://medium.com/@xabaras/sending-a-message-to-a-telegram-channel-the-easy-way-eb0a0b32968
- La compatibilidad con HomeAssistant proviene de https://developers.home-assistant.io/docs/api/rest/

# Créditos: bibliotecas

- WebSockets proviene de Markus Sattler https://github.com/Links2004/arduinoWebSockets
- BMx280MI proviene de Gregor Christandl https://bitbucket.org/christandlg/bmx280mi
- La biblioteca de los sensores DHT proviene de beegee_tokyo http://desire.giesecke.tk/index.php/2018/01/30/esp32-dht11/
- ESP32SSDP proviene de luc-github https://github.com/luc-github/ESP32SSDP
- EspLuaEngine proviene de luc-github https://github.com/luc-github/EspLuaEngine , inspirado en ESP8266-Arduino-Lua de François Dugast https://github.com/fdu/ESP8266-Arduino-Lua
- esp32-usb-serial proviene de luc-github https://github.com/luc-github/esp32-usb-serial , basado en los componentes USB host de Espressif
- El controlador OLED para ESP8266 y ESP32 con pantalla SSD1306 proviene de Daniel Eichhorn, Fabrice Weinberg https://github.com/ThingPulse/esp8266-oled-ssd1306
- LVGL proviene de LVGL Kft https://github.com/lvgl/lvgl
- SdFat proviene de Bill Greiman https://github.com/greiman/SdFat
- TFT_eSPI proviene de Bodmer https://github.com/Bodmer/TFT_eSPI
- El core ESP8266 proviene de https://github.com/esp8266/Arduino
- El core ESP32 proviene de https://github.com/espressif/arduino-esp32


## Colaboradores ✨

Gracias a todas estas personas maravillosas: consulte la [lista de colaboradores](README.md#contributors-).

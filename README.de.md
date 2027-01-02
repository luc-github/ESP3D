[English](README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | **Deutsch** | [简体中文](README.zh-cn.md) | [繁體中文](README.zh-tw.md)

# ESP3D 3.X ![ESP3D](https://img.shields.io/badge/dynamic/json?label=ESP3D&query=$.version&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
<img src="https://github.com/luc-github/ESP3D/blob/3.X/images/Screen/logo2.png">

Firmware für ESP8266/ESP8285 und ESP32 (original, pico, S2, S3, C3, C6) für 3D-Drucker, Sandtische und CNC-Maschinen.

Um ESP3D zu kompilieren, müssen Sie die Datei configuration.h an Ihre Bedürfnisse anpassen.
Sie können sie auch mit dem [![Development  Version](https://img.shields.io/badge/ESP3D-Configurator-red?style=for-the-badge&logo=preact)](https://luc-github.github.io/) erzeugen, der diesen Schritt stark vereinfacht,
oder hier klicken: https://luc-github.github.io/

ESP3D 3.X verwendet [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X), die Weboberfläche wird jedoch passend zu Ihrem System und dessen Firmware erstellt: [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=WebUI%20Packages)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X/dist/).

Sie müssen also die richtige Version verwenden: Der [ESP3D-Configurator](https://luc-github.github.io/) hilft Ihnen auch dabei, die für Ihre Bedürfnisse passende Version herunterzuladen.

![Development](https://img.shields.io/badge/dynamic/json?label=Development&query=$.devt&color=green&style=plastic&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)
![GitHub last commit (branch)](https://img.shields.io/github/last-commit/luc-github/ESP3D/3.X?style=plastic)
[![github-ci](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml/badge.svg?branch=3.X)](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml)


Dokumentation und Installationsanleitung finden Sie auf [esp3d.io](https://esp3d.io/de/esp3d/version-3x/).

## Aus dem Quellcode kompilieren

Klonen Sie das Repository mit seinem Submodul (der eingebetteten Ersatzseite):

```bash
git clone --recursive https://github.com/luc-github/ESP3D.git
# oder, in einem bestehenden Klon:
git submodule update --init
```

Die kleine eingebettete Ersatzseite (ausgeliefert, wenn im Dateisystem keine
`index.html` vorhanden ist, oder mit `/?forcefallback=yes`) befindet sich im Submodul
[`ESP3D-Embedded-WebPage`](https://github.com/luc-github/ESP3D-Embedded-WebPage)
unter `embedded/`. Ihr Ziel `esp3d` wird in
`esp3d/src/modules/http/embedded.h` und `favicon.h` umgewandelt, die im Repository von
ESP3D enthalten sind, damit Kompilierungen mit Arduino IDE / arduino-cli und solche ohne
Node.js sofort funktionieren.

- **Voraussetzung zum Neuerstellen der eingebetteten Seite:** Node.js **v24.23.0** und npm
  **12.2.3** im PATH (bereits im Image von
  `build_variants.py --docker` enthalten).
- **Automatisch:** PlatformIO (`platformIO/extra_script.py`) und
  `tools/build_variants/build_variants.py` prüfen bei jeder Kompilierung die Quellen des
  Submoduls und erstellen die Seite nur neu, wenn sie sich geändert haben (oder wenn die
  Header-Dateien fehlen). Ist das Submodul nicht initialisiert, werden die Header-Dateien aus dem Repository verwendet.
- **Manuell:**

  ```bash
  python tools/build_embedded.py          # nur neu erstellen, wenn sich embedded/ geändert hat
  python tools/build_embedded.py --force  # npm ci + webpack-Build erzwingen
  python tools/build_embedded.py --check  # schlägt fehl, wenn embedded.h veraltet ist
  ```

- **Kompilieren der Firmware:** `pio run -e esp32dev` oder
  `python tools/build_variants/build_variants.py --docker --tag light` (siehe
  [tools/build_variants/README.md](tools/build_variants/README.md), auf Englisch).

> [!WARNING]
>### Haftungsausschluss
> Die Software wird „wie besehen“ bereitgestellt, ohne jegliche ausdrückliche oder stillschweigende Gewährleistung, einschließlich, aber nicht beschränkt auf die Gewährleistung der Marktgängigkeit, der Eignung für einen bestimmten Zweck und der Nichtverletzung von Rechten Dritter. In keinem Fall haften die Autoren oder Urheberrechtsinhaber für Ansprüche, Schäden oder sonstige Haftung, sei es aus Vertrag, unerlaubter Handlung oder anderweitig, die sich aus der Software, ihrer Nutzung oder dem sonstigen Umgang mit der Software ergeben oder damit in Zusammenhang stehen.
> Es ist unerlässlich, dass Sie diesen Haftungsausschluss sorgfältig lesen und verstehen, bevor Sie diese Software und ihre Komponenten verwenden. Wenn Sie mit einem Teil dieses Haftungsausschlusses nicht einverstanden sind, verwenden Sie die Software bitte nicht.

# SSDP-Erkennungswerkzeuge
   * Windows / Linux / OSX:
       - NetNeighbor : https://github.com/luc-github/NetNeighbor/
       ![image](images/overview-hero.png)
   
   * Android :
       - SSDP/UPnP Scanner : https://play.google.com/store/apps/details?id=com.vgc.ssdpscan
       

## Sponsoren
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
   Unterstützen Sie die Entwicklung von ESP3D - <a href="https://esp3d.io/de/sponsoring/" target="_blank" rel="noopener noreferrer">Sponsor werden</a>

</div>     

     

<center><a href="https://esp3d.io/donate/?project=ESP3D"><img src="https://raw.githubusercontent.com/luc-github/luc-github/main/btn_donate.png"/></a></center>

# Chat

Bitte nutzen Sie Discord: [![discord](https://img.shields.io/discord/752822148795596940?color=blue&label=discord&logo=discord)](https://discord.gg/Z4ujTwE)

# Danksagungen: eingebetteter Code / Code als Inspiration

- Der FTP-Server stammt von Jean-Michel Gallego https://github.com/gallegojm/Arduino-Ftp-Server
- Der WebDav-Server stammt von David Gauchard https://github.com/d-a-v/ESPWebDAV
- Die Unterstützung für MKS stammt von https://github.com/makerbase-mks/MKS-WIFI
- Die Unterstützung für Pushover stammt von https://github.com/ArduinoHannover/Pushover
- Die Unterstützung für E-Mail stammt von https://github.com/CosmicBoris/ESP8266SMTP und https://www.electronicshub.org/send-an-email-using-esp8266/
- Die Unterstützung für Telegram stammt von https://medium.com/@xabaras/sending-a-message-to-a-telegram-channel-the-easy-way-eb0a0b32968
- Die Unterstützung für HomeAssistant stammt von https://developers.home-assistant.io/docs/api/rest/

# Danksagungen: Bibliotheken

- WebSockets stammt von Markus Sattler https://github.com/Links2004/arduinoWebSockets
- BMx280MI stammt von Gregor Christandl https://bitbucket.org/christandlg/bmx280mi
- Die Bibliothek für DHT-Sensoren stammt von beegee_tokyo http://desire.giesecke.tk/index.php/2018/01/30/esp32-dht11/
- ESP32SSDP stammt von luc-github https://github.com/luc-github/ESP32SSDP
- EspLuaEngine stammt von luc-github https://github.com/luc-github/EspLuaEngine , inspiriert von ESP8266-Arduino-Lua von François Dugast https://github.com/fdu/ESP8266-Arduino-Lua
- esp32-usb-serial stammt von luc-github https://github.com/luc-github/esp32-usb-serial , basierend auf den USB-Host-Komponenten von Espressif
- Der OLED-Treiber für ESP8266 und ESP32 mit SSD1306-Display stammt von Daniel Eichhorn, Fabrice Weinberg https://github.com/ThingPulse/esp8266-oled-ssd1306
- LVGL stammt von LVGL Kft https://github.com/lvgl/lvgl
- SdFat stammt von Bill Greiman https://github.com/greiman/SdFat
- TFT_eSPI stammt von Bodmer https://github.com/Bodmer/TFT_eSPI
- Der ESP8266-Core stammt von https://github.com/esp8266/Arduino
- Der ESP32-Core stammt von https://github.com/espressif/arduino-esp32


## Mitwirkende ✨

Vielen Dank an all diese großartigen Menschen: siehe die [Liste der Mitwirkenden](README.md#contributors-).

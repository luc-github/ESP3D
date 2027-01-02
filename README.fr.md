[English](README.md) | **Français** | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [简体中文](README.zh-cn.md) | [繁體中文](README.zh-tw.md)

# ESP3D 3.X ![ESP3D](https://img.shields.io/badge/dynamic/json?label=ESP3D&query=$.version&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
<img src="https://github.com/luc-github/ESP3D/blob/3.X/images/Screen/logo2.png">

Firmware pour ESP8266/ESP8285 et ESP32 (original, pico, S2, S3, C3, C6), utilisé avec les imprimantes 3D, les tables à sable et les CNC.

Pour compiler ESP3D, vous devez modifier le fichier configuration.h selon vos besoins.
Vous pouvez aussi le générer avec [![Development  Version](https://img.shields.io/badge/ESP3D-Configurator-red?style=for-the-badge&logo=preact)](https://luc-github.github.io/), qui simplifie beaucoup cette étape,
ou en cliquant ici : https://luc-github.github.io/

ESP3D 3.X utilise [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X), mais l'interface est compilée selon votre système et son firmware : [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=WebUI%20Packages)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X/dist/).

Vous devez donc utiliser la bonne version : l'[ESP3D-Configurator](https://luc-github.github.io/) peut aussi vous aider à télécharger celle qui correspond à vos besoins.

![Development](https://img.shields.io/badge/dynamic/json?label=Development&query=$.devt&color=green&style=plastic&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)
![GitHub last commit (branch)](https://img.shields.io/github/last-commit/luc-github/ESP3D/3.X?style=plastic)
[![github-ci](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml/badge.svg?branch=3.X)](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml)

Consultez [esp3d.io](https://esp3d.io/fr/esp3d/version-3x/) pour la documentation et l'installation.

## Compiler depuis les sources

Clonez le dépôt avec son sous-module (la page de secours intégrée) :

```bash
git clone --recursive https://github.com/luc-github/ESP3D.git
# ou, dans un clone existant :
git submodule update --init
```

La petite page de secours intégrée (servie lorsqu'aucun `index.html` n'est présent dans le
système de fichiers, ou avec `/?forcefallback=yes`) se trouve dans le sous-module
[`ESP3D-Embedded-WebPage`](https://github.com/luc-github/ESP3D-Embedded-WebPage),
dans `embedded/`. Sa cible `esp3d` est convertie en
`esp3d/src/modules/http/embedded.h` et `favicon.h`, qui sont commités dans
ESP3D afin que les compilations avec Arduino IDE / arduino-cli et celles sans Node.js
fonctionnent directement.

- **Prérequis pour recompiler la page intégrée :** Node.js **v24.23.0** et npm
  **12.2.3** dans le PATH (déjà inclus dans l'image de
  `build_variants.py --docker`).
- **Automatique :** PlatformIO (`platformIO/extra_script.py`) et
  `tools/build_variants/build_variants.py` vérifient les sources du sous-module à chaque
  compilation et ne recompilent la page que si elles ont changé (ou si les fichiers d'en-tête
  sont absents). Si le sous-module n'est pas initialisé, les fichiers d'en-tête commités sont utilisés.
- **Manuel :**

  ```bash
  python tools/build_embedded.py          # recompile seulement si embedded/ a changé
  python tools/build_embedded.py --force  # force npm ci + la compilation webpack
  python tools/build_embedded.py --check  # échoue si embedded.h n'est pas à jour
  ```

- **Compilation du firmware :** `pio run -e esp32dev`, ou
  `python tools/build_variants/build_variants.py --docker --tag light` (voir
  [tools/build_variants/README.md](tools/build_variants/README.md), en anglais).

> [!WARNING]
>### Avertissement
> Le logiciel est fourni « en l'état », sans aucune garantie d'aucune sorte, expresse ou implicite, y compris, mais sans s'y limiter, les garanties de qualité marchande, d'adéquation à un usage particulier et d'absence de contrefaçon. En aucun cas les auteurs ou les titulaires du droit d'auteur ne pourront être tenus responsables de toute réclamation, de tout dommage ou de toute autre responsabilité, que ce soit dans le cadre d'une action contractuelle, délictuelle ou autre, découlant du logiciel, de son utilisation ou d'autres opérations avec le logiciel, ou en lien avec ceux-ci.
> Il est essentiel de lire attentivement et de comprendre cet avertissement avant d'utiliser ce logiciel et ses composants. Si vous n'acceptez pas une partie de cet avertissement, veuillez ne pas utiliser le logiciel.

# Outils de découverte SSDP
   * Windows / Linux / OSX :
       - NetNeighbor : https://github.com/luc-github/NetNeighbor/
       ![image](images/overview-hero.png)
   
   * Android :
       - SSDP/UPnP Scanner : https://play.google.com/store/apps/details?id=com.vgc.ssdpscan

## Sponsors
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
   Soutenez le développement d'ESP3D - <a href="https://esp3d.io/fr/sponsoring/" target="_blank" rel="noopener noreferrer">Devenir sponsor</a>

</div>

<center><a href="https://esp3d.io/donate/?project=ESP3D"><img src="https://raw.githubusercontent.com/luc-github/luc-github/main/btn_donate.png"/></a></center>

# Discussion

Utilisez Discord : [![discord](https://img.shields.io/discord/752822148795596940?color=blue&label=discord&logo=discord)](https://discord.gg/Z4ujTwE)

# Crédits : code intégré / code d'inspiration

- Le serveur FTP vient de Jean-Michel Gallego https://github.com/gallegojm/Arduino-Ftp-Server
- Le serveur WebDav vient de David Gauchard https://github.com/d-a-v/ESPWebDAV
- Le support MKS vient de https://github.com/makerbase-mks/MKS-WIFI
- Le support Pushover vient de https://github.com/ArduinoHannover/Pushover
- Le support des e-mails vient de https://github.com/CosmicBoris/ESP8266SMTP et https://www.electronicshub.org/send-an-email-using-esp8266/
- Le support Telegram vient de https://medium.com/@xabaras/sending-a-message-to-a-telegram-channel-the-easy-way-eb0a0b32968
- Le support HomeAssistant vient de https://developers.home-assistant.io/docs/api/rest/

# Crédits : bibliothèques

- WebSockets vient de Markus Sattler https://github.com/Links2004/arduinoWebSockets
- BMx280MI vient de Gregor Christandl https://bitbucket.org/christandlg/bmx280mi
- La bibliothèque des capteurs DHT vient de beegee_tokyo http://desire.giesecke.tk/index.php/2018/01/30/esp32-dht11/
- ESP32SSDP vient de luc-github https://github.com/luc-github/ESP32SSDP
- EspLuaEngine vient de luc-github https://github.com/luc-github/EspLuaEngine , inspiré d'ESP8266-Arduino-Lua de François Dugast https://github.com/fdu/ESP8266-Arduino-Lua
- esp32-usb-serial vient de luc-github https://github.com/luc-github/esp32-usb-serial , basé sur les composants USB hôte d'Espressif
- Le pilote OLED ESP8266 et ESP32 pour écran SSD1306 vient de Daniel Eichhorn, Fabrice Weinberg https://github.com/ThingPulse/esp8266-oled-ssd1306
- LVGL vient de LVGL Kft https://github.com/lvgl/lvgl
- SdFat vient de Bill Greiman https://github.com/greiman/SdFat
- TFT_eSPI vient de Bodmer https://github.com/Bodmer/TFT_eSPI
- Le core ESP8266 vient de https://github.com/esp8266/Arduino
- Le core ESP32 vient de https://github.com/espressif/arduino-esp32

## Contributeurs ✨

Merci à toutes ces personnes formidables : voir la [liste des contributeurs](README.md#contributors-).

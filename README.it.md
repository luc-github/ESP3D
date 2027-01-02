[English](README.md) | [Français](README.fr.md) | [Español](README.es.md) | **Italiano** | [Deutsch](README.de.md) | [简体中文](README.zh-cn.md) | [繁體中文](README.zh-tw.md)

# ESP3D 3.X ![ESP3D](https://img.shields.io/badge/dynamic/json?label=ESP3D&query=$.version&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
<img src="https://github.com/luc-github/ESP3D/blob/3.X/images/Screen/logo2.png">

Firmware per ESP8266/ESP8285 ed ESP32 (original, pico, S2, S3, C3, C6), utilizzato con stampanti 3D, tavoli di sabbia e CNC.

Per compilare ESP3D, è necessario modificare il file configuration.h in base alle proprie esigenze.
È anche possibile generarlo con [![Development  Version](https://img.shields.io/badge/ESP3D-Configurator-red?style=for-the-badge&logo=preact)](https://luc-github.github.io/), che semplifica molto questo passaggio,
oppure facendo clic qui: https://luc-github.github.io/

ESP3D 3.X utilizza [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X), ma l'interfaccia viene compilata in base al proprio sistema e al suo firmware: [![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=WebUI%20Packages)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X/dist/).

È quindi necessario utilizzare la versione corretta: l'[ESP3D-Configurator](https://luc-github.github.io/) può anche aiutare a scaricare quella adatta alle proprie esigenze.

![Development](https://img.shields.io/badge/dynamic/json?label=Development&query=$.devt&color=green&style=plastic&url=https://raw.githubusercontent.com/luc-github/ESP3D/refs/heads/3.X/info.json)
[![Development  Version](https://img.shields.io/badge/Devt-v3.X-yellow?style=plastic&label=ESP3D-WEBUI)](https://github.com/luc-github/ESP3D-WEBUI/tree/3.X)
![GitHub last commit (branch)](https://img.shields.io/github/last-commit/luc-github/ESP3D/3.X?style=plastic)
[![github-ci](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml/badge.svg?branch=3.X)](https://github.com/luc-github/ESP3D/actions/workflows/build-variants.yml)


Consultare [esp3d.io](https://esp3d.io/it/esp3d/version-3x/) per la documentazione e l'installazione.

## Compilare dai sorgenti

Clonare il repository con il suo sottomodulo (la pagina di riserva integrata):

```bash
git clone --recursive https://github.com/luc-github/ESP3D.git
# oppure, in un clone esistente:
git submodule update --init
```

La piccola pagina di riserva integrata (servita quando nel file system non è presente
alcun `index.html`, oppure con `/?forcefallback=yes`) si trova nel sottomodulo
[`ESP3D-Embedded-WebPage`](https://github.com/luc-github/ESP3D-Embedded-WebPage),
in `embedded/`. Il suo target `esp3d` viene convertito in
`esp3d/src/modules/http/embedded.h` e `favicon.h`, che sono inclusi nel repository di
ESP3D affinché le compilazioni con Arduino IDE / arduino-cli e quelle senza Node.js
funzionino subito.

- **Prerequisito per ricompilare la pagina integrata:** Node.js **v24.23.0** e npm
  **12.2.3** nel PATH (già inclusi nell'immagine di
  `build_variants.py --docker`).
- **Automatico:** PlatformIO (`platformIO/extra_script.py`) e
  `tools/build_variants/build_variants.py` controllano i sorgenti del sottomodulo a ogni
  compilazione e ricompilano la pagina solo quando sono cambiati (o quando mancano i file
  di intestazione). Se il sottomodulo non è inizializzato, vengono utilizzati i file di intestazione del repository.
- **Manuale:**

  ```bash
  python tools/build_embedded.py          # ricompila solo se embedded/ è cambiato
  python tools/build_embedded.py --force  # forza npm ci + la compilazione webpack
  python tools/build_embedded.py --check  # fallisce se embedded.h non è aggiornato
  ```

- **Compilazione del firmware:** `pio run -e esp32dev`, oppure
  `python tools/build_variants/build_variants.py --docker --tag light` (vedere
  [tools/build_variants/README.md](tools/build_variants/README.md), in inglese).

> [!WARNING]
>### Esclusione di responsabilità
> Il software viene fornito «così com'è», senza garanzie di alcun tipo, esplicite o implicite, incluse, a titolo esemplificativo ma non esaustivo, le garanzie di commerciabilità, idoneità a uno scopo particolare e non violazione. In nessun caso gli autori o i titolari del copyright saranno responsabili per qualsiasi reclamo, danno o altra responsabilità, sia in un'azione contrattuale, extracontrattuale o di altro tipo, derivante dal software, dal suo utilizzo o da altre operazioni con il software, o in relazione a essi.
> È essenziale leggere attentamente e comprendere questa esclusione di responsabilità prima di utilizzare questo software e i suoi componenti. Se non si è d'accordo con una qualsiasi parte di questa esclusione di responsabilità, non utilizzare il software.

# Strumenti di rilevamento SSDP
   * Windows / Linux / OSX:
       - NetNeighbor : https://github.com/luc-github/NetNeighbor/
       ![image](images/overview-hero.png)
   
   * Android :
       - SSDP/UPnP Scanner : https://play.google.com/store/apps/details?id=com.vgc.ssdpscan
       

## Sponsor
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
   Sostieni lo sviluppo di ESP3D - <a href="https://esp3d.io/it/sponsoring/" target="_blank" rel="noopener noreferrer">Diventa sponsor</a>

</div>     

     

<center><a href="https://esp3d.io/donate/?project=ESP3D"><img src="https://raw.githubusercontent.com/luc-github/luc-github/main/btn_donate.png"/></a></center>

# Chat

Utilizzare Discord: [![discord](https://img.shields.io/discord/752822148795596940?color=blue&label=discord&logo=discord)](https://discord.gg/Z4ujTwE)

# Riconoscimenti: codice integrato / codice di ispirazione

- Il server FTP proviene da Jean-Michel Gallego https://github.com/gallegojm/Arduino-Ftp-Server
- Il server WebDav proviene da David Gauchard https://github.com/d-a-v/ESPWebDAV
- Il supporto per MKS proviene da https://github.com/makerbase-mks/MKS-WIFI
- Il supporto per Pushover proviene da https://github.com/ArduinoHannover/Pushover
- Il supporto per l'e-mail proviene da https://github.com/CosmicBoris/ESP8266SMTP e https://www.electronicshub.org/send-an-email-using-esp8266/
- Il supporto per Telegram proviene da https://medium.com/@xabaras/sending-a-message-to-a-telegram-channel-the-easy-way-eb0a0b32968
- Il supporto per HomeAssistant proviene da https://developers.home-assistant.io/docs/api/rest/

# Riconoscimenti: librerie

- WebSockets proviene da Markus Sattler https://github.com/Links2004/arduinoWebSockets
- BMx280MI proviene da Gregor Christandl https://bitbucket.org/christandlg/bmx280mi
- La libreria per i sensori DHT proviene da beegee_tokyo http://desire.giesecke.tk/index.php/2018/01/30/esp32-dht11/
- ESP32SSDP proviene da luc-github https://github.com/luc-github/ESP32SSDP
- EspLuaEngine proviene da luc-github https://github.com/luc-github/EspLuaEngine , ispirato a ESP8266-Arduino-Lua di François Dugast https://github.com/fdu/ESP8266-Arduino-Lua
- esp32-usb-serial proviene da luc-github https://github.com/luc-github/esp32-usb-serial , basato sui componenti USB host di Espressif
- Il driver OLED per ESP8266 ed ESP32 con display SSD1306 proviene da Daniel Eichhorn, Fabrice Weinberg https://github.com/ThingPulse/esp8266-oled-ssd1306
- LVGL proviene da LVGL Kft https://github.com/lvgl/lvgl
- SdFat proviene da Bill Greiman https://github.com/greiman/SdFat
- TFT_eSPI proviene da Bodmer https://github.com/Bodmer/TFT_eSPI
- Il core ESP8266 proviene da https://github.com/esp8266/Arduino
- Il core ESP32 proviene da https://github.com/espressif/arduino-esp32


## Collaboratori ✨

Grazie a tutte queste persone meravigliose: consultare l'[elenco dei collaboratori](README.md#contributors-).

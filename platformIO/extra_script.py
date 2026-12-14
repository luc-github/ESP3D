from os import remove, environ
from os.path import join, isfile
import re
Import("env")
# access to global construction environment
ROOT_DIR = env['PROJECT_DIR']
# embedded fallback page: regenerate esp3d/src/modules/http/embedded.h and
# favicon.h from the embedded/ submodule when its sources changed
import sys
sys.path.insert(0, join(ROOT_DIR, "tools"))
import build_embedded
try:
    build_embedded.ensure_embedded_assets(ROOT_DIR)
except Exception as exc:
    print("Error: embedded page:", exc)
    env.Exit(1)
# configuration file
configuration_file = join(ROOT_DIR, "esp3d", "configuration.h")
# build variant (tools/build_variants): use the generated configuration
variant_dir = environ.get("ESP3D_VARIANT_DIR")
if variant_dir:
    configuration_file = join(variant_dir, "esp3d_variant_config.h")
    print("Build variant configuration:", configuration_file)
    env.Append(CPPDEFINES=["ESP3D_VARIANT_BUILD"], CPPPATH=[variant_dir])
print("Check if need to add some library to path")
if isfile(configuration_file):
    fh = open(configuration_file, 'r', encoding='utf-8')
    entry = None
    for line in fh:
        pattern =r'^\s*#\s*define\s+SD_DEVICE\s+ESP_SDFAT2'
        entry = re.search(pattern, line)
        if entry:
            print("Need to add some SD FAT library to path")
            if (env["PIOPLATFORM"] == "espressif8266"):
                lib_ignore = env.GetProjectOption("lib_ignore")
                lib_ignore.append("SD(esp8266)")
                lib_ignore.append("SD")
                lib_ignore.append("SDFS")
                print("Ignore libs:", lib_ignore)
                env.GetProjectConfig().set(
                    "env:" + env["PIOENV"], "lib_ignore", lib_ignore)
                print("Add ESP8266SDFat2 library to path")
                env["LIBSOURCE_DIRS"].append(
                        "extra-libraries/ESP8266")
            else:
                print("Add SDFat2 library to path")
                env["LIBSOURCE_DIRS"].append("extra-libraries/ESP32")
            break
    fh.close()
    if entry is None:
        print("No need to add any extra library")
else:
    print("No configuration.h file found")
print(env["LIBSOURCE_DIRS"])

# log is development only: rename firmware to avoid deploying it
log_enabled = False
if isfile(configuration_file):
    with open(configuration_file, 'r', encoding='utf-8') as fh:
        for line in fh:
            if re.search(r'^\s*#\s*define\s+ESP_LOG_FEATURE\b', line):
                log_enabled = True
                break
build_flags = env.GetProjectOption("build_flags", "")
if isinstance(build_flags, (list, tuple)):
    build_flags = " ".join(build_flags)
if re.search(r'-D\s*ESP_LOG_FEATURE\b', build_flags):
    log_enabled = True
if log_enabled:
    print("ESP_LOG_FEATURE is enabled: firmware renamed firmware_DEBUG")
    env.Replace(PROGNAME="firmware_DEBUG")
# remove binaries of the other mode, so a stale one cannot be deployed
stale_name = "firmware" if log_enabled else "firmware_DEBUG"
for ext in (".bin", ".elf", ".map"):
    stale_file = join(env.subst("$BUILD_DIR"), stale_name + ext)
    if isfile(stale_file):
        print("Remove stale", stale_file)
        remove(stale_file)

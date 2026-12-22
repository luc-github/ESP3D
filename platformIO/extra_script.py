from os import remove, environ, makedirs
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


# per-env configuration: platformIO/configurations/<env>.h holds only the
# options that differ from esp3d/configuration.h, one per line:
#   #define KEY        enable a feature (uncomment its line)
#   #define KEY value  set a value
#   #undef KEY         disable a feature (comment its line)
# A full copy of configuration.h with these changes is generated in the env
# build folder and used instead of configuration.h (same mechanism as the
# build variants). Without such a file, configuration.h is used as before.
def read_env_config(path):
    overrides = {}
    in_comment = False
    with open(path, "r", encoding="utf-8") as fh:
        for num, raw in enumerate(fh, 1):
            line = raw.strip()
            if in_comment:
                in_comment = "*/" not in line
                continue
            if line.startswith("/*"):
                in_comment = "*/" not in line
                continue
            if not line or line.startswith("//"):
                continue
            m = re.match(r"^#\s*define\s+(\w+)(?:\s+(.+))?$", line)
            if m:
                overrides[m.group(1)] = m.group(2) if m.group(2) else True
                continue
            m = re.match(r"^#\s*undef\s+(\w+)\s*$", line)
            if m:
                overrides[m.group(1)] = False
                continue
            raise ValueError("%s:%d: only #define / #undef lines are allowed: %s"
                             % (path, num, line))
    return overrides


env_config_file = join(ROOT_DIR, "platformIO", "configurations",
                       env["PIOENV"] + ".h")
if not variant_dir and isfile(env_config_file):
    sys.path.insert(0, join(ROOT_DIR, "tools", "build_variants"))
    import build_variants
    try:
        text = build_variants.generate_config(
            env["PIOENV"], read_env_config(env_config_file), keep_myconfig=True,
            origin="platformIO/extra_script.py from platformIO/configurations/"
            + env["PIOENV"] + ".h for env")
    except ValueError as exc:
        print("Error: env configuration:", exc)
        env.Exit(1)
    # the generated file is in the build folder: find myconfig.h in esp3d/
    myconfig = join(ROOT_DIR, "esp3d", "myconfig.h").replace("\\", "/")
    text = text.replace('"myconfig.h"', '"' + myconfig + '"')
    env_config_dir = join(env.subst("$BUILD_DIR"), "esp3d_config")
    configuration_file = join(env_config_dir, build_variants.GENERATED_NAME)
    old = None
    if isfile(configuration_file):
        with open(configuration_file, "r", encoding="utf-8") as fh:
            old = fh.read()
    # keep the timestamp when unchanged: no useless full rebuild
    if old != text:
        makedirs(env_config_dir, exist_ok=True)
        with open(configuration_file, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
    print("Env configuration:", env_config_file, "->", configuration_file)
    env.Append(CPPDEFINES=["ESP3D_VARIANT_BUILD"], CPPPATH=[env_config_dir])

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

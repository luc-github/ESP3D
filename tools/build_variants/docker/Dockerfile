# ESP3D build variants: reference build environment
# Built and started by: python tools/build_variants/build_variants.py --docker ...
#
# Pinned here: OS, Python, PlatformIO, Node.js. Pinned in the repository:
# PlatformIO platforms (platformio.ini), arduino-cli and Arduino cores
# (variants.py, installed on first use in the esp3d-variants-arduino volume).
FROM python:3.12-slim-bookworm

ARG PLATFORMIO_VERSION=6.1.16
ARG NODE_VERSION=24.23.0

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl xz-utils \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir "platformio==${PLATFORMIO_VERSION}" \
 && case "$(dpkg --print-architecture)" in \
      amd64) node_arch=x64 ;; \
      arm64) node_arch=arm64 ;; \
      *) echo "Unsupported architecture for Node.js" >&2; exit 1 ;; \
    esac \
 && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node_arch}.tar.xz" \
    | tar -xJ -C /usr/local --strip-components=1 \
 && node --version \
 && npm --version

ENV ESP3D_ARDUINO_DIR=/opt/arduino-cli \
    ESP3D_AUTO_SETUP=1 \
    PLATFORMIO_NO_ANSI=true \
    PYTHONUNBUFFERED=1

COPY entrypoint.sh /usr/local/bin/esp3d-variants
RUN sed -i 's/\r$//' /usr/local/bin/esp3d-variants \
 && chmod +x /usr/local/bin/esp3d-variants

WORKDIR /work
ENTRYPOINT ["esp3d-variants"]

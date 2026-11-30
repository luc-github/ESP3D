#!/bin/bash
# /src  : repository, read-only mount
# /work : private copy of the sources (build/ is a volume: incremental builds)
# /out  : results for the host (build/docker on the PC)

# Fresh copy of the sources: what is built is the state at launch, the PC can
# keep working on the repository meanwhile
find /work -mindepth 1 -maxdepth 1 ! -name build -exec rm -rf {} +
tar -C /src \
    --exclude=./build --exclude=./.git --exclude=./.pio --exclude=./.pioenvs \
    --exclude=./.piolibdeps --exclude=./embedded/node_modules \
    --exclude=./esp3d/esp3d.ino.cpp \
    -cf - . | tar -C /work -xf -

cd /work
python3 tools/build_variants/build_variants.py "$@"
rc=$?

# Results to the host
if [ -d /out ] && [ -d /work/build/variants ]; then
    rm -rf /out/variants && mkdir -p /out/variants
    cd /work/build/variants
    find . \( -name build.log -o -name esp3d_variant_config.h -o -name 'report.*' \
              -o -name 'size_*' \
              -o -name 'firmware*.bin' -o -name 'esp3d.ino.bin' \) -print0 \
        | tar --null -cf - -T - | tar -C /out/variants -xf -
fi
exit $rc

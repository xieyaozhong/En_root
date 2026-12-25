#!/bin/sh
# Compiles the modeller into tools/forge/build.  -march=native: bake on the machine that compiled it.
set -e
cd "$(dirname "$0")"; mkdir -p build
gcc -O3 -march=native -ffast-math -fwrapv -w -o build/forge forge.c -lm
gcc -O3 -march=native -ffast-math -w -DPROPS -o build/scene scene.c -lm
echo "built build/forge and build/scene"

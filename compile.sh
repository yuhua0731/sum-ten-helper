#!/bin/sh
set -eu
cd "$(dirname "$0")/src"
uv run --no-project --with ziglang==0.14.1 python -m ziglang cc \
  --target=wasm32-freestanding -std=c++17 -O3 -fno-exceptions -fno-rtti -nostdlib \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -Wl,-z,stack-size=2097152 \
  -mbulk-memory -o solve.wasm solve.cpp
chmod 644 solve.wasm

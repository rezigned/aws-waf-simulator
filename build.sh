#!/bin/sh
# Builds the static site into dist/. Serve that folder from any host.
# Needs Node, Blood, a wasm32-capable Clang and the matching wasm-ld. See the README for how to install them.
set -eu
cd "$(dirname "$0")"
PATH="$HOME/.blood/bin:$PATH"

# Named here because the default compiler, Apple's Clang or GCC, may not build WebAssembly.
if [ "$(uname)" = Linux ]; then
  : "${BLOOD_CC:=$(command -v clang || true)}" "${BLOOD_WASM_LD:=$(command -v wasm-ld || true)}"
fi
if [ -z "${BLOOD_CC:-}" ]; then
  for cc in /opt/homebrew/opt/llvm/bin/clang /usr/local/opt/llvm/bin/clang; do
    [ -x "$cc" ] && BLOOD_CC=$cc && break
  done
fi
if [ -z "${BLOOD_WASM_LD:-}" ]; then
  for ld in /opt/homebrew/opt/lld/bin/wasm-ld /usr/local/opt/lld/bin/wasm-ld; do
    [ -x "$ld" ] && BLOOD_WASM_LD=$ld && break
  done
fi
export PATH ${BLOOD_CC:+BLOOD_CC} ${BLOOD_WASM_LD:+BLOOD_WASM_LD}

mkdir -p apps/web/public
blood pkg fetch
blood build waf_wasm --target wasm32-unknown-unknown --emit cdylib -o apps/web/public/waf.wasm
cd apps/web
npm ci
npm run build

#!/bin/bash
# Builds the editing engine (PdfCraft 0.15.0, MIT OR Apache-2.0) as a library for iPhone and iPad, from its
# official source tag plus the small entry point in ios/engine: iOS does not let an app run another program.
#
#   scripts/build-ios-engine.sh [device|simulator]…   (both when omitted)
#
# The result is ios/build/engine/<iphoneos|iphonesimulator>/libgcp_engine.a. Needs macOS with Xcode, git, cmake
# and Rust with the targets aarch64-apple-ios and aarch64-apple-ios-sim.
set -euo pipefail
VERSION=0.15.0
COMMIT=75360d1d7db06fed974f48c914d4c04132757187
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=${GCP_ENGINE_WORK:-$HOME/.cache/gcp-pdf-toolchains/pdfcraft-ios-$VERSION}
if [ ! -d "$WORK/.git" ]; then git clone --quiet --depth 1 --branch "v$VERSION" https://github.com/storytold/pdfcraft.git "$WORK"; fi
[ "$(git -C "$WORK" rev-parse HEAD)" = "$COMMIT" ] || { echo "O código do PdfCraft não corresponde à versão $VERSION ($COMMIT)." >&2; exit 1; }
mkdir -p "$WORK/apps/gcp-engine"
cp -R "$ROOT/ios/engine/Cargo.toml" "$ROOT/ios/engine/src" "$WORK/apps/gcp-engine/"
cd "$WORK"
export IPHONEOS_DEPLOYMENT_TARGET=16.4
for kind in "${@:-device simulator}"; do for place in $kind; do
  case $place in device) target=aarch64-apple-ios; sdk=iphoneos;; simulator) target=aarch64-apple-ios-sim; sdk=iphonesimulator;; *) echo "Destino desconhecido: $place" >&2; exit 1;; esac
  echo "== $sdk"
  # The versions of every dependency come from PdfCraft's own Cargo.lock; only this entry point is new in it.
  cargo build --release -p gcp-engine --target "$target"
  mkdir -p "$ROOT/ios/build/engine/$sdk"
  cp "target/$target/release/libgcp_engine.a" "$ROOT/ios/build/engine/$sdk/"
done; done
echo "Motor de edição em $ROOT/ios/build/engine"

#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Usage: bash $0 CORE_CHECKOUT OUTPUT_FILE" >&2
  exit 2
fi

patch_dir=$(cd "$(dirname "$0")/ocr-patches" && pwd)
output=$(realpath -m "$2")
cd "$1"

core_revision=acffef2b66eb44a31df297e11d905f4b39001068
native_revision=2a9c1c49c360462733c386d2a44fcd22c4e21411
test "$(git rev-parse HEAD)" = "$core_revision"
test "$(git -C third_party/tesseract rev-parse HEAD)" = "$native_revision"
test -z "$(git status --porcelain --untracked-files=no)"
if git submodule status | grep -qE '^[-+U]'; then
  echo 'Initialize all submodules at the revisions pinned by the core.' >&2
  exit 1
fi
emcc --version | grep -F '4.0.15'

git -C third_party/tesseract apply --check "$patch_dir"/*.patch
git -C third_party/tesseract apply "$patch_dir"/*.patch
git -C third_party/tesseract apply --reverse --check "$patch_dir"/*.patch

# Permit the older dependency CMake files to configure on CMake 4 as well.
export CMAKE_POLICY_VERSION_MINIMUM=3.5
for library in zlib libtiff openlibm giflib libpng libjpeg libwebp leptonica; do
  bash "build-scripts/build-$library.sh"
done

# Match the upstream build options for the portable, LSTM-only embedded core.
source build-scripts/var.sh
mkdir -p third_party/tesseract/build
cd third_party/tesseract/build
emcmake cmake .. \
  -DCMAKE_PREFIX_PATH="$BUILD_DIR" -DLeptonica_DIR=../leptonica/build \
  -DCMAKE_CXX_FLAGS="$OPTIM_FLAGS" -DOPENMP_BUILD=OFF \
  -DBUILD_TRAINING_TOOLS=OFF -DGRAPHICS_DISABLED=ON -DWASM_BUILD=ON \
  -DDISABLED_LEGACY_ENGINE=ON -DHAVE_SSE4_1=OFF -DHAVE_AVX=OFF -DHAVE_AVX2=OFF \
  -DCMAKE_EXE_LINKER_FLAGS=-Wl,-Map,tesseract-core-lstm.link.map
emmake make -j"$PROC" tesseract-core-lstm.wasm

# Check that the native functions from both patched translation units were linked.
grep -m 1 'TabVector.*FitVector' tesseract-core-lstm.link.map
grep -m 1 'find_underlined_blobs' tesseract-core-lstm.link.map
cp bin/tesseract-core-lstm.wasm.js "$output"
sha256sum "$output"

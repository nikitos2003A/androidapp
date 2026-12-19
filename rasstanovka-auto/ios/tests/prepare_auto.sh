#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
apk="${1:-../../smenlo/android/Smenlo-1.0.apk}"
python3 tests/prepare_assets.py "$apk"
for p in verify_source patch_bundle patch_clock patch_team patch_operations patch_release17 patch_brand18 patch_auto; do python3 "tests/$p.py"; done
cp Smenlo/BrandIcon.png Smenlo/Web/icon.png

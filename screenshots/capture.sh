#!/bin/sh
# Saves the booted iPhone simulator's screen to screenshots/raw/NN-name.png.
#   sh screenshots/capture.sh home-charlotte
set -e
dir="$(dirname "$0")/raw"
n=$(ls "$dir" 2>/dev/null | grep -c '\.png$' || true)
file="$dir/$(printf '%02d' $((n + 1)))-${1:-shot}.png"
xcrun simctl io 7BF98184-E601-4BEF-9846-8F2261B6B4F6 screenshot --type=png "$file" >/dev/null 2>&1
echo "$file"

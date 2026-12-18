#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
cd "$temp"
python3 "$here/scene.py"
g++ -O3 -fopenmp -std=c++17 "$here/render.cpp" -o render
./render 1280 0 288 | ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 -s 1280x720 -framerate 24 -i - -codec:v libx264 -pix_fmt yuv420p -crf 21 -movflags +faststart tur-sekolah.mp4
python3 "$here/pack.py"
cp tur-sekolah.{glb,mp4} "$here/../../public/"

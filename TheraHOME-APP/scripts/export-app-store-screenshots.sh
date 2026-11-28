#!/bin/zsh
set -euo pipefail

app_root="${0:A:h:h}"
output_root="$app_root/previews/app-store-2026-11"
cache_root="${TMPDIR:-/private/tmp/}therahome-appstore-swift-cache"
mkdir -p "$cache_root"
mkdir -p "$output_root/iphone-6.9" "$output_root/iphone-6.5"
find "$output_root/iphone-6.9" "$output_root/iphone-6.5" -maxdepth 1 -type f -name '[0-9][0-9]-*.png' -delete

SWIFT_MODULECACHE_PATH="$cache_root" CLANG_MODULE_CACHE_PATH="$cache_root" \
  swift -module-cache-path "$cache_root" "$app_root/scripts/render-app-store-screenshots.swift"

# App Store Connect requires a PNG or JPEG without transparency. AppKit's
# bitmap context writes RGBA, so encode every final image as opaque RGB PNG.
for image_file in "$output_root"/iphone-6.9/*.png "$output_root"/iphone-6.5/*.png; do
  temp_file="${image_file%.png}.rgb.png"
  ffmpeg -y -loglevel error -i "$image_file" -pix_fmt rgb24 -frames:v 1 "$temp_file"
  mv "$temp_file" "$image_file"
done

ffmpeg -y -loglevel error \
  -i "$output_root/iphone-6.9/01-trang-chu.png" \
  -i "$output_root/iphone-6.9/02-lo-trinh.png" \
  -i "$output_root/iphone-6.9/03-tap-cung-chuyen-vien.png" \
  -i "$output_root/iphone-6.9/04-tro-ly-ai.png" \
  -i "$output_root/iphone-6.9/05-tro-ly-therahome.png" \
  -i "$output_root/iphone-6.9/06-cong-dong.png" \
  -filter_complex '[0:v]scale=264:574[a];[1:v]scale=264:574[b];[2:v]scale=264:574[c];[3:v]scale=264:574[d];[4:v]scale=264:574[e];[5:v]scale=264:574[f];[a][b][c]hstack=inputs=3[top];[d][e][f]hstack=inputs=3[bottom];[top][bottom]vstack=inputs=2' \
  -frames:v 1 "$output_root/contact-sheet.png"

for image_file in "$output_root"/iphone-6.9/*.png "$output_root"/iphone-6.5/*.png; do
  ffprobe -v error -select_streams v:0 -show_entries stream=width,height,pix_fmt \
    -of default=noprint_wrappers=1 "$image_file" | paste -s -d ' ' - | \
    sed "s|^|${image_file:t}: |"
done

rm -f "$output_root/therahome-app-store-screenshots.zip"
(cd "$output_root" && zip -qr therahome-app-store-screenshots.zip iphone-6.9 iphone-6.5 README.md contact-sheet.png)

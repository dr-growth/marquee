#!/bin/bash
# Builds build/Marquee.app from a clean clone, ad-hoc signed.
#
#   scripts/build.sh                                 page from render-core/dist (built if missing)
#   MARQUEE_PAGE=/path/to/index.html scripts/build.sh   any other single-file page
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/build"
page="${MARQUEE_PAGE:-$root/render-core/dist/index.html}"

if [[ -z "${MARQUEE_PAGE:-}" && ! -f "$page" ]]; then
  echo "==> render-core/dist/index.html missing, building the page"
  (cd "$root/render-core" && bun install && bun run build)
fi
[[ -f "$page" ]] || { echo "error: no page at $page" >&2; exit 1; }

# Hosts load one self-contained file (docs/CONTRACT.md). A script or stylesheet in a sibling file
# would work in a browser and leave the wallpaper and the screensaver blank.
if grep -Eq '<script[^>]*[[:space:]]src=|<link[^>]*rel="?stylesheet' "$page"; then
  echo "error: $page loads scripts or stylesheets from other files; the hosts need one self-contained file" >&2
  exit 1
fi

echo "==> swift build"
swift build -c release --package-path "$root/Marquee"
bin="$(swift build -c release --package-path "$root/Marquee" --show-bin-path)"

echo "==> assemble"
rm -rf "$out/Marquee.app"

app="$out/Marquee.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
cp "$root/Marquee/Support/Marquee-Info.plist" "$app/Info.plist"
cp "$bin/Marquee" "$app/MacOS/Marquee"
cp "$page" "$app/Resources/index.html"
codesign --force --sign - "$out/Marquee.app"

codesign --verify --strict --deep "$out/Marquee.app"
echo "==> built $out/Marquee.app"

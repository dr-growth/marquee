#!/bin/bash
# Builds build/Marquee.app and build/Marquee.saver from a clean clone, ad-hoc signed by default.
#
#   MARQUEE_UNIVERSAL=1 scripts/build.sh             Apple silicon and Intel in one app
#   MARQUEE_IDENTITY="Developer ID Application: ..." scripts/build.sh   signed for release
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

# One build per architecture, joined with lipo: `swift build --arch a --arch b` needs full Xcode,
# this needs only the Command Line Tools.
triples=("$(uname -m)-apple-macosx14.0")
[[ -n "${MARQUEE_UNIVERSAL:-}" ]] && triples=(arm64-apple-macosx14.0 x86_64-apple-macosx14.0)
apps=() savers=()
for triple in "${triples[@]}"; do
  echo "==> swift build $triple"
  swift build -c release --package-path "$root/Marquee" --triple "$triple"
  bin="$(swift build -c release --package-path "$root/Marquee" --triple "$triple" --show-bin-path)"
  apps+=("$bin/Marquee")
  savers+=("$bin/libMarqueeSaver.dylib")
done

# Apple notarizes only code signed with a Developer ID, a secure timestamp and the hardened runtime.
identity="${MARQUEE_IDENTITY:--}"
sign=(codesign --force --sign "$identity")
[[ "$identity" != "-" ]] && sign+=(--options runtime --timestamp)
notices="$root/THIRD-PARTY-NOTICES.txt"

echo "==> assemble"
rm -rf "$out/Marquee.saver" "$out/Marquee.app"

saver="$out/Marquee.saver/Contents"
mkdir -p "$saver/MacOS" "$saver/Resources"
cp "$root/Marquee/Support/MarqueeSaver-Info.plist" "$saver/Info.plist"
lipo -create "${savers[@]}" -output "$saver/MacOS/MarqueeSaver"
cp "$page" "$saver/Resources/index.html"
cp "$notices" "$saver/Resources/"
"${sign[@]}" "$out/Marquee.saver"

app="$out/Marquee.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
cp "$root/Marquee/Support/Marquee-Info.plist" "$app/Info.plist"
lipo -create "${apps[@]}" -output "$app/MacOS/Marquee"
cp "$page" "$app/Resources/index.html"
cp "$notices" "$app/Resources/"
cp -R "$out/Marquee.saver" "$app/Resources/Marquee.saver"
"${sign[@]}" "$out/Marquee.app"

codesign --verify --strict "$out/Marquee.saver"
codesign --verify --strict --deep "$out/Marquee.app"
echo "==> built $out/Marquee.app and $out/Marquee.saver"

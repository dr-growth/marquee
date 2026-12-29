#!/bin/bash
# Builds build/Marquee-<version>.dmg: universal, Developer ID signed, notarized and stapled.
# It uploads the disk image to Apple's notary service and publishes nothing. Setup is in BUILD.md.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/build"
: "${MARQUEE_IDENTITY:?set it to your Developer ID Application certificate name (see BUILD.md, Release)}"
: "${MARQUEE_NOTARY_PROFILE:?set it to your notarytool keychain profile (see BUILD.md, Release)}"

if [[ -n "$(git -C "$root" status --porcelain)" ]]; then
  echo "error: uncommitted changes; a release must match a commit" >&2
  exit 1
fi

version() { /usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "$root/Marquee/Support/$1-Info.plist"; }
version="$(version Marquee)"
[[ "$version" == "$(version MarqueeSaver)" ]] || { echo "error: the app and the screensaver have different versions" >&2; exit 1; }

# A page left over from an older commit must not ship.
rm -rf "$root/render-core/dist"
MARQUEE_UNIVERSAL=1 "$root/scripts/build.sh"

dmg="$out/Marquee-$version.dmg"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
cp -R "$out/Marquee.app" "$stage/"
ln -s /Applications "$stage/Applications"
rm -f "$dmg"
hdiutil create -volname Marquee -srcfolder "$stage" -format UDZO "$dmg"
codesign --sign "$MARQUEE_IDENTITY" --timestamp "$dmg"

echo "==> notarize (usually a few minutes)"
xcrun notarytool submit "$dmg" --keychain-profile "$MARQUEE_NOTARY_PROFILE" --wait
xcrun stapler staple "$dmg"

# The check Gatekeeper makes on a customer's Mac.
spctl --assess --type open --context context:primary-signature --verbose "$dmg"
echo "==> ready: $dmg"

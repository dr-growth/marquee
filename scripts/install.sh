#!/bin/bash
# Installs build/Marquee.app into ~/Applications and build/Marquee.saver into ~/Library/Screen Savers.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
[[ -d "$root/build/Marquee.app" && -d "$root/build/Marquee.saver" ]] || { echo "error: run scripts/build.sh first" >&2; exit 1; }

if pid="$(pgrep -x Marquee)"; then
  echo "error: Marquee is running (pid $pid). Quit it from its menu bar icon, then run this again." >&2
  exit 1
fi

mkdir -p "$HOME/Applications" "$HOME/Library/Screen Savers"
rm -rf "$HOME/Applications/Marquee.app" "$HOME/Library/Screen Savers/Marquee.saver"
cp -R "$root/build/Marquee.app" "$HOME/Applications/Marquee.app"
cp -R "$root/build/Marquee.saver" "$HOME/Library/Screen Savers/Marquee.saver"
echo "installed ~/Applications/Marquee.app and ~/Library/Screen Savers/Marquee.saver"

# legacyScreenSaver keeps an old copy of the saver loaded until it exits.
for pid in $(pgrep -x legacyScreenSaver || true); do
  echo "stopping legacyScreenSaver pid $pid so the new screensaver loads"
  kill "$pid"
done

echo "next: open ~/Applications/Marquee.app, then pick Marquee in System Settings > Screen Saver"

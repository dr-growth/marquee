#!/bin/bash
# Runs the Swift tests. Command Line Tools ship swift-testing outside the default search path,
# so point the compiler and the test runner at it when Xcode is not the active toolchain.
set -euo pipefail
cd "$(dirname "$0")/../Marquee"

flags=()
dev="$(xcode-select -p)"
if [[ "$dev" == *CommandLineTools* ]]; then
  fw="$dev/Library/Developer/Frameworks"
  lib="$dev/Library/Developer/usr/lib"
  flags=(-Xswiftc -F -Xswiftc "$fw" -Xlinker -F -Xlinker "$fw"
         -Xlinker -rpath -Xlinker "$fw" -Xlinker -rpath -Xlinker "$lib")
fi
# macOS ships bash 3.2, where an empty array counts as unset under `set -u`.
exec swift test ${flags[@]+"${flags[@]}"} "$@"

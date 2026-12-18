#!/usr/bin/env bash
# Runs the Maestro flows in .maestro/screenshots against the installed app and
# leaves only the screenshots and recordings those flows name in
# $SCREENSHOTS_DIR. Maestro's own debug and failure screenshots stay out.
# Run from apps/app with an emulator booted and the app installed.
set -euo pipefail

: "${SCREENSHOTS_DIR:?Set SCREENSHOTS_DIR to the folder for the images.}"
flows="$PWD/.maestro/screenshots"
work="$(mktemp -d)"
mkdir -p "$SCREENSHOTS_DIR"

# The names the flows give to takeScreenshot and startRecording.
names="$(grep -hoE '(takeScreenshot|startRecording): *[A-Za-z0-9_-]+' "$flows"/*.yaml | sed -E 's/.*: *//' | sort -u)"

status=0
(cd "$SCREENSHOTS_DIR" && maestro test "$flows" --test-output-dir "$work/output" --debug-output "$work/debug") || status=$?

# Maestro writes these files to the current folder or to its output folder,
# or beside the flows, depending on the version, so look in all three.
for name in $names; do
  for ext in png mp4; do
    [ -f "$SCREENSHOTS_DIR/$name.$ext" ] && continue
    found="$(find "$work" "$flows" -type f -name "$name.$ext" 2> /dev/null | head -n 1 || true)"
    if [ -n "$found" ]; then
      cp "$found" "$SCREENSHOTS_DIR/$name.$ext"
    fi
  done
done

# Keep only the named files.
find "$SCREENSHOTS_DIR" -type f | while IFS= read -r file; do
  base="$(basename "$file")"
  if ! grep -qxF "${base%.*}" <<< "$names"; then
    rm -f "$file"
  fi
done

ls -l "$SCREENSHOTS_DIR"
if [ "$status" -ne 0 ]; then
  adb logcat -d -b crash -v time | tail -n 100 || true
  echo "Maestro failed with status $status." >&2
fi
exit "$status"

#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="${1:-$HOME/Applications}"
APP_DIR="$OUT_DIR/Thesis Workbench.app"
CONTENTS="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS/MacOS"
CLI_SCRIPT="$REPO_ROOT/bin/thesis-workbench.mjs"

mkdir -p "$MACOS_DIR"

cat > "$CONTENTS/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>ThesisWorkbench</string>
  <key>CFBundleIdentifier</key>
  <string>org.alectionary.thesis-workbench</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Thesis Workbench</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>0.1.0</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
  <key>ThesisWorkbenchScript</key>
  <string>$CLI_SCRIPT</string>
</dict>
</plist>
PLIST

if command -v swiftc >/dev/null 2>&1; then
  echo "Building native macOS desktop app (WKWebView) -> $APP_DIR"
  swiftc -O -module-cache-path "${TMPDIR:-/tmp}/thesis-workbench-swift-cache" \
    -framework Cocoa -framework WebKit \
    "$SCRIPT_DIR/ThesisWorkbenchApp.swift" \
    -o "$MACOS_DIR/ThesisWorkbench"
else
  echo "swiftc not installed; building lightweight browser-window Mac app -> $APP_DIR"
  cat > "$MACOS_DIR/ThesisWorkbench" <<LAUNCHER
#!/usr/bin/env bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:\$PATH"
exec node "$CLI_SCRIPT" app --port 4321 --open
LAUNCHER
  chmod +x "$MACOS_DIR/ThesisWorkbench"
fi

echo "Installed: $APP_DIR"

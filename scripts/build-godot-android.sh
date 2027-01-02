#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
GODOT_BIN="${GODOT_BIN:-$HOME/.godot-tools/Godot_v4.3-stable_linux.x86_64}"
PROJ_DIR="$ROOT_DIR/godot-native"
BUILD_DIR="$PROJ_DIR/android/build"
VERSION_NAME="${1:-4.0.0}"
VERSION_CODE="${2:-17}"

JAVA_HOME_DIR="$(dirname "$(dirname "$(readlink -f "$(which javac || which java)")")")"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME="$JAVA_HOME_DIR"

# Load signing credentials from git-ignored android/keystore.properties
PROPS_FILE="$ROOT_DIR/android/keystore.properties"
if [ ! -f "$PROPS_FILE" ]; then
  echo "ERROR: $PROPS_FILE missing. Run ./scripts/generate-release-keystore.sh first." >&2
  exit 1
fi
KS_FILE=$(grep '^storeFile=' "$PROPS_FILE" | cut -d'=' -f2-)
KS_PASS=$(grep '^storePassword=' "$PROPS_FILE" | cut -d'=' -f2-)
KS_ALIAS=$(grep '^keyAlias=' "$PROPS_FILE" | cut -d'=' -f2-)

# 1. Configure Godot 4.3 Editor Android SDK & Java paths cleanly
mkdir -p "$HOME/.config/godot"
cat > "$HOME/.config/godot/editor_settings-4.3.tres" <<EOF
[gd_resource type="EditorSettings" format=3]

[resource]
export/android/android_sdk_path = "$ANDROID_HOME"
export/android/java_sdk_path = "$JAVA_HOME_DIR"
EOF

# 2. Ensure Android Gradle build template exists and wire our Native Unity Ads + Play Billing Plugin
if [ ! -f "$BUILD_DIR/build.gradle" ]; then
  mkdir -p "$BUILD_DIR"
  unzip -oq "$HOME/.local/share/godot/export_templates/4.3.stable/android_source.zip" -d "$BUILD_DIR"
fi
printf "4.3.stable\n" > "$PROJ_DIR/android/.build_version"
touch "$BUILD_DIR/.gdignore"
rm -rf "$BUILD_DIR/assets"
find "$BUILD_DIR/res" -name "*.import" -delete 2>/dev/null || true

# Guarantee ZERO Godot robot logos survive in any Android 12+ splash/adaptive icon mipmap!
for d in "$BUILD_DIR/res"/mipmap*; do
  [ -d "$d" ] || continue
  cp -f "$PROJ_DIR/assets/icon.png" "$d/icon.png" 2>/dev/null || true
  cp -f "$PROJ_DIR/assets/icon_foreground.png" "$d/icon_foreground.png" 2>/dev/null || true
  cp -f "$PROJ_DIR/assets/icon_background.png" "$d/icon_background.png" 2>/dev/null || true
done

mkdir -p "$BUILD_DIR/src/com/peakracer/game"
cp "$PROJ_DIR/native-plugin/PeakRacerNativePlugin.java" "$BUILD_DIR/src/com/peakracer/game/PeakRacerNativePlugin.java"

# Add Unity Ads 4.22.0 + Google Play Billing 7.1.1 + Google Maven Central mirror + AGP 8.13.0 / Gradle 8.14.3 (JDK 21 compatible!)
BUILD_DIR="$BUILD_DIR" python3 - <<'PY'
import os
from pathlib import Path

build_dir = Path(os.environ["BUILD_DIR"])
mirror_line = '        maven { url "https://maven-central.storage-download.googleapis.com/maven2" }'

# Upgrade AGP to 8.13.0 & Gradle wrapper to 8.14.3 (already cached locally & fully JDK 21 compatible!)
cg = build_dir / "config.gradle"
ctxt = cg.read_text()
ctxt = ctxt.replace("androidGradlePlugin: '8.2.0'", "androidGradlePlugin: '8.13.0'")
ctxt = ctxt.replace("kotlinVersion      : '1.9.20'", "kotlinVersion      : '2.0.21'")
cg.write_text(ctxt)

gw = build_dir / "gradle/wrapper/gradle-wrapper.properties"
if gw.exists():
    gtxt = gw.read_text()
    import re
    gtxt = re.sub(r'gradle-[0-9.]+-(?:bin|all)\.zip', 'gradle-8.14.3-all.zip', gtxt)
    gw.write_text(gtxt)

sg = build_dir / "settings.gradle"
stxt = sg.read_text()
if "maven-central.storage-download.googleapis.com" not in stxt:
    stxt = stxt.replace("        google()\n        mavenCentral()", "        google()\n" + mirror_line + "\n        mavenCentral()")
sg.write_text(stxt)

bg = build_dir / "build.gradle"
txt = bg.read_text()
if "maven-central.storage-download.googleapis.com" not in txt:
    txt = txt.replace("        google()\n        mavenCentral()", "        google()\n" + mirror_line + "\n        mavenCentral()")
txt = txt.replace("ndkVersion versions.ndkVersion", "// ndkVersion omitted (prebuilt Godot libs)")
txt = txt.replace("if (JavaVersion.current() != versions.javaVersion)", "if (JavaVersion.current() < versions.javaVersion)")
if "com.unity3d.ads:unity-ads:4.22.0" not in txt:
    txt = txt.replace(
        'implementation "androidx.core:core-splashscreen:$versions.splashscreenVersion"',
        'implementation "androidx.core:core-splashscreen:$versions.splashscreenVersion"\n    implementation "com.unity3d.ads:unity-ads:4.22.0"\n    implementation "com.android.billingclient:billing:7.1.1"'
    )
bg.write_text(txt)

mf = build_dir / "AndroidManifest.xml"
mtxt = mf.read_text()
meta_tag = '<meta-data android:name="org.godotengine.plugin.v2.PeakRacerNative" android:value="com.peakracer.game.PeakRacerNativePlugin" />'
if "org.godotengine.plugin.v2.PeakRacerNative" not in mtxt:
    mtxt = mtxt.replace(
        'android:value="${godotEditorVersion}" />',
        'android:value="${godotEditorVersion}" />\n        ' + meta_tag
    )
mf.write_text(mtxt)
PY

# 3. Write clean temporary export_presets.cfg with release signing (auto-cleaned on exit!)
cleanup() {
  cat > "$PROJ_DIR/export_presets.cfg" <<EOF
[preset.0]
name="Android APK"
platform="Android"
runnable=true
dedicated_server=false
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="../releases/Peak-Racer-2D-v${VERSION_NAME}.apk"

[preset.0.options]
gradle_build/use_gradle_build=true
gradle_build/export_format=0
gradle_build/min_sdk="21"
gradle_build/target_sdk="34"
version/code=${VERSION_CODE}
version/name="${VERSION_NAME}"
package/unique_name="com.peakracer.game"
package/name="قمة السرعة 3D"
package/signed=true
architectures/armeabi-v7a=true
architectures/arm64-v8a=true
permissions/internet=true
permissions/vibrate=true
screen/immersive_mode=true
launcher_icons/main_192x192="res://assets/icon.png"
launcher_icons/adaptive_foreground_432x432="res://assets/icon_foreground.png"
launcher_icons/adaptive_background_432x432="res://assets/icon_background.png"

[preset.1]
name="Android AAB"
platform="Android"
runnable=false
dedicated_server=false
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="../releases/Peak-Racer-2D-v${VERSION_NAME}.aab"

[preset.1.options]
gradle_build/use_gradle_build=true
gradle_build/export_format=1
gradle_build/min_sdk="21"
gradle_build/target_sdk="34"
version/code=${VERSION_CODE}
version/name="${VERSION_NAME}"
package/unique_name="com.peakracer.game"
package/name="قمة السرعة 3D"
package/signed=true
architectures/armeabi-v7a=true
architectures/arm64-v8a=true
permissions/internet=true
permissions/vibrate=true
screen/immersive_mode=true
launcher_icons/main_192x192="res://assets/icon.png"
launcher_icons/adaptive_foreground_432x432="res://assets/icon_foreground.png"
launcher_icons/adaptive_background_432x432="res://assets/icon_background.png"
EOF
}
trap cleanup EXIT

cat > "$PROJ_DIR/export_presets.cfg" <<EOF
[preset.0]
name="Android APK"
platform="Android"
runnable=true
dedicated_server=false
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="../releases/Peak-Racer-2D-v${VERSION_NAME}.apk"

[preset.0.options]
gradle_build/use_gradle_build=true
gradle_build/export_format=0
gradle_build/min_sdk="21"
gradle_build/target_sdk="34"
version/code=${VERSION_CODE}
version/name="${VERSION_NAME}"
package/unique_name="com.peakracer.game"
package/name="قمة السرعة 3D"
package/signed=true
keystore/release="${KS_FILE}"
keystore/release_user="${KS_ALIAS}"
keystore/release_password="${KS_PASS}"
architectures/armeabi-v7a=true
architectures/arm64-v8a=true
permissions/internet=true
permissions/vibrate=true
screen/immersive_mode=true
launcher_icons/main_192x192="res://assets/icon.png"
launcher_icons/adaptive_foreground_432x432="res://assets/icon_foreground.png"
launcher_icons/adaptive_background_432x432="res://assets/icon_background.png"

[preset.1]
name="Android AAB"
platform="Android"
runnable=false
dedicated_server=false
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="../releases/Peak-Racer-2D-v${VERSION_NAME}.aab"

[preset.1.options]
gradle_build/use_gradle_build=true
gradle_build/export_format=1
gradle_build/min_sdk="21"
gradle_build/target_sdk="34"
version/code=${VERSION_CODE}
version/name="${VERSION_NAME}"
package/unique_name="com.peakracer.game"
package/name="قمة السرعة 3D"
package/signed=true
keystore/release="${KS_FILE}"
keystore/release_user="${KS_ALIAS}"
keystore/release_password="${KS_PASS}"
architectures/armeabi-v7a=true
architectures/arm64-v8a=true
permissions/internet=true
permissions/vibrate=true
screen/immersive_mode=true
launcher_icons/main_192x192="res://assets/icon.png"
launcher_icons/adaptive_foreground_432x432="res://assets/icon_foreground.png"
launcher_icons/adaptive_background_432x432="res://assets/icon_background.png"
EOF

mkdir -p "$ROOT_DIR/releases"
rm -f "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.apk" "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.aab"

echo "=== Exporting Signed Godot 4.3 Native Release APK v${VERSION_NAME} ==="
"$GODOT_BIN" --headless --path "$PROJ_DIR" --export-release "Android APK" "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.apk"

echo "=== Exporting Signed Godot 4.3 Native Play Store AAB v${VERSION_NAME} ==="
"$GODOT_BIN" --headless --path "$PROJ_DIR" --export-release "Android AAB" "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.aab"

echo "=== Verifying Release APK & AAB Signatures ==="
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --print-certs "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.apk"
jarsigner -verify "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}.aab" | tail -n 5
ls -lh "$ROOT_DIR/releases/Peak-Racer-2D-v${VERSION_NAME}."*

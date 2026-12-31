#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-$HOME/.peak-racer-signing}"
KEYSTORE_PATH="$OUT_DIR/peak-racer-release.jks"
ALIAS="peakracer-release"

mkdir -p "$OUT_DIR"
if [ -f "$KEYSTORE_PATH" ]; then
  echo "Keystore already exists at: $KEYSTORE_PATH"
  exit 0
fi

PASS="${PEAK_KEYSTORE_PASSWORD:-$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)}"

keytool -genkeypair -v \
  -keystore "$KEYSTORE_PATH" \
  -storetype PKCS12 \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass "$PASS" \
  -keypass "$PASS" \
  -dname "CN=Peak Racer 2D, OU=Games, O=Peak Racer Studio, L=Baghdad, ST=Baghdad, C=IQ"

cat > android/keystore.properties <<EOF
storeFile=$KEYSTORE_PATH
storePassword=$PASS
keyAlias=$ALIAS
keyPassword=$PASS
EOF
chmod 600 "$KEYSTORE_PATH" android/keystore.properties

echo "Release keystore generated at: $KEYSTORE_PATH"
echo "android/keystore.properties written (git-ignored)."
keytool -list -v -keystore "$KEYSTORE_PATH" -alias "$ALIAS" -storepass "$PASS" | grep -E "SHA1:|SHA256:"

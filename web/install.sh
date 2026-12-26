#!/usr/bin/env bash
# VELO — One-line installer for Apple Silicon macOS
# Usage: curl -fsSL https://velo-player-vert.vercel.app/install.sh | bash
# Optional env vars:
#   VELO_INSTALL_DIR  (default: /Applications, falls back to ~/Applications if not writable)
#   VELO_VERSION      (optional tag, e.g. v0.1.0; defaults to latest release)

set -euo pipefail

MANIFEST_URL="${VELO_MANIFEST_URL:-https://velo-player-vert.vercel.app/latest.json}"
REPO="repimarisko/velo-releases"

info()  { printf "\033[1;37m[VELO]\033[0m %s\n" "$*"; }
ok()    { printf "\033[0;32m[VELO]\033[0m %s\n" "$*"; }
warn()  { printf "\033[0;33m[VELO]\033[0m %s\n" "$*"; }
fatal() { printf "\033[0;31m[VELO ERROR]\033[0m %s\n" "$*" >&2; exit 1; }

# 1. Verify macOS Apple Silicon
OS="$(uname -s)"
ARCH="$(uname -m)"
if [[ "$OS" != "Darwin" ]]; then
  fatal "VELO is built for macOS Apple Silicon (detected OS: ${OS})."
fi
if [[ "$ARCH" != "arm64" ]]; then
  fatal "VELO requires Apple Silicon (arm64). Detected architecture: ${ARCH}."
fi

# 2. Resolve download URL, version, and SHA-256 without requiring Xcode CLT / python3
VERSION=""
DOWNLOAD_URL=""
EXPECTED_SHA=""
DMG_NAME=""

if [[ -n "${VELO_VERSION:-}" ]]; then
  TAG="${VELO_VERSION}"
  [[ "$TAG" == v* ]] || TAG="v${TAG}"
  VERSION="${TAG#v}"
  DMG_NAME="VELO-${VERSION}-arm64.dmg"
  DOWNLOAD_URL="https://github.com/${REPO}/releases/download/${TAG}/${DMG_NAME}"
  SHA_URL="https://github.com/${REPO}/releases/download/${TAG}/SHA256SUMS.txt"
  info "Fetching checksum for ${TAG}..."
  EXPECTED_SHA="$(curl -fsSL "$SHA_URL" | awk '{print $1; exit}' || true)"
else
  info "Fetching latest release metadata..."
  MANIFEST="$(curl -fsSL "$MANIFEST_URL" 2>/dev/null || true)"
  if [[ -n "$MANIFEST" ]]; then
    VERSION="$(printf '%s\n' "$MANIFEST" | awk -F'"' '/"version"/{print $4; exit}')"
    DOWNLOAD_URL="$(printf '%s\n' "$MANIFEST" | awk -F'"' '/"download_url"/{print $4; exit}')"
    EXPECTED_SHA="$(printf '%s\n' "$MANIFEST" | awk -F'"' '/"sha256"/{print $4; exit}')"
    DMG_NAME="$(printf '%s\n' "$MANIFEST" | awk -F'"' '/"dmg_name"/{print $4; exit}')"
  fi

  if [[ -z "$DOWNLOAD_URL" ]]; then
    info "Falling back to GitHub Releases API..."
    API_JSON="$(curl -fsSL -H "Accept: application/vnd.github+json" "https://api.github.com/repos/${REPO}/releases/latest")"
    TAG="$(printf '%s\n' "$API_JSON" | grep -o '"tag_name"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n1 | sed 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/')"
    VERSION="${TAG#v}"
    DMG_NAME="VELO-${VERSION}-arm64.dmg"
    DOWNLOAD_URL="https://github.com/${REPO}/releases/download/${TAG}/${DMG_NAME}"
    EXPECTED_SHA="$(curl -fsSL "https://github.com/${REPO}/releases/download/${TAG}/SHA256SUMS.txt" 2>/dev/null | awk '{print $1; exit}' || true)"
  fi
fi

[[ -n "$DOWNLOAD_URL" ]] || fatal "Could not resolve VELO download URL."
[[ -n "$DMG_NAME" ]] || DMG_NAME="VELO-arm64.dmg"

# 3. Determine installation directory
if [[ -n "${VELO_INSTALL_DIR:-}" ]]; then
  INSTALL_DIR="$VELO_INSTALL_DIR"
elif [[ -w "/Applications" ]]; then
  INSTALL_DIR="/Applications"
else
  INSTALL_DIR="${HOME}/Applications"
fi
mkdir -p "$INSTALL_DIR"

TMP_DIR="$(mktemp -d)"
MOUNT_DIR="${TMP_DIR}/mnt"
DMG_PATH="${TMP_DIR}/${DMG_NAME}"

cleanup() {
  if [[ -d "$MOUNT_DIR" ]] && mount | grep -q "$MOUNT_DIR"; then
    hdiutil detach "$MOUNT_DIR" -quiet 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# 4. Download DMG
info "Downloading VELO v${VERSION:-latest} (${DMG_NAME})..."
curl -fL --progress-bar "$DOWNLOAD_URL" -o "$DMG_PATH"

# 5. Verify SHA-256 integrity
if [[ -n "$EXPECTED_SHA" ]]; then
  ACTUAL_SHA="$(shasum -a 256 "$DMG_PATH" | awk '{print $1}')"
  if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
    fatal "SHA-256 checksum mismatch! Expected ${EXPECTED_SHA}, got ${ACTUAL_SHA}."
  fi
  ok "SHA-256 verified (${ACTUAL_SHA:0:12}...${ACTUAL_SHA: -6})"
else
  warn "SHA-256 checksum unavailable for this release; skipping digest check."
fi

# 6. Mount DMG headlessly and install VELO.app via ditto
info "Mounting disk image..."
mkdir -p "$MOUNT_DIR"
hdiutil attach "$DMG_PATH" -nobrowse -readonly -mountpoint "$MOUNT_DIR" -quiet

[[ -d "${MOUNT_DIR}/VELO.app" ]] || fatal "VELO.app not found inside disk image."

TARGET_APP="${INSTALL_DIR}/VELO.app"
info "Installing to ${TARGET_APP}..."
rm -rf "$TARGET_APP"
ditto "${MOUNT_DIR}/VELO.app" "$TARGET_APP"

# 7. Clear Gatekeeper quarantine attribute for smooth first launch
xattr -cr "$TARGET_APP" 2>/dev/null || true

# 8. Optional CLI symlink if /usr/local/bin is writable
if [[ -d "/usr/local/bin" && -w "/usr/local/bin" ]]; then
  ln -sf "${TARGET_APP}/Contents/MacOS/velo" /usr/local/bin/velo
  ok "CLI linked at /usr/local/bin/velo"
fi

hdiutil detach "$MOUNT_DIR" -quiet 2>/dev/null || true

printf "\n"
ok "VELO v${VERSION:-latest} installed successfully -> ${TARGET_APP}"
info "Launch now with: open \"${TARGET_APP}\""

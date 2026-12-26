# VELO — Public Releases & Updates

Official distribution repository for **VELO**, a clean futuristic native macOS (Apple Silicon) video player built in Rust with `libmpv` and Apple VideoToolbox hardware decoding.

- **Public Download Portal**: https://repimarisko.github.io/velo-releases/
- **GitHub Releases**: https://github.com/repimarisko/velo-releases/releases

---

## Installation (Apple Silicon macOS 13+)

1. Download the latest `VELO-<version>-arm64.dmg` from the [Releases page](https://github.com/repimarisko/velo-releases/releases/latest) or the [Public Portal](https://repimarisko.github.io/velo-releases/).
2. Verify integrity using `SHA256SUMS.txt` (`shasum -a 256 -c SHA256SUMS.txt`).
3. Open the DMG and drag **VELO.app** into `/Applications`.
4. Because VELO is distributed with ad-hoc Apple Silicon signing and without paid Apple notarization, approve the first launch via:
   ```bash
   xattr -cr /Applications/VELO.app && open /Applications/VELO.app
   ```
   Or go to **System Settings → Privacy & Security → Open Anyway**.

## Update Feed

Every release publishes a machine-readable `latest.json` manifest alongside `VELO-<version>-arm64.dmg` and `SHA256SUMS.txt`.

## License

Licensed under **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [LICENSE](LICENSE).

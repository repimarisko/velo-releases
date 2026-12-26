(() => {
  "use strict";

  function detectGitHubRepo() {
    const cfgRepo = window.VELO_CONFIG && typeof window.VELO_CONFIG.repo === "string"
      ? window.VELO_CONFIG.repo.trim()
      : "";
    if (cfgRepo && cfgRepo.includes("/")) {
      return cfgRepo;
    }

    // Automatic detection when served from https://<owner>.github.io/<repo>/
    const host = window.location.hostname || "";
    if (host.endsWith(".github.io")) {
      const owner = host.slice(0, -".github.io".length);
      const segs = window.location.pathname.split("/").filter(Boolean);
      if (owner && segs.length > 0) {
        return `${owner}/${segs[0]}`;
      }
    }
    return "";
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "—";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function copyText(text, buttonEl, labelEl) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = labelEl ? labelEl.textContent : buttonEl.textContent;
      if (labelEl) {
        labelEl.textContent = "COPIED";
      } else {
        buttonEl.textContent = "COPIED";
      }
      setTimeout(() => {
        if (labelEl) labelEl.textContent = prev;
        else buttonEl.textContent = prev;
      }, 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  function initInteractivePreview() {
    const playBtn = document.getElementById("demo-play-btn");
    const hudBtn = document.getElementById("demo-hud-btn");
    const pinBtn = document.getElementById("demo-pin-btn");
    const abBtn = document.getElementById("demo-ab-btn");
    const telemetry = document.getElementById("demo-telemetry");
    const abSpan = document.getElementById("demo-ab-span");
    const track = document.getElementById("demo-track");
    const fill = document.getElementById("demo-fill");
    const head = document.getElementById("demo-head");
    const posLabel = document.getElementById("demo-pos");
    const stateLabel = document.getElementById("demo-state-label");

    let playing = true;
    let pct = 36;
    const totalSec = 6972; // 01:56:12

    function renderPos() {
      const clamped = Math.max(0, Math.min(100, pct));
      fill.style.width = `${clamped}%`;
      head.style.left = `${clamped}%`;
      const sec = Math.floor((clamped / 100) * totalSec);
      const h = String(Math.floor(sec / 3600)).padStart(2, "0");
      const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
      const s = String(sec % 60).padStart(2, "0");
      posLabel.textContent = `${h}:${m}:${s}`;
    }

    if (playBtn) {
      playBtn.addEventListener("click", () => {
        playing = !playing;
        playBtn.textContent = playing ? "||" : ">";
        stateLabel.textContent = playing ? "VIDEOTOOLBOX · ACTIVE" : "PAUSED · FRAME LOCKED";
      });
    }

    if (hudBtn && telemetry) {
      hudBtn.addEventListener("click", () => {
        const active = hudBtn.classList.toggle("active");
        telemetry.classList.toggle("hidden", !active);
      });
    }

    if (pinBtn) {
      pinBtn.addEventListener("click", () => {
        pinBtn.classList.toggle("active");
      });
    }

    if (abBtn && abSpan) {
      abBtn.addEventListener("click", () => {
        const active = abBtn.classList.toggle("active");
        abSpan.classList.toggle("visible", active);
      });
    }

    if (track) {
      track.addEventListener("click", (ev) => {
        const rect = track.getBoundingClientRect();
        pct = ((ev.clientX - rect.left) / rect.width) * 100;
        renderPos();
      });
    }

    setInterval(() => {
      if (!playing) return;
      pct += 0.08;
      if (abSpan && abSpan.classList.contains("visible") && pct >= 48) {
        pct = 22;
      } else if (pct >= 100) {
        pct = 0;
      }
      renderPos();
    }, 300);
  }

  function initCliInstallCommand() {
    const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
    const base = isHttp
      ? new URL("./", window.location.href).href.replace(/\/+$/, "")
      : "https://velo-player-vert.vercel.app";
    const scriptUrl = `${base}/install.sh`;
    const cmd = `curl -fsSL ${scriptUrl} | bash`;

    ["cli-install-cmd", "cli-install-cmd-2"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = cmd;
    });
    const inspectLink = document.getElementById("inspect-script-link");
    if (inspectLink) {
      inspectLink.href = scriptUrl;
    }
  }

  function initCopyButtons() {
    document.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-copy-target");
        const target = id ? document.getElementById(id) : null;
        if (target) {
          copyText(target.textContent.trim(), btn);
        }
      });
    });
  }

  async function hydrateReleases() {
    const repo = detectGitHubRepo();
    const navGitHub = document.getElementById("nav-github");
    const releasesBtn = document.getElementById("releases-btn");
    const downloadBtn = document.getElementById("download-btn");
    const downloadMeta = document.getElementById("download-meta");
    const navVersion = document.getElementById("nav-version");
    const metaVersion = document.getElementById("meta-version");
    const metaSize = document.getElementById("meta-size");
    const metaSha = document.getElementById("meta-sha");
    const copyShaBtn = document.getElementById("copy-sha-btn");
    const releaseFeed = document.getElementById("release-feed");

    if (!repo) {
      return;
    }

    const repoUrl = `https://github.com/${repo}`;
    const releasesUrl = `${repoUrl}/releases`;
    if (navGitHub) navGitHub.href = repoUrl;
    if (releasesBtn) releasesBtn.href = releasesUrl;

    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=6`, {
        headers: { Accept: "application/vnd.github+json" }
      });
      if (!res.ok) {
        throw new Error(`GitHub API ${res.status}`);
      }
      const releases = await res.json();
      if (!Array.isArray(releases) || releases.length === 0) {
        if (releaseFeed) {
          releaseFeed.innerHTML = `
            <div class="release-card">
              <div class="release-meta mono">
                <span class="release-tag">UNRELEASED</span>
                <span class="muted">${escapeHtml(repo)}</span>
              </div>
              <p class="release-body">No GitHub Releases published yet. Push a tag such as <code>v0.1.0</code> to build and publish the Apple Silicon DMG automatically.</p>
            </div>
          `;
        }
        return;
      }

      const latest = releases.find((r) => !r.draft && !r.prerelease) || releases[0];
      const tag = latest.tag_name || "v0.1.0";
      const dmgAsset = (latest.assets || []).find((a) => a.name && a.name.endsWith(".dmg"));
      const shaAsset = (latest.assets || []).find((a) => a.name === "SHA256SUMS.txt");

      if (navVersion) navVersion.textContent = tag;
      if (metaVersion) metaVersion.textContent = tag;

      if (dmgAsset && downloadBtn) {
        downloadBtn.href = dmgAsset.browser_download_url;
        if (downloadMeta) {
          downloadMeta.textContent = `${tag} · ${formatBytes(dmgAsset.size)}`;
        }
        if (metaSize) {
          metaSize.textContent = formatBytes(dmgAsset.size);
        }
      } else if (downloadBtn) {
        downloadBtn.href = latest.html_url || releasesUrl;
      }

      // Extract SHA-256 from release body or SHA256SUMS.txt asset
      let fullSha = "";
      if (latest.body) {
        const match = latest.body.match(/\b([a-fA-F0-9]{64})\b/);
        if (match) fullSha = match[1];
      }
      if (!fullSha && shaAsset) {
        try {
          const shaRes = await fetch(shaAsset.browser_download_url);
          if (shaRes.ok) {
            const text = await shaRes.text();
            const match = text.match(/\b([a-fA-F0-9]{64})\b/);
            if (match) fullSha = match[1];
          }
        } catch {
          // Cross-origin redirect on raw GitHub asset; fallback to release body or asset link
        }
      }

      if (fullSha && metaSha && copyShaBtn) {
        metaSha.textContent = `${fullSha.slice(0, 12)}…${fullSha.slice(-6)}`;
        copyShaBtn.addEventListener("click", () => {
          copyText(fullSha, copyShaBtn, copyShaBtn.querySelector(".copy-hint"));
        });
      } else if (shaAsset && metaSha && copyShaBtn) {
        metaSha.textContent = "View SHA256SUMS.txt";
        copyShaBtn.addEventListener("click", () => {
          window.open(shaAsset.browser_download_url, "_blank", "noopener");
        });
      }

      if (releaseFeed) {
        releaseFeed.innerHTML = releases
          .filter((r) => !r.draft)
          .map((r) => {
            const assetsHtml = (r.assets || [])
              .map(
                (a) =>
                  `<a class="asset-link mono" href="${escapeHtml(a.browser_download_url)}">${escapeHtml(a.name)} (${formatBytes(a.size)})</a>`
              )
              .join("");
            const body = (r.body || "Automated Apple Silicon release build.").trim();
            return `
              <article class="release-card">
                <div class="release-meta mono">
                  <span class="release-tag">${escapeHtml(r.tag_name)}</span>
                  <span class="muted">${escapeHtml(formatDate(r.published_at))}</span>
                </div>
                <p class="release-body">${escapeHtml(body)}</p>
                ${assetsHtml ? `<div class="release-assets">${assetsHtml}</div>` : ""}
              </article>
            `;
          })
          .join("");
      }
    } catch (err) {
      if (releaseFeed) {
        releaseFeed.innerHTML = `
          <div class="release-card">
            <div class="release-meta mono">
              <span class="release-tag">GITHUB RELEASES</span>
              <span class="muted">${escapeHtml(repo)}</span>
            </div>
            <p class="release-body">Visit <a class="asset-link mono" href="${escapeHtml(releasesUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(releasesUrl)}</a> to download the latest Apple Silicon DMG.</p>
          </div>
        `;
      }
      console.warn("VELO release hydration note:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initInteractivePreview();
    initCliInstallCommand();
    initCopyButtons();
    hydrateReleases();
  });
})();

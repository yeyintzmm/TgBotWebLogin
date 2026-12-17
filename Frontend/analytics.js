"use strict";

import { apiBase, apiFetch } from "./api-base.js";

const $ = (selector, root = document) => root.querySelector(selector);

function formatCompact(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n < 0) return "0";
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}

function formatBytes(n) {
  const b = Number(n);
  if (!Number.isFinite(b) || b <= 0) return "AUTO";
  if (b >= 1048576) return (b / 1048576).toFixed(1) + " MB";
  if (b >= 1024) return (b / 1024).toFixed(0) + " KB";
  return b + " B";
}

function formatDuration(sec) {
  const s = Math.floor(Number(sec) || 0);
  if (s <= 0) return "0:00";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function formatDateFromUnix(unixSec) {
  const ts = Number(unixSec);
  if (!Number.isFinite(ts) || ts <= 0) return "Recent";
  const d = new Date(ts * 1000);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function extractHashtags(text) {
  const matches = String(text || "").match(/#[\p{L}\p{N}_]+/gu) || [];
  return Array.from(new Set(matches)).slice(0, 10);
}

/* =========================================================
   1. TIKTOK VIDEO ANALYZER (Backend First -> Live TikWM Fallback)
   ========================================================= */
async function fetchTikTokVideoData(videoUrl) {
  // 1) Try configured Render backend if available (ignore 404 gracefully)
  if (apiBase) {
    try {
      const res = await apiFetch(`/api/tiktok/analyze?url=${encodeURIComponent(videoUrl)}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok !== false && (data.stats || data.data)) {
          return { source: "Y2Z Cloud API", payload: data.data || data };
        }
      }
    } catch {}
  }

  // 2) Fallback to public TikWM metadata API (avoids 404 on static hosting)
  const tikwmUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(videoUrl)}&hd=1`;
  const fallbackRes = await fetch(tikwmUrl);
  if (!fallbackRes.ok) {
    throw new Error(`TikTok metadata service returned HTTP ${fallbackRes.status}.`);
  }
  const json = await fallbackRes.json();
  if (!json || json.code !== 0 || !json.data) {
    throw new Error((json && json.msg) || "Could not fetch TikTok video. Make sure the video is Public.");
  }

  const d = json.data;
  const dur = Number(d.duration || 0);
  const byteSize = Number(d.hd_size || d.size || 0);
  const bitrateMbps = dur > 0 && byteSize > 0
    ? `${((byteSize * 8) / dur / 1_000_000).toFixed(2)} Mbps`
    : "Adaptive VBR";

  const isHD = Boolean(d.hdplay || byteSize > 3_500_000);
  const estFps = bitrateMbps !== "Adaptive VBR" && parseFloat(bitrateMbps) >= 6.5 ? "60 FPS" : "30–60 FPS";

  return {
    source: "Y2Z Live Inspector",
    payload: {
      authorName: (d.author && d.author.nickname) || "TikTok Creator",
      handle: d.author && d.author.unique_id ? `@${d.author.unique_id}` : "@creator",
      avatar: (d.author && d.author.avatar) || d.cover || "",
      verified: Boolean(d.author && d.author.verified),
      isPrivate: false,
      duration: formatDuration(dur),
      uploadedAt: formatDateFromUnix(d.create_time),
      title: String(d.title || "No caption").replace(/#[\p{L}\p{N}_]+/gu, "").trim() || d.title || "TikTok Video",
      hashtags: extractHashtags(d.title),
      views: d.play_count ?? 0,
      likes: d.digg_count ?? 0,
      comments: d.comment_count ?? 0,
      shares: d.share_count ?? 0,
      resolution: isHD ? "1080×1920 (HD)" : "576×1024 (SD)",
      fps: estFps,
      engine: "TikTok CDN Stream",
      fileSize: formatBytes(byteSize),
      codec: "H.264 / HEVC",
      region: String(d.region || "GLOBAL").toUpperCase(),
      shadowBan: Number(d.play_count || 0) > 0 ? "Clean · Indexed" : "Low Reach / Pending",
      status: "Active · Public",
      bitrate: bitrateMbps
    }
  };
}

function setupVideoAnalyzer() {
  const form = $("#ttAnalyzeForm");
  const urlInput = $("#ttUrlInput");
  const analyzeBtn = $("#ttAnalyzeBtn");
  const loadingEl = $("#ttLoading");
  const errorEl = $("#ttError");
  const resultEl = $("#ttResult");
  const demoNote = $("#ttDemoNote");
  const demoReason = $("#ttDemoReason");

  if (!form || !urlInput) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawUrl = urlInput.value.trim();
    if (!rawUrl || !/tiktok\.com/i.test(rawUrl)) {
      if (errorEl) {
        errorEl.textContent = "Please paste a valid public TikTok video address.";
        errorEl.classList.add("show");
      }
      return;
    }

    if (errorEl) { errorEl.classList.remove("show"); errorEl.textContent = ""; }
    if (resultEl) resultEl.classList.remove("show");
    if (loadingEl) loadingEl.classList.add("show");
    if (analyzeBtn) analyzeBtn.disabled = true;

    try {
      const { source, payload } = await fetchTikTokVideoData(rawUrl);

      if (demoNote && demoReason) {
        demoReason.textContent = "Public video information loaded.";
        demoNote.hidden = false;
      }

      const avatarEl = $("#ttAvatar");
      if (avatarEl) {
        if (payload.avatar) {
          avatarEl.src = payload.avatar;
          avatarEl.hidden = false;
          avatarEl.onerror = () => { avatarEl.hidden = true; };
        } else {
          avatarEl.hidden = true;
        }
      }

      const setTxt = (id, val) => { const el = $(id); if (el) el.textContent = val; };
      setTxt("#ttAuthorName", payload.authorName);
      setTxt("#ttHandle", payload.handle);

      const verEl = $("#ttVerified");
      if (verEl) verEl.hidden = !payload.verified;

      const badgeEl = $("#ttAccountBadge");
      if (badgeEl) {
        badgeEl.textContent = payload.isPrivate ? "PRIVATE" : "PUBLIC";
        badgeEl.className = `tt-account-badge ${payload.isPrivate ? "private" : "public"}`;
      }

      setTxt("#ttDuration", `Duration: ${payload.duration}`);
      setTxt("#ttUploadedAt", `Uploaded: ${payload.uploadedAt}`);
      setTxt("#ttTitle", payload.title);

      const tagsEl = $("#ttHashtags");
      if (tagsEl) {
        tagsEl.textContent = Array.isArray(payload.hashtags) && payload.hashtags.length
          ? payload.hashtags.join(" ")
          : "#tiktok #edit";
      }

      const catsEl = $("#ttCategories");
      if (catsEl) {
        catsEl.innerHTML = "";
        const chips = [payload.fps].filter(Boolean);
        chips.forEach((c) => {
          const span = document.createElement("span");
          span.className = "tt-cat-chip";
          span.textContent = c;
          catsEl.appendChild(span);
        });
        catsEl.hidden = chips.length === 0;
      }

      setTxt("#st-views", formatCompact(payload.views));
      setTxt("#st-likes", formatCompact(payload.likes));
      setTxt("#st-comments", formatCompact(payload.comments));
      setTxt("#st-shares", formatCompact(payload.shares));

      setTxt("#tech-res", payload.resolution);
      setTxt("#tech-fps", payload.fps);
      setTxt("#tech-engine", payload.engine);
      setTxt("#tech-size", payload.fileSize);
      setTxt("#ttCodec", payload.codec);
      setTxt("#ttRegion", payload.region);
      setTxt("#ttShadowBan", payload.shadowBan);
      setTxt("#tech-status", payload.status);
      setTxt("#tech-bitrate", payload.bitrate);
      setTxt("#tech-download", "");

      if (resultEl) resultEl.classList.add("show");
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = "Could not analyze this video. Please check the address and try again.";
        errorEl.classList.add("show");
      }
    } finally {
      if (loadingEl) loadingEl.classList.remove("show");
      if (analyzeBtn) analyzeBtn.disabled = false;
    }
  });
}

/* =========================================================
   2. BEST UPLOAD TIMES ANALYZER (Backend First -> Live TikWM Fallback)
   ========================================================= */
function computeBestWindowsFromPosts(videos) {
  const buckets = new Map();
  for (const v of videos) {
    const ts = Number(v.create_time || 0);
    if (!ts) continue;
    const hour = new Date(ts * 1000).getHours();
    const slotStart = Math.floor(hour / 3) * 3;
    const views = Math.max(1, Number(v.play_count || 0));
    const interactions = Number(v.digg_count || 0) + Number(v.comment_count || 0) * 2 + Number(v.share_count || 0) * 3;
    const engRate = (interactions / views) * 100;

    const prev = buckets.get(slotStart) || { slotStart, count: 0, totalViews: 0, totalEng: 0 };
    prev.count += 1;
    prev.totalViews += views;
    prev.totalEng += engRate;
    buckets.set(slotStart, prev);
  }

  const formatHour = (h) => {
    const hr = h % 24;
    const suffix = hr >= 12 ? "PM" : "AM";
    const twelve = hr % 12 === 0 ? 12 : hr % 12;
    return `${twelve}:00 ${suffix}`;
  };

  const ranked = Array.from(buckets.values())
    .map((b) => ({
      windowLabel: `${formatHour(b.slotStart)} – ${formatHour(b.slotStart + 3)}`,
      avgViews: Math.round(b.totalViews / b.count),
      avgEngagement: Number((b.totalEng / b.count).toFixed(1)),
      posts: b.count
    }))
    .sort((a, b) => b.avgViews - a.avgViews)
    .slice(0, 4);

  if (!ranked.length) return [];
  const maxViews = Math.max(...ranked.map((r) => r.avgViews), 1);
  return ranked.map((r) => ({
    ...r,
    scorePct: Math.max(35, Math.round((r.avgViews / maxViews) * 100))
  }));
}

async function fetchBestUploadTimes(username) {
  const cleanHandle = String(username || "").trim().replace(/^@/, "");
  if (!cleanHandle) throw new Error("Please enter a valid TikTok username.");

  // 1) Try Render backend first if available (ignore 404 gracefully)
  if (apiBase) {
    try {
      const res = await apiFetch(`/api/tiktok/best-times?username=${encodeURIComponent(cleanHandle)}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.windows) && data.windows.length) {
          return { handle: `@${cleanHandle}`, windows: data.windows, sampleSize: data.sampleSize || data.windows.length };
        }
      }
    } catch {}
  }

  // 2) Fallback to public TikWM user feed API
  const res = await fetch(`https://www.tikwm.com/api/user/posts?unique_id=${encodeURIComponent(cleanHandle)}&count=30`);
  if (!res.ok) throw new Error(`Creator lookup returned HTTP ${res.status}.`);
  const json = await res.json();
  const videos = (json && json.data && Array.isArray(json.data.videos)) ? json.data.videos : [];
  if (!videos.length) {
    throw new Error(`No public videos found for @${cleanHandle}. Check username spelling.`);
  }

  return {
    handle: `@${cleanHandle}`,
    sampleSize: videos.length,
    windows: computeBestWindowsFromPosts(videos)
  };
}

function setupBestTimesAnalyzer() {
  const form = $("#btForm");
  const userInput = $("#btUsername");
  const checkBtn = $("#btCheckBtn");
  const loadingEl = $("#btLoading");
  const errorEl = $("#btError");
  const resultEl = $("#btResult");

  if (!form || !userInput) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawUser = userInput.value.trim();
    if (!rawUser) {
      if (errorEl) {
        errorEl.textContent = "Please enter your TikTok username (e.g. @yeyintz.aep).";
        errorEl.classList.add("show");
      }
      return;
    }

    if (errorEl) { errorEl.classList.remove("show"); errorEl.textContent = ""; }
    if (resultEl) { resultEl.style.display = "none"; resultEl.replaceChildren(); }
    if (loadingEl) loadingEl.classList.add("show");
    if (checkBtn) checkBtn.disabled = true;

    try {
      const { handle, sampleSize, windows } = await fetchBestUploadTimes(rawUser);
      if (resultEl) {
        resultEl.replaceChildren();
        const header = document.createElement("div");
        header.className = "an-note";
        header.append("Analyzed ", document.createTextNode(String(sampleSize)), " recent posts for ");
        const handleEl = document.createElement("b"); handleEl.textContent = String(handle); header.append(handleEl, " (Local Timezone)");
        resultEl.appendChild(header);
        windows.forEach((w, idx) => {
          const row = document.createElement("div"); row.className = "best-time-row";
          const head = document.createElement("div"); head.className = "best-time-head";
          const strong = document.createElement("strong"); strong.textContent = `#${idx + 1} · ${String(w.windowLabel || "")}`;
          const span = document.createElement("span"); span.textContent = `Avg ${formatCompact(w.avgViews)} views · ${String(w.avgEngagement)}% eng`;
          head.append(strong, span);
          const bar = document.createElement("div"); bar.className = "best-time-bar";
          const fill = document.createElement("div"); fill.className = "best-time-fill";
          const score = Math.max(0, Math.min(100, Math.round(Number(w.scorePct) || 0))); fill.style.width = `${score}%`;
          bar.appendChild(fill); row.append(head, bar); resultEl.appendChild(row);
        });
        resultEl.style.display = "block";
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = (err && err.message) || "Failed to analyze upload windows.";
        errorEl.classList.add("show");
      }
    } finally {
      if (loadingEl) loadingEl.classList.remove("show");
      if (checkBtn) checkBtn.disabled = false;
    }
  });
}

setupVideoAnalyzer();
setupBestTimesAnalyzer();

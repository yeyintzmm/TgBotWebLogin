"use strict";

import { apiBase, apiFetch } from "./api-base.js";

const $ = (selector, root = document) => root.querySelector(selector);

const input = $("#fileInput");
const zone = $("#dropZone");
const dropZoneWrap = $("#dropZoneWrap");
const runBtn = $("#runBtn");
const clearBtn = $("#clearBtn");
const dlBtn = $("#dlBtn");
const ttAutoPostBtn = $("#ttAutoPostBtn");
const againBtn = $("#againBtn");
const cancelBtn = $("#cancelBtn");
const processingView = $("#processingView");
const engineError = $("#engineError");
const scanView = $("#scanView");
const scanNote = $("#scanNote");
const progressFill = $("#progressFill");
const progressPct = $("#progressPct");
const progressStage = $("#progressStage");
const procStatus = $("#procStatus");
const procLogEl = $("#procLog");
const logLineCountEl = $("#logLineCount");
const teleModeDescEl = $("#teleModeDesc");
const resultSummary = $("#resultSummary");
const h264Convert = $("#h264Convert");
const h264LabelText = $("#h264LabelText");
const modeInfoTitle = $("#localReencodePanel h2");
const modeInfoList = $("#localReencodePanel ul");
const profSettingsBtn = $("#prof-settings-btn");

const scan = {
  size: $("#sv-size"),
  res: $("#sv-res"),
  dur: $("#sv-dur"),
  codec: $("#sv-codec"),
  health: $("#sv-health")
};
const limitFill = $("#limitFill");
const limitText = $("#limitText");
const tierUserEl = $("#tier-user");
const heroDateEl = $("#hero-date");
const heroLoginEl = $("#hero-login");
const kpiPatchesEl = $("#kpi-patches");
const kpiUsersEl = $("#kpi-users");
const kpiUsersFootEl = $("#kpi-users-foot");
const kpiTodayEl = $("#kpi-today");
const kpiTodayFootEl = $("#kpi-today-foot");
const engDot = $("#eng-dot");
const engText = $("#eng-text");
const engVersion = $("#eng-version");
const engUptime = $("#eng-uptime");
const engLast = $("#eng-last");

const ACCOUNT_HANDLE = "";
const OWNER_TG_ID = "6010873017";
const DEFAULT_LIMIT_MB = 90;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const MAX_JOB_WAIT_MS = 12 * 60 * 1000;
let limitMB = DEFAULT_LIMIT_MB;
const ALLOWED_EXTENSIONS = [".mp4", ".mov", ".m4v"];

let file = null;
let detectedSourceCodec = "H.264";
let objectUrl = null;
let outputUrl = null;
let outputCreatedAt = 0;
let outputName = "";
let abortCtrl = null;
let progressTimer = null;
let currentProgress = 0;
let activeEngineHeaders = {};
let running = false;
let selectedEngineMode = "original";
let botUsernameCache = "";

const PATCH_LIMIT = { free: 3, plus: 10, pro: null };
const TIER_MB_LIMIT = { free: 90, plus: 250, pro: 500 };

let currentUser = null;
let loggedIn = false;
let usage = { used: 0, limit: PATCH_LIMIT.free, remaining: PATCH_LIMIT.free };

function setupNavScrollSpy() {
  const navLinks = Array.from(document.querySelectorAll(".nav-pill-group .nav-link"));
  if (!navLinks.length) return;

  const setActiveNav = (targetId) => {
    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.navTarget === targetId);
    });
  };

  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetId = link.dataset.navTarget;
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl) {
        e.preventDefault();
        setActiveNav(targetId);
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        try { history.replaceState(null, "", `#${targetId}`); } catch {}
      }
    });
  });

  const sections = navLinks
    .map((l) => document.getElementById(l.dataset.navTarget || ""))
    .filter(Boolean);

  window.addEventListener("scroll", () => {
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
    if (atBottom && sections.length) {
      setActiveNav(sections[sections.length - 1].id);
      return;
    }
    let currentId = sections[0] ? sections[0].id : "optimizer";
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= 140) {
        currentId = sec.id;
      }
    }
    setActiveNav(currentId);
  }, { passive: true });
}

function setDownloadVisible(visible, enabled = false, label = "Download Optimized Video") {
  if (dlBtn) {
    dlBtn.hidden = !visible;
    dlBtn.style.display = visible ? "" : "none";
    dlBtn.disabled = !enabled;
    dlBtn.textContent = label;
    if (!visible || !enabled) dlBtn.classList.remove("pulse");
  }
  if (ttAutoPostBtn) {
    ttAutoPostBtn.hidden = !visible;
    ttAutoPostBtn.style.display = visible ? "" : "none";
    ttAutoPostBtn.disabled = !enabled;
  }
}

function updateTelemetryStep(activeKey) {
  const order = ["connect", "upload", "ai", "encode"];
  const targetIdx = order.indexOf(activeKey);
  document.querySelectorAll("#telemetrySteps .step-row").forEach((row) => {
    const key = row.dataset.step;
    const idx = order.indexOf(key);
    row.classList.remove("active", "done");
    if (activeKey === "complete") {
      row.classList.add("done");
    } else if (idx >= 0 && targetIdx >= 0) {
      if (idx < targetIdx) row.classList.add("done");
      else if (idx === targetIdx) row.classList.add("active");
    }
  });
}

function getEngineUrl() {
  const raw = String(window.HF_VIDEO_ENHANCE_URL || "https://yeyintz-enchantvd.hf.space").trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function runBrowserMemoryCleanup(force = false) {
  if (running && !force) return;
  if (objectUrl) {
    try { URL.revokeObjectURL(objectUrl); } catch {}
    objectUrl = null;
  }
  if (outputUrl && (force || (Date.now() - outputCreatedAt >= CLEANUP_INTERVAL_MS))) {
    try { URL.revokeObjectURL(outputUrl); } catch {}
    outputUrl = null;
    outputCreatedAt = 0;
    if (dlBtn && !dlBtn.hidden) setDownloadVisible(true, false, "Expired (Re-optimize)");
    if (resultSummary && !resultSummary.hidden) {
      resultSummary.textContent = "Temporary video memory cleared after 10 mins to prevent browser crash.";
    }
  }
  if (procLogEl && procLogEl.children.length > 40) {
    while (procLogEl.children.length > 20) procLogEl.removeChild(procLogEl.firstChild);
  }
  try { sessionStorage.removeItem("tg_oidc_state"); } catch {}
}

setInterval(() => runBrowserMemoryCleanup(false), CLEANUP_INTERVAL_MS);
window.addEventListener("pagehide", () => runBrowserMemoryCleanup(true));

function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return "0 B";
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + " GB";
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
  if (n >= 1024) return (n / 1024).toFixed(0) + " KB";
  return n + " B";
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "UNKNOWN";
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function extensionOf(name) {
  const match = String(name || "").toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
}

function baseName(name) {
  return String(name || "video").replace(/\.[^.]+$/, "");
}

function outputNameFor(originalName = "video") {
  const base = baseName(originalName).replace(/[^a-z0-9._-]+/gi, "-").replace(/-+/g, "-").slice(0, 48) || "video";
  const handle = ACCOUNT_HANDLE.replace(/^@/, "") || "y2z";
  const tag = selectedEngineMode === "ffmpeg" ? "120FPS-PRO" : "60FPS-AI";
  return `${handle}-${base}-${tag}.mp4`;
}

function getUserDisplayName(user) {
  if (!user) return "Guest (Not logged in)";
  if (user.username) return "@" + String(user.username).replace(/^@/, "");
  const fullName = [user.first_name, user.last_name, user.name].filter(Boolean).join(" ").trim();
  if (fullName) return fullName;
  if (user.display_name) return user.display_name;
  const uid = user.id || user.sub;
  return uid ? `User #${uid}` : "Telegram User";
}

function getUserFullName(user) {
  if (!user) return "Guest Creator";
  const full = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return full || user.name || user.display_name || getUserDisplayName(user);
}

async function safeParseJson(res, offlineHint = "GPU Server is offline or unreachable. Check Kaggle Notebook.") {
  const text = await res.text();
  if (!res.ok) {
    if (text.trim().startsWith("<")) throw new Error(`${offlineHint} (HTTP ${res.status})`);
    try {
      const parsedErr = JSON.parse(text);
      throw new Error(parsedErr.error || parsedErr.detail || `${offlineHint} (${res.status})`);
    } catch (e) {
      if (e instanceof SyntaxError) throw new Error(`${offlineHint} (${res.status})`);
      throw e;
    }
  }
  if (text.trim().startsWith("<")) throw new Error(offlineHint);
  try { return JSON.parse(text); } catch { throw new Error("Invalid JSON response received from GPU server."); }
}

function setEngineError(message) {
  if (!engineError) return;
  if (!message) { engineError.hidden = true; engineError.textContent = ""; return; }
  engineError.textContent = String(message).replace(/https?:\/\/\S+/gi, "").trim();
  engineError.hidden = !engineError.textContent;
}

function showScanNote(message) {
  if (!scanNote) return;
  scanNote.textContent = message;
  scanNote.hidden = !message;
}
function hideScanNote() { showScanNote(""); }
function clearEngineError() { setEngineError(""); }

function setLimit(usedMB) {
  const u = Number.isFinite(usedMB) ? usedMB : 0;
  const pct = limitMB > 0 ? Math.min(100, (u / limitMB) * 100) : 0;
  if (limitFill) limitFill.style.width = pct + "%";
  const modeTag = selectedEngineMode === "ffmpeg" ? "120 FPS" : "60 FPS";
  if (limitText) limitText.textContent = `${u.toFixed(1)} MB / ${limitMB > 0 ? limitMB + " MB" : "Unlimited"} · ${modeTag}`;
}

function switchEngineMode(mode) {
  selectedEngineMode = mode === "ffmpeg" ? "ffmpeg" : "original";
  document.querySelectorAll(".eng-tab").forEach((btn) => {
    const active = btn.dataset.engineMode === selectedEngineMode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  if (teleModeDescEl) {
    teleModeDescEl.textContent = selectedEngineMode === "ffmpeg"
      ? "120 FPS smooth-motion enhancement"
      : "60 FPS quick clarity enhancement";
  }
  if (modeInfoTitle && modeInfoList) {
    if (selectedEngineMode === "ffmpeg") {
      modeInfoTitle.textContent = "120 FPS · Smoother Motion";
      modeInfoList.innerHTML = `
        <li><b>120 FPS</b> · Smoother motion in fast scenes</li>
        <li><b>Enhanced clarity</b> · Refined detail and natural color</li>
        <li>Processing may take longer than 60 FPS</li>
      `;
    } else {
      modeInfoTitle.textContent = "60 FPS · Quick Clarity";
      modeInfoList.innerHTML = `
        <li><b>60 FPS</b> · Faster processing for everyday videos</li>
        <li><b>Enhanced clarity</b> · Cleaner detail and natural color</li>
        <li>Best choice when processing speed matters</li>
      `;
    }
  }
  setLimit(file ? file.size / (1024 * 1024) : 0);
}

function log(msg, cls = "") {
  // Technical encoder details, host names, and URLs are intentionally not shown in the user interface.
  if (!procLogEl || document.documentElement.dataset.simpleUi === "true") return;
  const line = document.createElement("div");
  line.className = "log-line" + (cls ? " " + cls : "");
  const stamp = new Date().toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  line.textContent = `[${stamp}] ${msg}`;
  procLogEl.appendChild(line);
  procLogEl.scrollTop = procLogEl.scrollHeight;
  if (logLineCountEl) logLineCountEl.textContent = `${procLogEl.children.length} EVENTS`;
}

function clearLog() {
  if (procLogEl) procLogEl.textContent = "";
  if (logLineCountEl) logLineCountEl.textContent = "READY";
}

function renderLiveStats(stats = {}) {
  const s = stats.stats || stats;
  if (kpiPatchesEl) kpiPatchesEl.textContent = String(s.totalOptimizations ?? s.total_optimizations ?? s.total_patches ?? s.patches ?? 0);
  if (kpiUsersEl) kpiUsersEl.textContent = String(s.usersRegistered ?? s.total_users ?? s.users ?? s.accounts ?? 0);
  if (kpiUsersFootEl) kpiUsersFootEl.textContent = s.usersFoot || "TELEGRAM SYNCED ACCOUNTS";
  if (kpiTodayEl) kpiTodayEl.textContent = String(s.optimizationsToday ?? s.today_optimizations ?? s.today_patches ?? 0);
  if (kpiTodayFootEl) kpiTodayFootEl.textContent = s.todayFoot || "TODAY (UTC)";
}

function renderEngineStatus() {
  if (engDot) engDot.classList.remove("off");
  if (engText) engText.textContent = "READY";
  if (engVersion) engVersion.textContent = "Y2Z ENGINE v2.1";
  if (engUptime) engUptime.textContent = "READY";
  if (engLast) engLast.textContent = "Video enhancement available";
}

function renderHeroLogin() {
  if (!heroLoginEl) return;
  heroLoginEl.innerHTML = "";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = loggedIn ? "btn btn-ghost" : "btn btn-run";
  btn.id = loggedIn ? "heroLogoutBtn" : "heroLoginBtn";
  btn.textContent = loggedIn ? "Logout" : "Login with Telegram";
  btn.addEventListener("click", () => {
    if (loggedIn) { void logout(); } else { void setupTelegramLogin(); }
  });
  heroLoginEl.appendChild(btn);
}

/* Render Unified Profile Card (TG User Data + Website User Data) */
function renderProfileSection(user, tier, u) {
  const avatarImg = $("#prof-avatar-img");
  const avatarFallback = $("#prof-avatar-fallback");
  const onlineRing = $("#prof-online-ring");
  const tgBadge = $("#prof-tg-badge");
  const tierPill = $("#prof-tier-pill");
  const fullNameEl = $("#prof-fullname");
  const usernameEl = $("#prof-username");
  const copyIdBtn = $("#prof-copy-id");
  const tgIdEl = $("#prof-tg-id");
  const authSourceEl = $("#prof-auth-source");

  const quotaTextEl = $("#prof-quota-text");
  const quotaFillEl = $("#prof-quota-fill");
  const quotaRemEl = $("#prof-quota-rem");
  const maxSizeEl = $("#prof-max-size");
  const maxEngineEl = $("#prof-max-engine");
  const bitrateSpecEl = $("#prof-bitrate-spec");

  const loginCta = $("#prof-login-cta");
  const upgradeCta = $("#prof-upgrade-cta");
  const refreshBtn = $("#prof-refresh-btn");
  const logoutProfBtn = $("#prof-logout-btn");

  const tierKey = String((tier && tier.tier) || "free").toLowerCase();
  const tierLabel = ((tier && tier.tierLabel) || tierKey).toUpperCase();
  const maxMB = Number(tier && tier.tierMB) || TIER_MB_LIMIT[tierKey] || DEFAULT_LIMIT_MB;
  const used = Number((u && u.used) || 0);
  const limit = u ? u.limit : PATCH_LIMIT.free;

  if (tierPill) {
    tierPill.textContent = `${tierLabel} TIER`;
    tierPill.className = `prof-chip tier-pill ${tierKey}`;
  }

  if (maxSizeEl) maxSizeEl.textContent = `${maxMB} MB`;
  if (maxEngineEl) {
    maxEngineEl.textContent = tierKey === "free" ? "60 FPS quick clarity" : "60 / 120 FPS choices";
  }
  if (bitrateSpecEl) bitrateSpecEl.textContent = "Clear, natural-looking video";

  if (limit === null) {
    if (quotaTextEl) quotaTextEl.textContent = `${used} Used Today · Unlimited`;
    if (quotaFillEl) quotaFillEl.style.width = "100%";
    if (quotaRemEl) quotaRemEl.textContent = "Unlimited daily optimizations";
  } else {
    const safeLimit = Math.max(1, Number(limit) || 3);
    const rem = Math.max(0, Number(u && u.remaining !== null && u.remaining !== undefined ? u.remaining : safeLimit - used));
    const pct = Math.min(100, Math.round((used / safeLimit) * 100));
    if (quotaTextEl) quotaTextEl.textContent = `${used} / ${safeLimit} Used Today`;
    if (quotaFillEl) quotaFillEl.style.width = `${pct}%`;
    if (quotaRemEl) quotaRemEl.textContent = `${rem} optimization${rem === 1 ? "" : "s"} remaining`;
  }

  if (!user) {
    if (avatarImg) { avatarImg.hidden = true; avatarImg.removeAttribute("src"); }
    if (avatarFallback) { avatarFallback.hidden = false; avatarFallback.textContent = "?"; }
    if (onlineRing) onlineRing.classList.add("offline");
    if (tgBadge) { tgBadge.textContent = "GUEST SESSION"; tgBadge.classList.remove("verified"); }
    if (fullNameEl) fullNameEl.textContent = "Guest Creator";
    if (usernameEl) usernameEl.textContent = "@not_connected";
    if (copyIdBtn) copyIdBtn.hidden = true;
    if (authSourceEl) authSourceEl.textContent = "Login with Telegram to sync your profile, daily quota, and VIP plan.";
    if (loginCta) loginCta.hidden = false;
    if (upgradeCta) upgradeCta.hidden = true;
    if (refreshBtn) refreshBtn.hidden = true;
    if (logoutProfBtn) logoutProfBtn.hidden = true;
    if (profSettingsBtn) profSettingsBtn.hidden = true;
    return;
  }

  const fullName = getUserFullName(user);
  const handle = user.username ? `@${String(user.username).replace(/^@/, "")}` : "Telegram Account";
  const uid = String(user.id || user.sub || user.telegram_id || "");
  const photoUrl = user.photo_url || user.avatar || "";

  if (photoUrl && avatarImg) {
    avatarImg.src = photoUrl;
    avatarImg.hidden = false;
    avatarImg.onerror = () => {
      avatarImg.hidden = true;
      if (avatarFallback) {
        avatarFallback.hidden = false;
        avatarFallback.textContent = fullName.replace(/^@/, "").slice(0, 1).toUpperCase() || "Y";
      }
    };
    if (avatarFallback) avatarFallback.hidden = true;
  } else {
    if (avatarImg) avatarImg.hidden = true;
    if (avatarFallback) {
      avatarFallback.hidden = false;
      avatarFallback.textContent = fullName.replace(/^@/, "").slice(0, 1).toUpperCase() || "Y";
    }
  }

  if (onlineRing) onlineRing.classList.remove("offline");
  if (tgBadge) { tgBadge.textContent = "TG VERIFIED"; tgBadge.classList.add("verified"); }
  if (fullNameEl) fullNameEl.textContent = fullName;
  if (usernameEl) usernameEl.textContent = handle;

  if (copyIdBtn && tgIdEl && uid) {
    tgIdEl.textContent = uid;
    copyIdBtn.hidden = false;
    copyIdBtn.dataset.uid = uid;
  } else if (copyIdBtn) {
    copyIdBtn.hidden = true;
  }

  if (authSourceEl) {
    authSourceEl.textContent = `Connected via Telegram · Active Y2Z ${tierLabel} Membership`;
  }

  if (loginCta) loginCta.hidden = true;
  if (upgradeCta) {
    upgradeCta.hidden = tierKey === "pro";
    upgradeCta.textContent = tierKey === "plus" ? "Upgrade to Pro" : "Upgrade Plan";
  }
  if (refreshBtn) refreshBtn.hidden = false;
  if (logoutProfBtn) logoutProfBtn.hidden = false;
  if (profSettingsBtn) {
    const actualId = String(user.id || user.telegram_id || user.tg_id || "").trim();
    const backendConfirmed = user.is_owner === true || user.is_owner === 1 || String(user.is_owner).toLowerCase() === "true";
    const isOwner = actualId === OWNER_TG_ID && backendConfirmed;
    profSettingsBtn.hidden = !isOwner;
    profSettingsBtn.setAttribute("aria-hidden", String(!isOwner));
  }
}

function renderUsage(u = {}) {
  usage = {
    used: Number(u.used || 0),
    limit: u.limit === undefined ? PATCH_LIMIT.free : u.limit,
    remaining: u.remaining ?? null,
    resetAt: u.resetAt || null,
    ...u
  };
  const used = Number(usage.used || 0);
  const limit = usage.limit;
  const remaining = limit === null ? null : Number(usage.remaining ?? Math.max(0, Number(limit) - used));
  const usageCountEl = $("#usage-count");
  const usageTierLabel = $("#usage-tier-label");
  const usageAvatar = $("#usage-avatar");
  const navUsage = $("#nav-usage");
  const tierLabel = (currentUser && currentUser.tier && currentUser.tier.tierLabel) || "FREE";
  const displayName = getUserDisplayName(currentUser);

  if (usageCountEl) usageCountEl.textContent = String(used);
  if (usageAvatar) {
    usageAvatar.replaceChildren();
    if (currentUser && currentUser.photo_url) {
      try {
        const avatarUrl = new URL(currentUser.photo_url, window.location.origin);
        if (["http:", "https:"].includes(avatarUrl.protocol)) {
          const img = document.createElement("img");
          img.alt = "";
          img.src = avatarUrl.href;
          img.addEventListener("error", () => { usageAvatar.textContent = displayName.replace(/^@/, "").slice(0, 1).toUpperCase() || "?"; }, { once: true });
          usageAvatar.appendChild(img);
        } else throw new Error("Unsupported avatar URL");
      } catch { usageAvatar.textContent = displayName.replace(/^@/, "").slice(0, 1).toUpperCase() || "?"; }
    } else {
      usageAvatar.textContent = currentUser ? displayName.replace(/^@/, "").slice(0, 1).toUpperCase() : "?";
    }
  }
  if (usageTierLabel) usageTierLabel.textContent = displayName;
  if (navUsage) {
    navUsage.replaceChildren();
    const strong = document.createElement("b");
    const suffix = document.createTextNode(` · ${String(tierLabel).toUpperCase()}`);
    if (limit === null) {
      strong.textContent = "Unlimited";
      navUsage.append(strong);
    } else {
      const rem = remaining ?? Math.max(0, Number(limit) - used);
      strong.textContent = String(rem);
      navUsage.append(strong, document.createTextNode(`/${String(limit)}`));
    }
    navUsage.append(suffix);
  }
}

function renderTier(tier = {}) {
  const tierKey = tier.tier || "free";
  limitMB = Number(tier.tierMB) || TIER_MB_LIMIT[tierKey] || DEFAULT_LIMIT_MB;
  setLimit(file ? file.size / (1024 * 1024) : 0);

  document.querySelectorAll("[data-tier-cta]").forEach((b) => {
    if (!b.dataset.baseLabel) b.dataset.baseLabel = (b.textContent || "").trim();
    const key = b.dataset.tierCta || null;
    const mine = !!tierKey && key === tierKey && loggedIn;
    b.textContent = mine ? "Activated" : b.dataset.baseLabel;
    b.classList.toggle("activated", mine);
  });
}

function syncUploadAvailability() {
  const uploadDisabled = !loggedIn;
  if (input) { input.disabled = uploadDisabled; input.setAttribute("aria-disabled", String(uploadDisabled)); }
  if (zone) {
    zone.classList.toggle("login-required", uploadDisabled);
    zone.classList.toggle("upload-disabled", uploadDisabled);
    zone.setAttribute("aria-disabled", String(uploadDisabled));
    zone.title = uploadDisabled ? "Login with Telegram to upload a video" : "Drop your video here or click to browse";
  }
  if (dropZoneWrap) dropZoneWrap.classList.toggle("login-required", uploadDisabled);
  if (runBtn) runBtn.disabled = !loggedIn || running;
}

function renderUser(me = {}) {
  if (me.botUsername) botUsernameCache = me.botUsername;
  currentUser = me.user || null;
  loggedIn = !!currentUser;
  const tier = (currentUser && currentUser.tier) || {
    tier: "free", tierLabel: "Free", tierMB: DEFAULT_LIMIT_MB, tierRes: "1080p", tierFPS: 60, dailyLimit: PATCH_LIMIT.free
  };
  if (currentUser) currentUser.tier = tier;
  const resolvedUsage = me.usage || { used: 0, limit: tier.dailyLimit ?? PATCH_LIMIT.free, remaining: null };
  renderUsage(resolvedUsage);
  renderTier(tier);
  renderProfileSection(currentUser, tier, resolvedUsage);
  if (tierUserEl) tierUserEl.textContent = currentUser ? getUserDisplayName(currentUser) : "Guest";
  if (heroDateEl) {
    heroDateEl.textContent = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  }
  renderLiveStats(me || {});
  renderEngineStatus();
  renderHeroLogin();
  const loginBtn = $("#telegramLoginBtn");
  const logoutBtn = $("#logoutBtn");
  if (loginBtn) { loginBtn.hidden = loggedIn; loginBtn.disabled = false; }
  if (logoutBtn) logoutBtn.hidden = !loggedIn;
  syncUploadAvailability();
  if (loggedIn) closeTelegramLoginPrompt();
}

async function loadMe() {
  if (!apiBase) {
    renderUser({ user: null, logged_in: false, usage: { used: 0, limit: PATCH_LIMIT.free, remaining: PATCH_LIMIT.free } });
    return null;
  }
  try {
    const response = await apiFetch("/api/me", { cache: "no-store" });
    const me = await response.json();
    renderUser(me);
    return me;
  } catch {
    renderUser({ user: null, usage: { used: 0, limit: PATCH_LIMIT.free, remaining: PATCH_LIMIT.free } });
    return null;
  }
}

async function onTelegramAuth(authData) {
  try {
    const response = await apiFetch("/api/auth/telegram", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(authData || {})
    });
    const result = await response.json();
    if (!response.ok || result.ok === false) throw new Error(result.error || result.message || "Telegram login failed.");
    renderUser(result);
    setEngineError("");
    log("Logged in as " + getUserDisplayName(result.user), "ok");
  } catch (error) {
    setEngineError((error && error.message) || "Telegram login failed.");
  }
}

function telegramLoginNotice(message) {
  const note = document.createElement("p");
  note.className = "login-modal-note";
  note.textContent = message;
  return note;
}

function closeTelegramLoginPrompt() {
  const modal = $("#telegramLoginModal");
  if (!modal || !modal.classList.contains("show")) return;
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  if (typeof modal.close === "function" && modal.open) modal.close();
}

async function openTelegramLoginPrompt(message = "Continue with Telegram. Free users get 3 uploads per day.") {
  const modal = $("#telegramLoginModal");
  if (!modal) return;
  const sub = $("#telegramLoginSub");
  if (sub) sub.textContent = message;
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  if (typeof modal.showModal === "function" && !modal.open) modal.showModal();
  await mountTelegramLogin();
}

async function mountTelegramLogin() {
  const slot = $("#telegramLoginSlot");
  if (!slot) return;
  if (loggedIn) { closeTelegramLoginPrompt(); return; }
  if (!apiBase) {
    const message = "Login is temporarily unavailable. Please try again later.";
    slot.replaceChildren(telegramLoginNotice(message));
    setEngineError(message);
    return;
  }
  if (slot.dataset.ready === "1") { slot.hidden = false; return; }

  let config = {};
  try {
    const response = await apiFetch("/api/telegram-config", { cache: "no-store" });
    config = await response.json();
    if (config.botUsername) botUsernameCache = config.botUsername;
  } catch {}

  if (loggedIn) { closeTelegramLoginPrompt(); return; }
  const clientId = String(config.clientId || config.botId || "").trim();

  if (!clientId && (!config.configured || !config.botUsername)) {
    const message = "Telegram login is not available yet. Please try again later.";
    slot.replaceChildren(telegramLoginNotice(message));
    setEngineError(message);
    return;
  }

  if (clientId) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-run";
    btn.style.width = "100%";
    btn.textContent = "Continue with Telegram";
    btn.addEventListener("click", () => {
      const existing = document.getElementById("tg-oidc-sdk");
      if (!existing) {
        const sdk = document.createElement("script");
        sdk.id = "tg-oidc-sdk";
        sdk.src = "https://telegram.org/js/telegram-login.js";
        sdk.onload = () => launchTelegramOIDC(clientId);
        sdk.onerror = () => launchTelegramOIDC(clientId);
        document.head.appendChild(sdk);
      } else {
        launchTelegramOIDC(clientId);
      }
    });
    slot.replaceChildren(btn);
    slot.hidden = false;
    slot.dataset.ready = "1";
    return;
  }

  window.onTelegramAuth = onTelegramAuth;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://telegram.org/js/telegram-login.js";
  script.setAttribute("data-telegram-login", config.botUsername);
  script.setAttribute("data-size", "large");
  script.setAttribute("data-onauth", "onTelegramAuth(user)");
  script.setAttribute("data-request-access", "write");
  script.setAttribute("data-lang", "en");
  slot.replaceChildren(script);
  slot.hidden = false;
  slot.dataset.ready = "1";
}

function launchTelegramOIDC(clientId) {
  if (window.Telegram && window.Telegram.Login && typeof window.Telegram.Login.auth === "function") {
    window.Telegram.Login.auth(
      { client_id: Number(clientId) || clientId, request_access: ["write"], lang: "en" },
      (data) => {
        if (!data) { setEngineError("Telegram authorization cancelled or failed."); return; }
        void onTelegramAuth(data);
      }
    );
  } else {
    const redirectUri = encodeURIComponent(window.location.origin + window.location.pathname);
    const random = new Uint8Array(24);
    crypto.getRandomValues(random);
    const state = Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("tg_oidc_state", state);
    window.location.href = `https://oauth.telegram.org/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${redirectUri}&response_type=code&scope=openid%20profile&state=${state}`;
  }
}

async function checkOIDCRedirectCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return;
  const expectedState = sessionStorage.getItem("tg_oidc_state");
  const receivedState = params.get("state");
  sessionStorage.removeItem("tg_oidc_state");
  if (!expectedState || !receivedState || expectedState.length !== receivedState.length || !crypto.subtle || receivedState !== expectedState) {
    setEngineError("Telegram login could not be verified. Please try again.");
    window.history.replaceState({}, document.title, window.location.pathname);
    return;
  }
  const redirectUri = window.location.origin + window.location.pathname;
  window.history.replaceState({}, document.title, window.location.pathname);
  await onTelegramAuth({ code, redirect_uri: redirectUri, state: receivedState });
}

async function handleTierButtonClick(e) {
  const tierKey = e.currentTarget && e.currentTarget.dataset.tierCta;
  if (tierKey === "plus" || tierKey === "pro") {
    let botUser = botUsernameCache;
    if (!botUser && apiBase) {
      try {
        const res = await apiFetch("/api/telegram-config", { cache: "no-store" });
        const cfg = await res.json();
        botUser = cfg.botUsername || "";
      } catch {}
    }
    if (botUser) {
      window.open(`https://t.me/${botUser.replace(/^@/, "")}?start=buy_${tierKey}`, "_blank", "noopener");
      return;
    }
  }
  await setupTelegramLogin();
}

async function setupTelegramLogin() {
  if (loggedIn) { closeTelegramLoginPrompt(); return; }
  await openTelegramLoginPrompt();
}

async function openLoginForUpload() {
  const message = "Login with Telegram to upload. Free users get 3 uploads per day.";
  setEngineError(message);
  await openTelegramLoginPrompt(message);
}

async function logout() {
  if (apiBase) { try { await apiFetch("/api/logout", { method: "POST" }); } catch {} }
  const slot = $("#telegramLoginSlot");
  if (slot) { slot.hidden = true; slot.dataset.ready = ""; slot.replaceChildren(); }
  renderUser({ user: null, usage: { used: 0, limit: PATCH_LIMIT.free, remaining: PATCH_LIMIT.free } });
  resetUI();
  closeTelegramLoginPrompt();
}

function setProgress(p, _stage) {
  currentProgress = Math.max(0, Math.min(100, Number(p) || 0));
  if (progressFill) progressFill.style.width = currentProgress + "%";
  if (progressPct) progressPct.textContent = Math.round(currentProgress) + "%";
  if (progressStage) {
    progressStage.textContent = currentProgress >= 96 ? "Finishing your video…"
      : currentProgress >= 38 ? "Enhancing video clarity…"
      : currentProgress >= 8 ? "Preparing your video…" : "Getting ready…";
  }
  const track = $("#progressTrack");
  if (track) track.setAttribute("aria-valuenow", String(Math.round(currentProgress)));
}

function stopProgressCreep() {
  if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
}

function startProgressCreep(start, end, stage) {
  stopProgressCreep();
  currentProgress = Math.max(currentProgress, start);
  setProgress(currentProgress, stage);
  progressTimer = setInterval(() => {
    const gap = end - currentProgress;
    if (gap <= 0.2) return;
    currentProgress += Math.max(0.08, gap * 0.03);
    setProgress(Math.min(end, currentProgress), stage);
  }, 350);
}

/* Detect Original Video H.264 vs H.265 from MP4/MOV/M4V Sample Entry FourCC */
async function detectVideoCodec(f) {
  try {
    const chunkSize = 1.5 * 1024 * 1024;
    const slices = [f.slice(0, Math.min(f.size, chunkSize))];
    if (f.size > chunkSize) {
      slices.push(f.slice(Math.max(chunkSize, f.size - chunkSize), f.size));
    }
    const buffers = await Promise.all(slices.map((s) => s.arrayBuffer()));
    const decoder = new TextDecoder("latin1");
    let combined = "";
    for (const buf of buffers) {
      combined += decoder.decode(new Uint8Array(buf));
    }

    const hasHevc = /\b(hvc1|hev1|HEVC|H265)\b/.test(combined) || combined.includes("hvc1") || combined.includes("hev1");
    const hasAvc = /\b(avc1|avc3|H264|x264|X264)\b/.test(combined) || combined.includes("avc1") || combined.includes("avc3");
    const hasAv1 = combined.includes("av01");

    if (hasHevc && !hasAvc) return { codec: "H.265", label: "H.265 (HEVC)", short: "H.265" };
    if (hasAvc) return { codec: "H.264", label: "H.264 (AVC)", short: "H.264" };
    if (hasHevc) return { codec: "H.265", label: "H.265 (HEVC)", short: "H.265" };
    if (hasAv1) return { codec: "AV1", label: "AV1", short: "AV1" };
  } catch {}
  return { codec: "H.264", label: "H.264 / AUTO", short: "H.264" };
}

function syncCodecWithOriginal(codecInfo) {
  detectedSourceCodec = codecInfo.codec || "H.264";
  if (h264Convert) h264Convert.checked = false;
  if (h264LabelText) {
    h264LabelText.textContent = `Auto-Matched: ${codecInfo.label} (Check only to force H.264 re-encode)`;
  }
}

async function scanVideo(f) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(f);
    const vid = document.createElement("video");
    let settled = false;
    const finish = (meta) => {
      if (!settled) {
        settled = true;
        try { URL.revokeObjectURL(url); } catch {}
        vid.removeAttribute("src");
        vid.load();
        resolve(meta);
      }
    };
    vid.preload = "metadata";
    vid.src = url;
    vid.onloadedmetadata = () => finish({ w: vid.videoWidth || 0, h: vid.videoHeight || 0, dur: Number.isFinite(vid.duration) ? vid.duration : 0 });
    vid.onerror = () => finish(null);
    setTimeout(() => finish(null), 12000);
  });
}

function validateFile(f) {
  if (!f) return "No file selected.";
  const ext = extensionOf(f.name);
  if (!ALLOWED_EXTENSIONS.includes(ext)) return "Unsupported video type. Use MP4, MOV, or M4V.";
  if (f.size <= 0) return "The selected video is empty.";
  const maxBytes = limitMB * 1024 * 1024;
  if (limitMB > 0 && f.size > maxBytes) return `File is ${formatBytes(f.size)}. Current tier limit is ${limitMB} MB.`;
  return "";
}

function resetUI() {
  stopProgressCreep();
  if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = null; }
  outputCreatedAt = 0;
  outputName = "";
  file = null;
  detectedSourceCodec = "H.264";
  if (input) input.value = "";
  if (h264Convert) h264Convert.checked = false;
  if (h264LabelText) h264LabelText.textContent = "Auto-Match Original Codec (H.264 / H.265) · Check to Force H.264";
  if (processingView) processingView.hidden = true;
  if (dropZoneWrap) dropZoneWrap.hidden = false;
  if (scanView) scanView.classList.remove("show");
  hideScanNote();
  clearEngineError();
  setProgress(0, "Processing…");
  updateTelemetryStep("connect");
  if (procStatus) procStatus.textContent = "Processing…";
  if (clearBtn) { clearBtn.hidden = true; clearBtn.disabled = false; }
  setDownloadVisible(false, false, "Download Optimized Video");
  if (againBtn) againBtn.hidden = true;
  if (cancelBtn) cancelBtn.hidden = false;
  if (resultSummary) { resultSummary.hidden = true; resultSummary.textContent = ""; }
  scan.size.textContent = "—";
  scan.res.textContent = "—";
  scan.dur.textContent = "—";
  if (scan.codec) { scan.codec.textContent = "—"; scan.codec.style.color = "var(--text-main)"; }
  scan.health.textContent = "—";
  scan.health.style.color = "var(--green)";
  if (runBtn) runBtn.disabled = !loggedIn || running;
  setLimit(0);
  syncUploadAvailability();
}

async function handleFile(f) {
  if (running || !f) return;
  if (!loggedIn) { await openLoginForUpload(); return; }
  const problem = validateFile(f);
  clearEngineError();
  hideScanNote();
  if (problem) { resetUI(); setEngineError(problem); return; }

  file = f;
  const sizeMB = f.size / (1024 * 1024);
  scan.size.textContent = sizeMB.toFixed(1) + " MB";
  scan.res.textContent = "SCANNING…";
  scan.dur.textContent = "SCANNING…";
  if (scan.codec) scan.codec.textContent = "DETECTING…";
  scan.health.textContent = "SCANNING…";
  scanView.classList.add("show");
  setLimit(sizeMB);
  clearBtn.hidden = false;

  Promise.all([scanVideo(f), detectVideoCodec(f)]).then(([meta, codecInfo]) => {
    if (file !== f) return;
    if (!meta) {
      scan.res.textContent = "READY";
      scan.dur.textContent = "AUTO";
    } else {
      scan.res.textContent = meta.w > 0 ? `${meta.w}×${meta.h}` : "READY";
      scan.dur.textContent = meta.dur > 0 ? formatDuration(meta.dur) : "AUTO";
    }
    if (scan.codec) {
      scan.codec.textContent = `${codecInfo.short} DETECTED`;
      scan.codec.style.color = codecInfo.codec === "H.265" ? "var(--indigo)" : "var(--cyan)";
    }
    syncCodecWithOriginal(codecInfo);
    scan.health.textContent = "READY TO OPTIMIZE";
    scan.health.style.color = "var(--green)";
  });
}

function resolveOutputUrl(fileObj, engineUrl) {
  if (!fileObj) return null;
  if (fileObj.url && fileObj.url.startsWith("http")) return fileObj.url;
  if (fileObj.url) return `${engineUrl}${fileObj.url.startsWith("/") ? "" : "/"}${fileObj.url}`;
  if (fileObj.path) return `${engineUrl}/gradio_api/file/${encodeURIComponent(fileObj.path)}`;
  return null;
}

async function waitForEngineCompletion(eventId, mainSignal, engineUrl) {
  const sseAbort = new AbortController();
  const onMainAbort = () => sseAbort.abort();
  mainSignal.addEventListener("abort", onMainAbort, { once: true });

  let settled = false;
  let pollTimer = null;
  let timeoutTimer = null;
  let gotRealProgress = false;
  let lastLoggedStage = "";

  const applyServerProgress = (pct, stage) => {
    if (typeof pct === "number") {
      if (!gotRealProgress) {
        gotRealProgress = true;
        stopProgressCreep();
        setProgress(Math.min(94, pct), stage || undefined);
      } else if (pct >= currentProgress) {
        setProgress(Math.min(94, pct), stage || undefined);
      } else if (stage) {
        setProgress(currentProgress, stage);
      }
      if (pct >= 93) updateTelemetryStep("encode");
      else if (pct >= 38) updateTelemetryStep("ai");
    } else if (stage) {
      setProgress(currentProgress, stage);
    }

    if (stage && stage !== lastLoggedStage && !stage.includes("frame ")) {
      lastLoggedStage = stage;
      log(stage);
    }
  };

  return new Promise((resolve, reject) => {
    const finishOk = (url) => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      mainSignal.removeEventListener("abort", onMainAbort);
      try { sseAbort.abort(); } catch {}
      resolve(url);
    };

    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      mainSignal.removeEventListener("abort", onMainAbort);
      try { sseAbort.abort(); } catch {}
      reject(err);
    };

    timeoutTimer = setTimeout(() => {
      finishErr(new Error("Processing took too long. Try a shorter video or choose 60 FPS."));
    }, MAX_JOB_WAIT_MS);

    pollTimer = setInterval(async () => {
      if (settled || mainSignal.aborted) return;
      try {
        const res = await fetch(`${engineUrl}/gradio_api/status/${eventId}?t=${Date.now()}`, {
          headers: activeEngineHeaders,
          cache: "no-store",
          signal: mainSignal
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) finishErr(new Error("Your engine session expired. Please sign in again."));
          else if (res.status === 404) finishErr(new Error("Video processing was interrupted. Please try again."));
          else if (res.status >= 400) finishErr(new Error(`GPU server returned HTTP ${res.status}.`));
          return;
        }
        const job = await safeParseJson(res);
        if (job.status === "running") {
          applyServerProgress(job.progress, job.stage);
        } else if (job.status === "complete") {
          const outUrl = resolveOutputUrl(job, engineUrl);
          if (outUrl) finishOk(outUrl);
          else finishErr(new Error("Server completed job without an output URL."));
        } else if (job.status === "error") {
          finishErr(new Error(job.error || "Video processing error on GPU server."));
        }
      } catch (e) {
        if (e && e.name === "AbortError") finishErr(e);
      }
    }, 2500);

    (async () => {
      try {
        const sseRes = await fetch(`${engineUrl}/gradio_api/call/enhance_video/${eventId}`, {
          headers: activeEngineHeaders,
          signal: sseAbort.signal
        });
        if (!sseRes.ok || !sseRes.body) return;

        const reader = sseRes.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let currentEvent = "";

        while (!settled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) { currentEvent = ""; continue; }
            if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              const dataStr = line.slice(5).trim();
              if (currentEvent === "error") {
                finishErr(new Error(dataStr || "Video processing error on server"));
                return;
              }
              if (currentEvent === "progress") {
                try {
                  const pObj = JSON.parse(dataStr);
                  applyServerProgress(pObj.progress, pObj.stage);
                } catch {}
              }
              if (currentEvent === "complete") {
                let parsed;
                try { parsed = JSON.parse(dataStr); } catch { finishErr(new Error("GPU server returned invalid completion data.")); return; }
                const fileObj = parsed && parsed[0];
                const outUrl = resolveOutputUrl(fileObj, engineUrl);
                if (outUrl) { finishOk(outUrl); return; }
              }
            }
          }
        }
      } catch (e) {
        if (mainSignal.aborted) finishErr(e);
      }
    })();
  });
}

async function optimize() {
  if (running) return;
  if (!loggedIn) { await openLoginForUpload(); return; }
  if (usage.limit !== null && Number(usage.used || 0) >= Number(usage.limit || 0)) {
    setEngineError(`Daily limit reached (${usage.limit}/day). Resets at midnight UTC.`);
    return;
  }
  if (!file) { input.click(); return; }

  const problem = validateFile(file);
  if (problem) { setEngineError(problem); return; }
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = null; outputCreatedAt = 0; }

  const engineUrl = getEngineUrl();
  let engineTicket = "";

  running = true;
  window.__Y2Z_RUNNING__ = true;
  runBtn.disabled = true;
  clearBtn.disabled = true;
  dropZoneWrap.hidden = true;
  processingView.hidden = false;
  clearLog();
  setEngineError("");
  setDownloadVisible(false, false, "Download Optimized Video");
  updateTelemetryStep("connect");
  if (procStatus) procStatus.textContent = "Connecting…";
  if (againBtn) againBtn.hidden = true;
  if (cancelBtn) { cancelBtn.hidden = false; cancelBtn.disabled = false; }

  abortCtrl = new AbortController();
  const isPro = selectedEngineMode === "ffmpeg";
  const forceH264 = h264Convert ? Boolean(h264Convert.checked) : false;

  log(`Mode: ${isPro ? "Y2Z Pro · 120 FPS Optical-Flow AI" : "Y2Z Original · 60 FPS AI"}`, "hi");
  log(`Input: ${file.name} (${formatBytes(file.size)}) · Org Codec: ${detectedSourceCodec} Detected`, "ok");
  log("Preparing video processing…");
  if (forceH264) {
    log("Manual override: Force H.264 High Profile enabled.", "warn");
  } else {
    log(`Auto-matched pipeline to Original ${detectedSourceCodec} codec.`, "ok");
  }

  startProgressCreep(3, 35, "Connecting to GPU video engine…");

  try {
    const ticketRes = await apiFetch("/api/engine-ticket", { cache: "no-store", signal: abortCtrl.signal });
    const ticketData = await safeParseJson(ticketRes, "Video engine authentication is unavailable.");
    engineTicket = String(ticketData.ticket || "");
    if (!engineTicket) throw new Error("Video engine authentication is unavailable.");
    activeEngineHeaders = { "ngrok-skip-browser-warning": "true", Authorization: `Bearer ${engineTicket}` };
    try {
      const pingRes = await fetch(`${engineUrl}/?ping=${Date.now()}`, {
        headers: activeEngineHeaders,
        cache: "no-store",
        signal: abortCtrl.signal
      });
      const healthInfo = await safeParseJson(pingRes, "GPU Server is offline or unreachable. Check Kaggle Notebook.");
      log(`GPU Engine Online (${healthInfo.gpus || (healthInfo.gpu ? 1 : 0)} GPU · NVENC: ${healthInfo.nvenc ? "ON" : (healthInfo.gpu ? "ON" : "CPU")})`, "ok");
    } catch (pingErr) {
      if (pingErr && pingErr.name === "AbortError") throw pingErr;
      console.error("Engine ping failed:", engineUrl, pingErr);
      throw new Error(pingErr?.message || "Could not connect to the video service. Please try again later.");
    }

    updateTelemetryStep("upload");
    if (procStatus) procStatus.textContent = "Uploading…";
    setProgress(7, "Uploading video stream to GPU storage…");
    const formData = new FormData();
    formData.append("files", file);

    const uploadRes = await fetch(`${engineUrl}/gradio_api/upload`, {
      method: "POST",
      headers: activeEngineHeaders,
      body: formData,
      signal: abortCtrl.signal
    });
    const uploadedPaths = await safeParseJson(uploadRes, "Upload failed — GPU Server is offline. Check Kaggle Notebook.");
    const remotePath = uploadedPaths && uploadedPaths[0];
    if (!remotePath) throw new Error("Upload path missing from server.");

    updateTelemetryStep("ai");
    log("Upload complete. Dispatching frames to GPU video engine…", "ok");
    if (procStatus) procStatus.textContent = isPro ? "Processing · 120 FPS…" : "Processing · 60 FPS…";
    startProgressCreep(38, 60, isPro ? "Starting 120 FPS Pro pipeline…" : "Starting 60 FPS pipeline…");

    const callRes = await fetch(`${engineUrl}/gradio_api/call/enhance_video`, {
      method: "POST",
      headers: { ...activeEngineHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [
          { path: remotePath, meta: { _type: "gradio.FileData" } },
          selectedEngineMode,
          forceH264
        ]
      }),
      signal: abortCtrl.signal
    });
    const callData = await safeParseJson(callRes, "Engine request failed.");
    const event_id = callData && callData.event_id;
    if (!event_id) throw new Error("Missing job ID from GPU engine.");

    const outputFileUrl = await waitForEngineCompletion(event_id, abortCtrl.signal, engineUrl);
    if (!outputFileUrl) throw new Error("No output video returned from engine.");

    stopProgressCreep();
    updateTelemetryStep("encode");
    setProgress(95, "Fetching rendered MP4 from GPU storage…");
    if (procStatus) procStatus.textContent = "Finishing your video…";
    log("Fetching rendered MP4 from cloud GPU storage…");

    const videoRes = await fetch(outputFileUrl, {
      headers: activeEngineHeaders,
      signal: abortCtrl.signal
    });
    if (!videoRes.ok) throw new Error(`Failed to fetch output video (${videoRes.status}).`);
    const blob = await videoRes.blob();
    if (!blob.size) throw new Error("Returned video file is empty.");

    if (apiBase) {
      try { await apiFetch("/api/record-usage", { method: "POST" }); } catch {}
      await loadMe();
    }

    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = URL.createObjectURL(blob);
    outputCreatedAt = Date.now();
    outputName = outputNameFor(file.name);

    log(`Output ready: ${outputName} (${formatBytes(blob.size)})`, "ok");
    if (resultSummary) {
      resultSummary.textContent = `Your ${isPro ? "120 FPS smooth" : "60 FPS clear"} video is ready to save.`;
      resultSummary.hidden = false;
    }

    updateTelemetryStep("complete");
    setProgress(100, "Optimization complete!");
    if (procStatus) procStatus.textContent = "Done — Ready to Save";
    setDownloadVisible(true, true, "Download Optimized Video");
    dlBtn.classList.add("pulse");
    if (againBtn) againBtn.hidden = false;
    if (cancelBtn) cancelBtn.hidden = true;
  } catch (error) {
    stopProgressCreep();
    if (error && error.name === "AbortError") {
      log("Cancelled by user.", "warn");
      resetUI();
      return;
    }
    const errMsg = (error && error.message) || "Optimization failed";
    log("ERROR: " + errMsg, "err");
    setDownloadVisible(false, false, "Download Optimized Video");
    if (procStatus) procStatus.textContent = "Could not finish";
    if (resultSummary) {
      resultSummary.textContent = "Video processing could not be completed. Please try again or choose 60 FPS for a quicker option.";
      resultSummary.hidden = false;
    }
    if (progressStage) progressStage.textContent = "Could not finish this video. Please try again.";
    if (cancelBtn) cancelBtn.hidden = true;
    if (againBtn) againBtn.hidden = false;
  } finally {
    running = false;
    window.__Y2Z_RUNNING__ = false;
    runBtn.disabled = !loggedIn;
    clearBtn.disabled = false;
    syncUploadAvailability();
  }
}

function download() {
  if (!outputUrl) return;
  const a = document.createElement("a");
  a.href = outputUrl;
  a.download = outputName || outputNameFor(file ? file.name : "video");
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const ttPostModal = $("#ttAutoPostModal");
const ttPostForm = $("#ttAutoPostForm");
const ttPostClose = $("#ttAutoPostClose");
const ttPostCancel = $("#ttAutoPostCancel");
const ttPostSubmit = $("#ttAutoPostSubmit");
const ttApiSetupPane = $("#ttApiSetupPane");
const ttComposerPane = $("#ttComposerPane");
const ttSaveApiKey = $("#ttSaveApiKey");
const ttChangeApiKey = $("#ttChangeApiKey");
const ttAccountState = $("#ttAccountState");
const ttSuggestHashtags = $("#ttSuggestHashtags");
const ttCaptionCount = $("#ttCaptionCount");
const zernioApiKeyInput = $("#zernioApiKey");
const zernioAccountIdInput = $("#zernioAccountId");
const ttPostTitleInput = $("#ttPostTitle");
const ttPostHashtagsInput = $("#ttPostHashtags");
const ttPostStatus = $("#ttAutoPostStatus");

function setTtPostStatus(message = "", type = "") {
  if (!ttPostStatus) return;
  const safeMessage = String(message || "").replace(/https?:\/\/\S+/gi, "").trim();
  ttPostStatus.textContent = safeMessage;
  ttPostStatus.hidden = !safeMessage;
  ttPostStatus.className = `tt-post-status${type ? ` ${type}` : ""}`;
}

function closeTtPostModal() {
  if (!ttPostModal) return;
  ttPostModal.classList.remove("show");
  ttPostModal.setAttribute("aria-hidden", "true");
  if (typeof ttPostModal.close === "function" && ttPostModal.open) ttPostModal.close();
}

function showTtPane(configured) {
  if (ttApiSetupPane) ttApiSetupPane.hidden = configured;
  if (ttComposerPane) ttComposerPane.hidden = !configured;
  if (ttPostSubmit) ttPostSubmit.hidden = !configured;
}

async function loadTtAccounts() {
  if (ttAccountState) ttAccountState.textContent = "Loading accounts…";
  const res = await apiFetch("/api/zernio/accounts", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not load TikTok accounts.");
  const accounts = Array.isArray(data.accounts) ? data.accounts : [];
  if (zernioAccountIdInput) {
    zernioAccountIdInput.innerHTML = '<option value="">Select TikTok account</option>';
    for (const account of accounts) {
      const option = document.createElement("option");
      option.value = account.id;
      option.textContent = account.username ? `@${account.username.replace(/^@/, "")}` : (account.name || `TikTok account ${account.id}`);
      zernioAccountIdInput.appendChild(option);
    }
    if (data.selectedAccountId) zernioAccountIdInput.value = data.selectedAccountId;
    if (!zernioAccountIdInput.value && accounts.length === 1) zernioAccountIdInput.value = accounts[0].id;
  }
  if (ttAccountState) ttAccountState.textContent = accounts.length ? `${accounts.length} account${accounts.length === 1 ? "" : "s"} connected` : "No TikTok account connected";
  if (!accounts.length) throw new Error("No TikTok account found. Connect TikTok in Zernio, then reload accounts.");
}

async function openTtPostModal() {
  if (!loggedIn) { await openLoginForUpload(); return; }
  if (!outputUrl) { setEngineError("Optimize a video first."); return; }
  if (!ttPostModal) return;
  setTtPostStatus("");
  showTtPane(false);
  try {
    const res = await apiFetch("/api/zernio/config", { cache: "no-store" });
    const cfg = res.ok ? await res.json() : {};
    showTtPane(Boolean(cfg.configured));
    if (cfg.configured) {
      try { await loadTtAccounts(); } catch (err) { setTtPostStatus(err.message, "error"); }
    }
  } catch { showTtPane(false); }
  if (ttPostTitleInput && !ttPostTitleInput.value) ttPostTitleInput.value = baseName(outputName || "optimized-video").replace(/[-_]+/g, " ");
  if (ttCaptionCount) ttCaptionCount.textContent = String(ttPostTitleInput?.value.length || 0);
  ttPostModal.classList.add("show");
  ttPostModal.setAttribute("aria-hidden", "false");
  if (typeof ttPostModal.showModal === "function" && !ttPostModal.open) ttPostModal.showModal();
}

async function saveTtApiKey() {
  const apiKey = String(zernioApiKeyInput?.value || "").trim();
  if (!apiKey) { setTtPostStatus("Paste your Zernio API key first.", "error"); return; }
  if (ttSaveApiKey) { ttSaveApiKey.disabled = true; ttSaveApiKey.textContent = "Saving…"; }
  setTtPostStatus("Saving your encrypted API key and loading TikTok accounts…");
  try {
    const res = await apiFetch("/api/zernio/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Could not save Zernio settings.");
    if (zernioApiKeyInput) zernioApiKeyInput.value = "";
    showTtPane(true);
    try {
      await loadTtAccounts();
      setTtPostStatus("API key saved. Your connected TikTok account is ready.", "ok");
    } catch (err) {
      setTtPostStatus(`API key saved. ${err.message} Close and reopen Auto Post to retry.`, "error");
    }
  } catch (err) { showTtPane(false); setTtPostStatus(err.message || "Could not connect Zernio.", "error"); }
  finally { if (ttSaveApiKey) { ttSaveApiKey.disabled = false; ttSaveApiKey.textContent = "Save API key & connect"; } }
}

function normalizeHashtags(raw) {
  return String(raw || "").split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean).map((tag) => tag.startsWith("#") ? tag : `#${tag.replace(/^#+/, "")}`).join(" ");
}

async function postToTiktok(e) {
  e.preventDefault();
  if (!outputUrl || !loggedIn || !apiBase) return;
  const accountId = String(zernioAccountIdInput?.value || "").trim();
  const title = String(ttPostTitleInput?.value || "").trim();
  const hashtags = normalizeHashtags(ttPostHashtagsInput?.value);
  if (!accountId) { setTtPostStatus("Select a connected TikTok account first.", "error"); return; }
  if (!title) { setTtPostStatus("Please enter a post title or caption.", "error"); return; }
  if (title.length + (hashtags ? hashtags.length + 1 : 0) > 2200) { setTtPostStatus("Title and hashtags must be 2,200 characters or fewer.", "error"); return; }
  if (ttPostSubmit) { ttPostSubmit.disabled = true; ttPostSubmit.textContent = "Posting…"; }
  setTtPostStatus("Uploading the optimized MP4 to Zernio…");
  try {
    const accountRes = await apiFetch("/api/zernio/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId }) });
    const accountData = await accountRes.json().catch(() => ({}));
    if (!accountRes.ok) throw new Error(accountData.error || "Could not save the selected TikTok account.");
    const blob = await fetch(outputUrl).then((res) => { if (!res.ok) throw new Error("Optimized video is no longer available. Re-optimize it."); return res.blob(); });
    const res = await apiFetch("/api/zernio/post", { method: "POST", headers: { "Content-Type": blob.type || "video/mp4", "X-Zernio-Title": encodeURIComponent(title), "X-Zernio-Hashtags": encodeURIComponent(hashtags), "X-Zernio-Filename": encodeURIComponent(outputName || "optimized-video.mp4"), ...(accountId ? { "X-Zernio-Account-Id": encodeURIComponent(accountId) } : {}) }, body: blob });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Zernio could not publish this TikTok post.");
    setTtPostStatus(data.message || "TikTok post submitted successfully.", "ok");
    if (resultSummary) { resultSummary.textContent = `${resultSummary.textContent} TikTok Auto Post: submitted.`; }
  } catch (err) {
    setTtPostStatus(err?.message || "TikTok Auto Post failed.", "error");
  } finally {
    if (ttPostSubmit) { ttPostSubmit.disabled = false; ttPostSubmit.textContent = "Post to TikTok"; }
  }
}

function cancel() {
  if (abortCtrl) abortCtrl.abort();
  stopProgressCreep();
}

document.querySelectorAll(".eng-tab").forEach((btn) => {
  btn.addEventListener("click", () => { if (!running) switchEngineMode(btn.dataset.engineMode); });
});

if (zone) {
  zone.addEventListener("click", async () => {
    if (!running) { if (!loggedIn) await openLoginForUpload(); else input.click(); }
  });
  zone.addEventListener("keydown", async (e) => {
    if ((e.key === "Enter" || e.key === " ") && !running) {
      e.preventDefault();
      if (!loggedIn) await openLoginForUpload();
      else input.click();
    }
  });
  ["dragenter", "dragover"].forEach((ev) => zone.addEventListener(ev, (e) => {
    e.preventDefault();
    if (loggedIn) zone.classList.add("drag");
  }));
  ["dragleave", "drop"].forEach((ev) => zone.addEventListener(ev, (e) => {
    e.preventDefault();
    zone.classList.remove("drag");
  }));
  zone.addEventListener("drop", async (e) => {
    e.preventDefault();
    zone.classList.remove("drag");
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) { if (!loggedIn) await openLoginForUpload(); else await handleFile(f); }
  });
}

if (input) {
  input.addEventListener("change", async () => {
    if (input.files && input.files[0]) {
      if (!loggedIn) { input.value = ""; await openLoginForUpload(); }
      else await handleFile(input.files[0]);
    }
  });
}

if (runBtn) runBtn.addEventListener("click", optimize);
if (clearBtn) clearBtn.addEventListener("click", resetUI);
if (dlBtn) dlBtn.addEventListener("click", download);
if (ttAutoPostBtn) ttAutoPostBtn.addEventListener("click", () => void openTtPostModal());
if (ttPostForm) ttPostForm.addEventListener("submit", (e) => void postToTiktok(e));
if (ttSaveApiKey) ttSaveApiKey.addEventListener("click", () => void saveTtApiKey());
if (ttChangeApiKey) ttChangeApiKey.addEventListener("click", () => { showTtPane(false); setTtPostStatus("Enter a new key to replace the saved key."); });
if (ttPostTitleInput && ttCaptionCount) ttPostTitleInput.addEventListener("input", () => { ttCaptionCount.textContent = String((ttPostTitleInput.value + " " + (ttPostHashtagsInput?.value || "")).length); });
if (ttPostHashtagsInput && ttCaptionCount) ttPostHashtagsInput.addEventListener("input", () => { ttCaptionCount.textContent = String((ttPostTitleInput?.value || "") + " " + ttPostHashtagsInput.value).length; });
if (ttSuggestHashtags) ttSuggestHashtags.addEventListener("click", () => {
  const text = String(ttPostTitleInput?.value || "").toLowerCase();
  const rules = [[/dance|edit|aep|transition/, ["#videoedit", "#edit", "#transition"]], [/game|gaming|gameplay/, ["#gaming", "#gameplay", "#gamer"]], [/food|cook|recipe/, ["#food", "#recipe", "#cooking"]], [/travel|trip|place/, ["#travel", "#travelvideo", "#explore"]], [/music|song|cover/, ["#music", "#cover", "#song"]], [/beauty|makeup|skin/, ["#beauty", "#makeup", "#tutorial"]]];
  const chosen = rules.find(([re]) => re.test(text))?.[1] || ["#video", "#creator", "#tiktok"];
  if (ttPostHashtagsInput) { const existing = normalizeHashtags(ttPostHashtagsInput.value); ttPostHashtagsInput.value = [...new Set(`${existing} ${chosen.join(" ")}`.trim().split(/\s+/).filter(Boolean))].join(" "); }
});
if (ttPostClose) ttPostClose.addEventListener("click", closeTtPostModal);
if (ttPostCancel) ttPostCancel.addEventListener("click", closeTtPostModal);
if (againBtn) {
  againBtn.addEventListener("click", () => {
    resetUI();
    zone.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}
if (cancelBtn) cancelBtn.addEventListener("click", cancel);

const telegramLoginBtn = $("#telegramLoginBtn");
const logoutBtn = $("#logoutBtn");
if (telegramLoginBtn) telegramLoginBtn.addEventListener("click", setupTelegramLogin);
if (logoutBtn) logoutBtn.addEventListener("click", logout);
document.querySelectorAll("[data-tier-cta]").forEach((button) => button.addEventListener("click", handleTierButtonClick));

/* Profile Section Action Bindings */
const profLoginCta = $("#prof-login-cta");
const profUpgradeCta = $("#prof-upgrade-cta");
const profRefreshBtn = $("#prof-refresh-btn");
const profLogoutBtn = $("#prof-logout-btn");
const profCopyIdBtn = $("#prof-copy-id");

if (profLoginCta) profLoginCta.addEventListener("click", setupTelegramLogin);
if (profUpgradeCta) {
  profUpgradeCta.addEventListener("click", () => {
    const tiersEl = document.getElementById("tiers");
    if (tiersEl) tiersEl.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
if (profRefreshBtn) {
  profRefreshBtn.addEventListener("click", async () => {
    profRefreshBtn.disabled = true;
    profRefreshBtn.textContent = "Syncing…";
    await loadMe();
    profRefreshBtn.textContent = "Synced ✓";
    setTimeout(() => {
      profRefreshBtn.disabled = false;
      profRefreshBtn.textContent = "Sync Profile";
    }, 1500);
  });
}
if (profLogoutBtn) profLogoutBtn.addEventListener("click", logout);
if (profCopyIdBtn) {
  profCopyIdBtn.addEventListener("click", async () => {
    const uid = profCopyIdBtn.dataset.uid || "";
    if (!uid) return;
    try {
      await navigator.clipboard.writeText(uid);
      const idSpan = $("#prof-tg-id");
      if (idSpan) {
        idSpan.textContent = `${uid} (Copied!)`;
        setTimeout(() => { idSpan.textContent = uid; }, 1400);
      }
    } catch {}
  });
}

const telegramLoginModal = $("#telegramLoginModal");
const telegramLoginClose = $("#telegramLoginClose");
if (telegramLoginClose) telegramLoginClose.addEventListener("click", closeTelegramLoginPrompt);
if (telegramLoginModal) {
  telegramLoginModal.addEventListener("cancel", (e) => { e.preventDefault(); closeTelegramLoginPrompt(); });
  telegramLoginModal.addEventListener("click", (e) => { if (e.target === telegramLoginModal) closeTelegramLoginPrompt(); });
}

setupNavScrollSpy();
switchEngineMode("original");
resetUI();
renderUser({ user: null, usage: { used: 0, limit: PATCH_LIMIT.free, remaining: PATCH_LIMIT.free } });
await checkOIDCRedirectCallback();
loadMe();

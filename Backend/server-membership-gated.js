"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const TelegramBot = require("node-telegram-bot-api");

const app = express();
const PORT = Number(process.env.PORT || 3000);

const BOT_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
const BOT_USERNAME = String(process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
const REQUIRED_CHANNEL = "@twentyfivemm";
const CLIENT_ID = String(process.env.TELEGRAM_CLIENT_ID || "").trim();
const OWNER_ID = "6010873017"; // Fixed owner Telegram ID; do not override from environment.
const SESSION_SECRET = String(process.env.SESSION_SECRET || "yeyintz-secret-key-change-me").trim();
const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGIN || "https://yeyintz.site,https://www.yeyintz.site")
    .split(",").map((value) => value.trim().replace(/\/+$/, "")).filter(Boolean)
);
const PRIMARY_ORIGIN = Array.from(ALLOWED_ORIGINS)[0] || "https://yeyintz.site";

const KPAY_NUMBER = String(process.env.KPAY_NUMBER || "09xxxxxxxxx").trim();
const KPAY_NAME = String(process.env.KPAY_NAME || "Ye Yint").trim();

const PRO_USER_IDS = new Set((process.env.PRO_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));
const PLUS_USER_IDS = new Set((process.env.PLUS_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));

// ── Debounced JSON Storage ──
const DB_DIR = path.join(__dirname, "db");
const USERS_DB_FILE = path.join(DB_DIR, "users.json");
const USAGE_DB_FILE = path.join(DB_DIR, "usage.json");
const UI_THEME_DB_FILE = path.join(DB_DIR, "ui-theme.json");

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

function loadJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

const DEFAULT_UI_THEME = {
  glassAlpha: 0.52,
  glassBlur: 10,
  rimGlow: 0.25,
  rimSpeed: 10,
  rimColor1: "#38bdf8",
  rimColor2: "#818cf8",
  dotSpacing: 40,
  dotSize: 1.1,
  dotIdleAlpha: 0.08,
  rippleSpeed: 6.5,
  rippleMaxRadius: 240,
  rippleGlow: 0.75,
  autoLightEnabled: true,
  autoLightSpeed: 3.5,
  dotColorCount: 3,
  dotColors: ["#38bdf8", "#818cf8", "#2dd4bf", "#60a5fa", "#c084fc"],
  snowCount: 18,
  snowSpeed: 0.9,
  snowColor: "#ffffff"
};

let usersDb = loadJson(USERS_DB_FILE, {});
let usageDb = loadJson(USAGE_DB_FILE, {});
let uiThemeDb = loadJson(UI_THEME_DB_FILE, {
  version: 1,
  updatedAt: new Date().toISOString(),
  config: { ...DEFAULT_UI_THEME }
});

let usersWriteTimer = null;
let usageWriteTimer = null;

function scheduleSaveUsers() {
  if (usersWriteTimer) return;
  usersWriteTimer = setTimeout(() => {
    usersWriteTimer = null;
    fs.promises.writeFile(USERS_DB_FILE, JSON.stringify(usersDb, null, 2), "utf8").catch(() => {});
  }, 800);
}

function scheduleSaveUsage() {
  if (usageWriteTimer) return;
  usageWriteTimer = setTimeout(() => {
    usageWriteTimer = null;
    fs.promises.writeFile(USAGE_DB_FILE, JSON.stringify(usageDb, null, 2), "utf8").catch(() => {});
  }, 800);
}

async function saveUiThemeImmediate() {
  await fs.promises.writeFile(UI_THEME_DB_FILE, JSON.stringify(uiThemeDb, null, 2), "utf8");
}

function sanitizeUiThemeConfig(input) {
  const src = input && typeof input === "object" ? input : {};
  const hexRe = /^#[0-9a-fA-F]{3,8}$/;
  const cleanHex = (val, fallback) => (typeof val === "string" && hexRe.test(val.trim()) ? val.trim() : fallback);
  const clamp = (val, min, max, fallback) => {
    if (val === null || val === undefined || val === "") return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };

  const rawColors = Array.isArray(src.dotColors) ? src.dotColors : DEFAULT_UI_THEME.dotColors;
  const dotColors = DEFAULT_UI_THEME.dotColors.map((defHex, idx) => cleanHex(rawColors[idx], defHex));

  return {
    glassAlpha: clamp(src.glassAlpha, 0, 0.95, DEFAULT_UI_THEME.glassAlpha),
    glassBlur: clamp(src.glassBlur, 0, 28, DEFAULT_UI_THEME.glassBlur),
    rimGlow: clamp(src.rimGlow, 0, 1, DEFAULT_UI_THEME.rimGlow),
    rimSpeed: clamp(src.rimSpeed, 0, 40, DEFAULT_UI_THEME.rimSpeed),
    rimColor1: cleanHex(src.rimColor1, DEFAULT_UI_THEME.rimColor1),
    rimColor2: cleanHex(src.rimColor2, DEFAULT_UI_THEME.rimColor2),
    dotSpacing: clamp(src.dotSpacing, 0, 80, DEFAULT_UI_THEME.dotSpacing),
    dotSize: clamp(src.dotSize, 0, 4.5, DEFAULT_UI_THEME.dotSize),
    dotIdleAlpha: clamp(src.dotIdleAlpha, 0, 0.8, DEFAULT_UI_THEME.dotIdleAlpha),
    rippleSpeed: clamp(src.rippleSpeed, 0, 30, DEFAULT_UI_THEME.rippleSpeed),
    rippleMaxRadius: clamp(src.rippleMaxRadius, 0, 700, DEFAULT_UI_THEME.rippleMaxRadius),
    rippleGlow: clamp(src.rippleGlow, 0, 3.0, DEFAULT_UI_THEME.rippleGlow),
    autoLightEnabled: src.autoLightEnabled !== undefined ? Boolean(src.autoLightEnabled) : DEFAULT_UI_THEME.autoLightEnabled,
    autoLightSpeed: clamp(src.autoLightSpeed, 0, 30, DEFAULT_UI_THEME.autoLightSpeed),
    dotColorCount: Math.round(clamp(src.dotColorCount, 0, 5, DEFAULT_UI_THEME.dotColorCount)),
    dotColors,
    snowCount: Math.round(clamp(src.snowCount, 0, 200, DEFAULT_UI_THEME.snowCount)),
    snowSpeed: clamp(src.snowSpeed, 0, 10.0, DEFAULT_UI_THEME.snowSpeed),
    snowColor: cleanHex(src.snowColor, DEFAULT_UI_THEME.snowColor)
  };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

const TIER_CONFIG = {
  free: { tier: "free", tierLabel: "Free", tierMB: 150, tierRes: "1080p", tierFPS: 60, dailyLimit: 3 },
  plus: { tier: "plus", tierLabel: "Plus", tierMB: 250, tierRes: "1440p", tierFPS: 60, dailyLimit: 10 },
  pro:  { tier: "pro",  tierLabel: "Pro",  tierMB: 500, tierRes: "4K",    tierFPS: 120, dailyLimit: null }
};

const TIER_RANK = { free: 0, plus: 1, pro: 2 };

function isLongOidcSub(id) {
  return /^\d{14,}$/.test(String(id || "").trim());
}

function mergeAccountRecords(primaryId, duplicateId) {
  const pId = String(primaryId);
  const dId = String(duplicateId);
  if (!pId || !dId || pId === dId) return;

  const pRec = usersDb[pId] || { id: pId, username: "", display_name: "User", tier: "free", expire: null };
  const dRec = usersDb[dId];
  if (!dRec) return;

  const pRank = TIER_RANK[pRec.tier] || 0;
  const dRank = TIER_RANK[dRec.tier] || 0;
  const bestTier = dRank > pRank ? dRec.tier : pRec.tier;
  const bestExpire = dRank > pRank ? dRec.expire : (pRec.expire || dRec.expire);

  usersDb[pId] = {
    ...dRec,
    ...pRec,
    id: pId,
    oidc_sub: isLongOidcSub(dId) ? dId : (pRec.oidc_sub || dRec.oidc_sub || null),
    username: pRec.username || dRec.username || "",
    display_name: (pRec.display_name && pRec.display_name !== "User") ? pRec.display_name : (dRec.display_name || "User"),
    photo_url: pRec.photo_url || dRec.photo_url || null,
    tg_photo_file_id: pRec.tg_photo_file_id || dRec.tg_photo_file_id || null,
    has_avatar: Boolean(pRec.has_avatar || dRec.has_avatar || pRec.photo_url || dRec.photo_url || pRec.tg_photo_file_id || dRec.tg_photo_file_id),
    tier: bestTier,
    expire: bestExpire
  };

  const date = todayUTC();
  const pUse = usageDb[pId] || { date, count: 0, total: 0 };
  const dUse = usageDb[dId];
  if (dUse) {
    const pToday = pUse.date === date ? Number(pUse.count || 0) : 0;
    const dToday = dUse.date === date ? Number(dUse.count || 0) : 0;
    usageDb[pId] = {
      date,
      count: pToday + dToday,
      total: Number(pUse.total || pUse.count || 0) + Number(dUse.total || dUse.count || 0)
    };
    delete usageDb[dId];
  }

  delete usersDb[dId];
  scheduleSaveUsers();
  scheduleSaveUsage();
}

function migrateDuplicateAccounts() {
  const allIds = Object.keys(usersDb);
  const longIds = allIds.filter(isLongOidcSub);
  const realIds = allIds.filter((id) => !isLongOidcSub(id));

  for (const lid of longIds) {
    const lRec = usersDb[lid];
    if (!lRec) continue;
    const lUser = String(lRec.username || "").toLowerCase().replace(/^@/, "");
    let matchedRealId = realIds.find((rid) => usersDb[rid] && usersDb[rid].oidc_sub === lid);
    if (!matchedRealId && lUser) {
      matchedRealId = realIds.find((rid) => {
        const rUser = String(usersDb[rid]?.username || "").toLowerCase().replace(/^@/, "");
        return rUser && rUser === lUser;
      });
    }
    if (matchedRealId) {
      mergeAccountRecords(matchedRealId, lid);
    }
  }
}

migrateDuplicateAccounts();

function resolveCanonicalUserId(rawId, hintUsername = "") {
  const id = String(rawId || "").trim();
  if (!id) return null;

  for (const [uid, rec] of Object.entries(usersDb)) {
    if (!isLongOidcSub(uid) && rec && rec.oidc_sub === id) {
      return uid;
    }
  }

  const cleanUser = String(hintUsername || usersDb[id]?.username || "").toLowerCase().replace(/^@/, "");
  if (isLongOidcSub(id) && cleanUser) {
    for (const [uid, rec] of Object.entries(usersDb)) {
      if (!isLongOidcSub(uid) && rec) {
        const u = String(rec.username || "").toLowerCase().replace(/^@/, "");
        if (u && u === cleanUser) {
          mergeAccountRecords(uid, id);
          return uid;
        }
      }
    }
  }

  if (!isLongOidcSub(id) && cleanUser) {
    for (const [uid, rec] of Object.entries(usersDb)) {
      if (isLongOidcSub(uid) && rec) {
        const u = String(rec.username || "").toLowerCase().replace(/^@/, "");
        if (u && u === cleanUser) {
          mergeAccountRecords(id, uid);
        }
      }
    }
  }

  return id;
}

function resolveUserRecord(uid) {
  const id = resolveCanonicalUserId(uid) || String(uid);
  if (PRO_USER_IDS.has(id)) {
    return { ...(usersDb[id] || {}), id, tier: "pro", expire: "LIFETIME" };
  }
  if (PLUS_USER_IDS.has(id)) {
    return { ...(usersDb[id] || {}), id, tier: "plus", expire: "LIFETIME" };
  }
  const rec = usersDb[id] || { id, username: "", display_name: "User", tier: "free", expire: null };
  if (rec.expire && rec.tier !== "free" && rec.expire !== "LIFETIME") {
    const expTime = Date.parse(rec.expire);
    if (!Number.isNaN(expTime) && Date.now() > expTime) {
      rec.tier = "free";
      rec.expire = null;
      usersDb[id] = rec;
      scheduleSaveUsers();
    }
  }
  return rec;
}

function deleteUserData(uid) {
  const id = resolveCanonicalUserId(uid) || String(uid);
  const rec = usersDb[id];
  const oidcSub = rec && rec.oidc_sub ? String(rec.oidc_sub) : null;
  const existed = Boolean(usersDb[id] || usageDb[id]);
  delete usersDb[id];
  delete usageDb[id];
  if (oidcSub) {
    delete usersDb[oidcSub];
    delete usageDb[oidcSub];
  }
  scheduleSaveUsers();
  scheduleSaveUsage();
  return existed;
}

function resetUserUsage(uid) {
  const id = resolveCanonicalUserId(uid) || String(uid);
  delete usageDb[id];
  scheduleSaveUsage();
}

function getUserUsage(uid) {
  const id = resolveCanonicalUserId(uid) || String(uid);
  const rec = resolveUserRecord(id);
  const cfg = TIER_CONFIG[rec.tier] || TIER_CONFIG.free;
  const date = todayUTC();
  const u = usageDb[id] && usageDb[id].date === date ? usageDb[id].count : 0;
  return {
    used: u,
    limit: cfg.dailyLimit,
    remaining: cfg.dailyLimit === null ? null : Math.max(0, cfg.dailyLimit - u),
    resetAt: `${date}T23:59:59Z`
  };
}

function getGlobalStats() {
  const date = todayUTC();
  let totalOptimizations = 0;
  let optimizationsToday = 0;
  for (const key of Object.keys(usageDb)) {
    const item = usageDb[key];
    totalOptimizations += Number(item.total || item.count || 0);
    if (item.date === date) {
      optimizationsToday += Number(item.count || 0);
    }
  }
  const totalUsers = new Set([...Object.keys(usersDb), ...PRO_USER_IDS, ...PLUS_USER_IDS]).size;
  return {
    totalOptimizations,
    usersRegistered: totalUsers,
    optimizationsToday
  };
}

function getRequestBaseUrl(req) {
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.get("host") || "").split(",")[0].trim();
  return host ? `${proto}://${host}` : "";
}

function buildAvatarUrl(req, rec) {
  if (!rec || !rec.id) return null;
  if (rec.tg_photo_file_id || rec.photo_url || rec.has_avatar) {
    const base = getRequestBaseUrl(req);
    const ver = rec.avatar_ver || 1;
    return `${base}/api/avatar/${encodeURIComponent(rec.id)}?v=${ver}`;
  }
  return null;
}

function signSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((pair) => {
    const idx = pair.indexOf("=");
    if (idx > -1) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      list[key] = decodeURIComponent(val);
    }
  });
  return list;
}

app.set("trust proxy", 1);
app.use(express.json());

app.use((req, res, next) => {
  const origin = String(req.headers.origin || "").replace(/\/+$/, "");
  const allowed = !origin || ALLOWED_ORIGINS.has(origin);
  if (!allowed) return res.status(403).json({ ok: false, error: "Origin not allowed" });
  res.setHeader("Access-Control-Allow-Origin", origin || PRIMARY_ORIGIN);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,Cache-Control");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use((req, _res, next) => {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies.y2z_session;
  const session = verifySession(bearer || cookieToken);
  req.userId = session && session.id ? resolveCanonicalUserId(session.id) : null;
  next();
});

let bot = null;
if (BOT_TOKEN) {
  bot = new TelegramBot(BOT_TOKEN, { polling: true });
}

const channelMembershipCache = new Map();
const CHANNEL_CACHE_TTL_MS = 2 * 60 * 1000;

async function checkRequiredChannelMember(userId) {
  const id = String(userId || "").trim();
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return { verified: false, member: false, reason: "invalid_telegram_id" };
  }
  if (!bot) return { verified: false, member: false, reason: "bot_not_configured" };

  const cached = channelMembershipCache.get(id);
  if (cached && Date.now() - cached.checkedAt < CHANNEL_CACHE_TTL_MS) return cached.result;

  try {
    const record = await bot.getChatMember(REQUIRED_CHANNEL, Number(id));
    const status = String(record && record.status || "").toLowerCase();
    const member = status === "creator" || status === "administrator" || status === "member" || (status === "restricted" && record.is_member === true);
    const result = { verified: true, member, status };
    channelMembershipCache.set(id, { checkedAt: Date.now(), result });
    return result;
  } catch (error) {
    const result = { verified: false, member: false, reason: "channel_check_failed" };
    channelMembershipCache.set(id, { checkedAt: Date.now(), result });
    console.error(`Channel membership check failed for ${id}:`, error.message || error);
    return result;
  }
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", "y2z_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None");
}

const AVATAR_SYNC_TTL = 15 * 60 * 1000;

async function syncTelegramProfilePhoto(uid, fallbackPhotoUrl = null, force = false) {
  const id = resolveCanonicalUserId(uid) || String(uid);
  const rec = resolveUserRecord(id);
  let updated = false;

  if (fallbackPhotoUrl && rec.photo_url !== fallbackPhotoUrl) {
    rec.photo_url = fallbackPhotoUrl;
    rec.has_avatar = true;
    rec.avatar_ver = Date.now();
    updated = true;
  }

  const now = Date.now();
  const isFresh = !force && rec.avatar_checked_at && (now - rec.avatar_checked_at < AVATAR_SYNC_TTL);

  if (bot && !isLongOidcSub(id) && !isFresh) {
    rec.avatar_checked_at = now;
    updated = true;
    try {
      const photos = await bot.getUserProfilePhotos(Number(id), { limit: 1 });
      if (photos && photos.total_count > 0 && photos.photos[0] && photos.photos[0].length > 0) {
        const sizes = photos.photos[0];
        const bestPhoto = sizes[Math.min(sizes.length - 1, 1)];
        if (rec.tg_photo_file_id !== bestPhoto.file_id) {
          rec.tg_photo_file_id = bestPhoto.file_id;
          rec.avatar_ver = now;
        }
        rec.has_avatar = true;
      } else if (!rec.photo_url) {
        rec.tg_photo_file_id = null;
        rec.has_avatar = false;
      }
    } catch {
      // Ignore if bot hasn't interacted yet
    }
  }

  if (updated && usersDb[id]) {
    usersDb[id] = rec;
    scheduleSaveUsers();
  }
  return rec;
}

function verifyLegacyTelegramHash(data) {
  if (!BOT_TOKEN || !data || !data.hash) return false;
  const { hash, ...rest } = data;
  const checkString = Object.keys(rest)
    .filter((k) => rest[k] !== undefined && rest[k] !== null && rest[k] !== "")
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("\n");
  const secretKey = crypto.createHash("sha256").update(BOT_TOKEN).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(checkString).digest("hex");
  return computed === hash;
}

function decodeJwtPayload(jwt) {
  try {
    const parts = String(jwt || "").split(".");
    if (parts.length < 2) return null;
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function extractTgUserFromClaims(claims) {
  if (!claims) return null;
  const realNumericId = claims.id || claims.telegram_id || claims.user_id || null;
  const subId = claims.sub ? String(claims.sub) : null;
  const rawId = realNumericId ? String(realNumericId) : subId;
  if (!rawId) return null;

  const username = claims.preferred_username || claims.username || "";
  const canonicalId = resolveCanonicalUserId(rawId, username);

  return {
    id: canonicalId,
    oidc_sub: subId && isLongOidcSub(subId) ? subId : null,
    username,
    display_name: claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(" ").trim() || "Telegram User",
    photo_url: claims.picture || claims.photo_url || null
  };
}

// ── Global UI Theme Endpoints (No-Cache for Instant Sync) ──
app.get("/api/ui-theme", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.json({
    ok: true,
    version: uiThemeDb.version || 1,
    updatedAt: uiThemeDb.updatedAt || null,
    config: { ...DEFAULT_UI_THEME, ...(uiThemeDb.config || {}) }
  });
});

app.post("/api/ui-theme", async (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (!req.userId || String(req.userId) !== OWNER_ID) {
    return res.status(403).json({ ok: false, error: "Only the site owner can publish global UI settings." });
  }

  try {
    const rawConfig = req.body && req.body.config ? req.body.config : req.body;
    const cleanConfig = sanitizeUiThemeConfig(rawConfig);
    const nextVersion = Date.now();

    uiThemeDb = {
      version: nextVersion,
      updatedAt: new Date(nextVersion).toISOString(),
      config: cleanConfig
    };

    await saveUiThemeImmediate();

    return res.json({
      ok: true,
      version: uiThemeDb.version,
      updatedAt: uiThemeDb.updatedAt,
      config: uiThemeDb.config
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Failed to save global UI theme." });
  }
});

// ── Core Endpoints ──
app.get("/", (_req, res) => {
  res.send("YeYintZ Auth + VIP Bot Backend Running.");
});

app.get("/api/telegram-config", (_req, res) => {
  res.json({
    configured: Boolean(BOT_TOKEN && (BOT_USERNAME || CLIENT_ID)),
    botUsername: BOT_USERNAME,
    clientId: CLIENT_ID || (BOT_TOKEN ? BOT_TOKEN.split(":")[0] : "")
  });
});

app.get("/api/avatar/:uid", async (req, res) => {
  try {
    const id = resolveCanonicalUserId(req.params.uid) || String(req.params.uid || "");
    const rec = usersDb[id];
    if (!rec) return res.status(404).json({ ok: false });

    let fileUrl = null;
    if (bot && rec.tg_photo_file_id) {
      fileUrl = await bot.getFileLink(rec.tg_photo_file_id).catch(() => null);
    }
    if (!fileUrl && rec.photo_url) {
      fileUrl = rec.photo_url;
    }
    if (!fileUrl) {
      return res.status(404).json({ ok: false });
    }

    const imgRes = await fetch(fileUrl);
    if (!imgRes.ok) {
      return res.status(404).json({ ok: false });
    }

    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const buf = Buffer.from(await imgRes.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(buf);
  } catch {
    return res.status(404).json({ ok: false });
  }
});

app.get("/api/me", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const stats = getGlobalStats();
  if (!req.userId) {
    return res.json({
      user: null,
      logged_in: false,
      botUsername: BOT_USERNAME,
      uiThemeVersion: uiThemeDb.version || 1,
      usage: { used: 0, limit: TIER_CONFIG.free.dailyLimit, remaining: TIER_CONFIG.free.dailyLimit },
      ...stats
    });
  }

  const membership = await checkRequiredChannelMember(req.userId);
  if (!membership.verified) {
    return res.status(503).json({ logged_in: false, channel_required: true, error: "Channel membership verification is unavailable. Please try again later." });
  }
  if (!membership.member) {
    clearSessionCookie(res);
    return res.status(403).json({ logged_in: false, channel_required: true, error: `Join ${REQUIRED_CHANNEL} before signing in.` });
  }

  const rec = await syncTelegramProfilePhoto(req.userId);
  const cfg = TIER_CONFIG[rec.tier] || TIER_CONFIG.free;
  const usage = getUserUsage(req.userId);
  const avatarUrl = buildAvatarUrl(req, rec);

  res.json({
    logged_in: true,
    botUsername: BOT_USERNAME,
    uiThemeVersion: uiThemeDb.version || 1,
    user: {
      id: rec.id,
      is_owner: String(rec.id) === OWNER_ID,
      username: rec.username,
      display_name: rec.display_name,
      photo_url: avatarUrl,
      avatar_url: avatarUrl,
      tier: cfg,
      expire: rec.expire
    },
    usage,
    ...stats
  });
});

app.post("/api/auth/telegram", async (req, res) => {
  try {
    const body = req.body || {};
    let tgUser = null;

    if (body.id_token) {
      const claims = decodeJwtPayload(body.id_token);
      tgUser = extractTgUserFromClaims(claims);
    } else if (body.code) {
      const cid = CLIENT_ID || (BOT_TOKEN ? BOT_TOKEN.split(":")[0] : "");
      const basicAuth = Buffer.from(`${cid}:${BOT_TOKEN}`).toString("base64");
      const tokenRes = await fetch("https://oauth.telegram.org/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basicAuth}`
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: String(body.code),
          redirect_uri: String(body.redirect_uri || `${PRIMARY_ORIGIN}/engine/`)
        })
      });
      const tokenJson = await tokenRes.json();
      const claims = decodeJwtPayload(tokenJson.id_token);
      tgUser = extractTgUserFromClaims(claims);
      if (!tgUser) {
        return res.status(401).json({ ok: false, error: "Telegram OIDC token exchange failed." });
      }
    } else if (body.id && body.hash) {
      if (!verifyLegacyTelegramHash(body)) {
        return res.status(401).json({ ok: false, error: "Invalid Telegram signature." });
      }
      const username = body.username || "";
      tgUser = {
        id: resolveCanonicalUserId(String(body.id), username),
        oidc_sub: null,
        username,
        display_name: [body.first_name, body.last_name].filter(Boolean).join(" ").trim() || "Telegram User",
        photo_url: body.photo_url || null
      };
    } else if (body.user && body.user.id) {
      const username = body.user.username || "";
      tgUser = {
        id: resolveCanonicalUserId(String(body.user.id), username),
        oidc_sub: null,
        username,
        display_name: [body.user.first_name, body.user.last_name].filter(Boolean).join(" ").trim() || "Telegram User",
        photo_url: body.user.photo_url || null
      };
    }

    if (!tgUser || !tgUser.id) {
      return res.status(400).json({ ok: false, error: "Unsupported Telegram auth payload." });
    }

    const membership = await checkRequiredChannelMember(tgUser.id);
    if (!membership.verified) {
      return res.status(503).json({ ok: false, channel_required: true, error: "Channel membership verification is unavailable. Make sure the Telegram bot is an admin of @twentyfivemm, then try again." });
    }
    if (!membership.member) {
      return res.status(403).json({ ok: false, channel_required: true, error: "Please join https://t.me/twentyfivemm before signing in." });
    }

    const existing = resolveUserRecord(tgUser.id);
    const updated = {
      ...existing,
      id: tgUser.id,
      oidc_sub: tgUser.oidc_sub || existing.oidc_sub || null,
      username: tgUser.username || existing.username || "",
      display_name: tgUser.display_name || existing.display_name || "User",
      photo_url: tgUser.photo_url || existing.photo_url || null
    };
    usersDb[tgUser.id] = updated;
    scheduleSaveUsers();

    const synced = await syncTelegramProfilePhoto(tgUser.id, tgUser.photo_url, true);
    const sessionToken = signSession({ id: synced.id, ts: Date.now() });

    res.setHeader(
      "Set-Cookie",
      `y2z_session=${sessionToken}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=None`
    );

    const cfg = TIER_CONFIG[synced.tier] || TIER_CONFIG.free;
    const usage = getUserUsage(synced.id);
    const stats = getGlobalStats();
    const avatarUrl = buildAvatarUrl(req, synced);

    res.json({
      ok: true,
      token: sessionToken,
      botUsername: BOT_USERNAME,
      uiThemeVersion: uiThemeDb.version || 1,
      user: {
        id: synced.id,
        is_owner: String(synced.id) === OWNER_ID,
        username: synced.username,
        display_name: synced.display_name,
        photo_url: avatarUrl,
        avatar_url: avatarUrl,
        tier: cfg,
        expire: synced.expire
      },
      usage,
      ...stats
    });
  } catch (err) {
    console.error("Auth error:", err);
    res.status(500).json({ ok: false, error: err.message || "Authentication failed." });
  }
});

app.post("/api/record-usage", (req, res) => {
  if (!req.userId) return res.status(401).json({ ok: false, error: "Not logged in" });
  const id = req.userId;
  const date = todayUTC();
  const prev = usageDb[id] || { date, count: 0, total: 0 };
  const todayCount = prev.date === date ? Number(prev.count || 0) + 1 : 1;
  const totalCount = Number(prev.total || 0) + 1;

  usageDb[id] = { date, count: todayCount, total: totalCount };
  scheduleSaveUsage();

  res.json({ ok: true, usage: getUserUsage(id), ...getGlobalStats() });
});

app.post("/api/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// ── Telegram VIP Payment & Admin Bot ──
if (bot) {
  const pendingPlan = {};
  const chatHistory = new Map();
  const chatQueues = new Map();

  function enqueueChatTask(chatId, taskFn) {
    const key = String(chatId);
    const prev = chatQueues.get(key) || Promise.resolve();
    const next = prev.then(taskFn).catch((err) => {
      console.error("Bot chat task error:", err.message);
    });
    chatQueues.set(key, next);
    return next;
  }

  async function purgeChatHistory(chatId) {
    const key = String(chatId);
    const ids = chatHistory.get(key) || [];
    if (!ids.length) return;
    chatHistory.set(key, []);
    await Promise.allSettled(ids.map((msgId) => bot.deleteMessage(chatId, msgId)));
  }

  function trackMessageId(chatId, msgId) {
    if (!msgId) return;
    const key = String(chatId);
    const list = chatHistory.get(key) || [];
    list.push(msgId);
    chatHistory.set(key, list);
  }

  async function sendCleanMessage(chatId, text, options = {}) {
    const sent = await bot.sendMessage(chatId, text, options);
    trackMessageId(chatId, sent.message_id);
    return sent;
  }

  function setUserTier(uid, tierKey, days) {
    const id = resolveCanonicalUserId(uid) || String(uid);
    const rec = resolveUserRecord(id);
    rec.tier = tierKey;
    rec.expire = days ? new Date(Date.now() + days * 86400000).toISOString() : null;
    usersDb[id] = rec;
    scheduleSaveUsers();
    return rec;
  }

  async function sendAdminPanel(chatId) {
    migrateDuplicateAccounts();
    const allIds = Array.from(new Set([...Object.keys(usersDb), ...PRO_USER_IDS, ...PLUS_USER_IDS]));
    if (!allIds.length) {
      return sendCleanMessage(chatId, "📭 No registered users in database yet.");
    }

    const lines = ["👑 <b>YeYintZ Admin Panel</b>\n"];
    const keyboard = [];

    for (const id of allIds.slice(-15)) {
      const u = resolveUserRecord(id);
      const uname = u.username ? `@${escapeHtml(u.username)}` : escapeHtml(u.display_name || "User");
      const tierBadge = u.tier === "pro" ? "💎 PRO" : u.tier === "plus" ? "⭐ PLUS" : "🆓 FREE";
      const usageInfo = getUserUsage(id);
      lines.push(`• <code>${id}</code> · ${uname} · <b>${tierBadge}</b> (${usageInfo.used} used)`);

      keyboard.push([
        { text: `💎 Pro (${id})`, callback_data: `adm_pro_${id}` },
        { text: `⭐ Plus (${id})`, callback_data: `adm_plus_${id}` },
        { text: `🆓 Free`, callback_data: `adm_free_${id}` }
      ]);
      keyboard.push([
        { text: `🔄 Reset Usage (${id})`, callback_data: `adm_rst_${id}` },
        { text: `🗑 Delete Acc & Data`, callback_data: `adm_del_${id}` }
      ]);
    }

    lines.push("\n<i>Commands: /del &lt;id&gt; · /reset &lt;id&gt; · /panel</i>");

    return sendCleanMessage(chatId, lines.join("\n"), {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: keyboard }
    });
  }

  bot.on("message", (msg) => {
    if (!msg || !msg.chat || !msg.from) return;
    const chatId = msg.chat.id;
    const uid = resolveCanonicalUserId(String(msg.from.id), msg.from.username || "");
    const text = String(msg.text || "").trim();

    enqueueChatTask(chatId, async () => {
      await purgeChatHistory(chatId);

      if (!msg.photo) {
        trackMessageId(chatId, msg.message_id);
      }

      const existing = resolveUserRecord(uid);
      usersDb[uid] = {
        ...existing,
        id: uid,
        username: msg.from.username || existing.username || "",
        display_name: [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ").trim() || "User"
      };
      scheduleSaveUsers();
      syncTelegramProfilePhoto(uid).catch(() => {});

      if (msg.photo && msg.photo.length > 0) {
        const plan = pendingPlan[uid] || "pro";
        const uname = msg.from.username ? `@${escapeHtml(msg.from.username)}` : escapeHtml(msg.from.first_name || "User");
        const photoId = msg.photo[msg.photo.length - 1].file_id;

        await sendCleanMessage(chatId, "✅ Screenshot လက်ခံရရှိပါပြီ။ Admin အတည်ပြုပေးသည်ကို ခဏစောင့်ပေးပါ။");

        await bot.sendPhoto(OWNER_ID, photoId, {
          caption:
            `💰 <b>New Payment Proof</b>\n` +
            `User: ${uname} (<code>${uid}</code>)\n` +
            `Requested Plan: <b>${escapeHtml(plan.toUpperCase())}</b>`,
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "✅ Confirm Plus (1M)", callback_data: `adm_plus_${uid}` },
                { text: "💎 Confirm Pro (3M)", callback_data: `adm_pro_${uid}` }
              ],
              [{ text: "❌ Reject", callback_data: `adm_rej_${uid}` }]
            ]
          }
        });
        return;
      }

      const startMatch = text.match(/^\/start(?:\s+(.+))?$/i);
      if (startMatch) {
        const param = (startMatch[1] || "").trim();
        if (param === "buy_plus" || param === "buy_pro") {
          const plan = param === "buy_plus" ? "plus" : "pro";
          pendingPlan[uid] = plan;
          const priceText = plan === "plus" ? "Plus (1 Month) — 3,000 MMK" : "Pro (3 Months) — 5,000 MMK";
          await sendCleanMessage(
            chatId,
            `💳 <b>Upgrade to ${escapeHtml(priceText)}</b>\n\n` +
            `KPay Number: <code>${escapeHtml(KPAY_NUMBER)}</code>\n` +
            `Account Name: <b>${escapeHtml(KPAY_NAME)}</b>\n\n` +
            `ငွေလွှဲပြီးပါက <b>Screenshot</b> ကို ဒီ Chat ထဲသို့ ပို့ပေးပါ။ Admin စစ်ဆေးပြီး ချက်ချင်း Approve ပေးပါမည်။`,
            { parse_mode: "HTML" }
          );
          return;
        }

        const u = resolveUserRecord(uid);
        const safeName = escapeHtml(msg.from.first_name || "Creator");
        const safeTier = escapeHtml(u.tier.toUpperCase());
        await sendCleanMessage(
          chatId,
          `👋 Welcome <b>${safeName}</b>!\n\n` +
          `Your ID: <code>${uid}</code>\n` +
          `Current Plan: <b>${safeTier}</b>\n\n` +
          `• <b>Plus (1 Month)</b>: 3,000 MMK (250MB, 1440p, 10/day)\n` +
          `• <b>Pro (3 Months)</b>: 5,000 MMK (500MB, 4K, 120 FPS Pro, Unlimited + Software Access)\n\n` +
          `Plan ဝယ်ယူရန် Website မှ Buy ခလုတ်ကို နှိပ်ပါ သို့မဟုတ် ငွေလွှဲ Screenshot ပို့ပေးပါ။`,
          {
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "⭐ Buy Plus (3,000 MMK)", callback_data: "select_plus" },
                  { text: "💎 Buy Pro (5,000 MMK)", callback_data: "select_pro" }
                ],
                [{ text: "🌐 Open TikTok Optimizer", url: `${ALLOWED_ORIGIN}/engine/` }]
              ]
            }
          }
        );
        return;
      }

      if (/^\/panel$/i.test(text) && uid === OWNER_ID) {
        await sendAdminPanel(chatId);
        return;
      }

      const delMatch = text.match(/^\/(?:del|delete)\s+(\d+)$/i);
      if (delMatch && uid === OWNER_ID) {
        const targetId = delMatch[1];
        const removed = deleteUserData(targetId);
        if (removed) {
          await sendCleanMessage(chatId, `🗑 User <code>${targetId}</code> ၏ Account နှင့် Data အားလုံးကို အပြီးတိုင် ဖျက်လိုက်ပါပြီ။`, { parse_mode: "HTML" });
        } else {
          await sendCleanMessage(chatId, `⚠️ User <code>${targetId}</code> ကို Database ထဲတွင် မတွေ့ပါ။`, { parse_mode: "HTML" });
        }
        return;
      }

      const resetMatch = text.match(/^\/reset\s+(\d+)$/i);
      if (resetMatch && uid === OWNER_ID) {
        const targetId = resetMatch[1];
        resetUserUsage(targetId);
        await sendCleanMessage(chatId, `🔄 User <code>${targetId}</code> ၏ Usage အကြိမ်ရေကို Reset လုပ်ပြီးပါပြီ။`, { parse_mode: "HTML" });
        return;
      }

      const u = resolveUserRecord(uid);
      await sendCleanMessage(
        chatId,
        `ℹ️ <b>Y2Z Engine Bot</b>\n\n` +
        `ID: <code>${uid}</code> · Plan: <b>${escapeHtml(u.tier.toUpperCase())}</b>\n` +
        `• /start — Plan များကြည့်ရန်နှင့် Upgrade လုပ်ရန်` +
        (uid === OWNER_ID ? `\n• /panel — Admin Panel ဖွင့်ရန်` : ""),
        { parse_mode: "HTML" }
      );
    });
  });

  bot.on("callback_query", (query) => {
    const data = query.data || "";
    const fromId = resolveCanonicalUserId(String(query.from.id), query.from.username || "");
    const chatId = query.message.chat.id;

    enqueueChatTask(chatId, async () => {
      if (data === "select_plus" || data === "select_pro") {
        await purgeChatHistory(chatId);
        const plan = data === "select_plus" ? "plus" : "pro";
        pendingPlan[fromId] = plan;
        const priceText = plan === "plus" ? "Plus (1 Month) — 3,000 MMK" : "Pro (3 Months) — 5,000 MMK";
        await bot.answerCallbackQuery(query.id);
        await sendCleanMessage(
          chatId,
          `💳 <b>Upgrade to ${escapeHtml(priceText)}</b>\n\n` +
          `KPay Number: <code>${escapeHtml(KPAY_NUMBER)}</code>\n` +
          `Account Name: <b>${escapeHtml(KPAY_NAME)}</b>\n\n` +
          `ငွေလွှဲ Screenshot ကို ဒီ Chat ထဲ ပို့ပေးပါ။`,
          { parse_mode: "HTML" }
        );
        return;
      }

      if (fromId !== OWNER_ID) {
        await bot.answerCallbackQuery(query.id, { text: "Admin only.", show_alert: true });
        return;
      }

      if (data.startsWith("adm_plus_")) {
        const targetId = data.replace("adm_plus_", "");
        setUserTier(targetId, "plus", 30);
        await bot.answerCallbackQuery(query.id, { text: "Plus Activated!" });
        await sendCleanMessage(chatId, `✅ User <code>${targetId}</code> upgraded to <b>PLUS (30 Days)</b>.`, { parse_mode: "HTML" });
        await sendCleanMessage(targetId, "🎉 သင်၏ <b>Plus (1 Month)</b> Plan ကို Admin မှ အတည်ပြုပေးလိုက်ပါပြီ! Website ကို Refresh လုပ်ပြီး အသုံးပြုနိုင်ပါပြီ။", { parse_mode: "HTML" }).catch(() => {});
      } else if (data.startsWith("adm_pro_")) {
        const targetId = data.replace("adm_pro_", "");
        setUserTier(targetId, "pro", 90);
        await bot.answerCallbackQuery(query.id, { text: "Pro Activated!" });
        await sendCleanMessage(chatId, `💎 User <code>${targetId}</code> upgraded to <b>PRO (90 Days)</b>.`, { parse_mode: "HTML" });
        await sendCleanMessage(targetId, "🎉 သင်၏ <b>Pro (3 Months)</b> Plan ကို Admin မှ အတည်ပြုပေးလိုက်ပါပြီ! 120 FPS Pro နှင့် Unlimited Upload ကို ချက်ချင်း သုံးနိုင်ပါပြီ။", { parse_mode: "HTML" }).catch(() => {});
      } else if (data.startsWith("adm_free_")) {
        const targetId = data.replace("adm_free_", "");
        setUserTier(targetId, "free", null);
        await bot.answerCallbackQuery(query.id, { text: "Set to Free." });
        await sendCleanMessage(chatId, `🆓 User <code>${targetId}</code> set to <b>FREE</b>.`, { parse_mode: "HTML" });
      } else if (data.startsWith("adm_rst_")) {
        const targetId = data.replace("adm_rst_", "");
        resetUserUsage(targetId);
        await bot.answerCallbackQuery(query.id, { text: "Usage Reset!" });
        await sendCleanMessage(chatId, `🔄 User <code>${targetId}</code> usage counter reset to 0.`, { parse_mode: "HTML" });
      } else if (data.startsWith("adm_del_")) {
        const targetId = data.replace("adm_del_", "");
        deleteUserData(targetId);
        await bot.answerCallbackQuery(query.id, { text: "User & Data Deleted!", show_alert: true });
        await sendCleanMessage(chatId, `🗑 User <code>${targetId}</code> ၏ Account နှင့် Data အားလုံးကို ဖျက်လိုက်ပါပြီ။`, { parse_mode: "HTML" });
      } else if (data.startsWith("adm_rej_")) {
        const targetId = data.replace("adm_rej_", "");
        await bot.answerCallbackQuery(query.id, { text: "Rejected." });
        await sendCleanMessage(chatId, `❌ Rejected payment for <code>${targetId}</code>.`, { parse_mode: "HTML" });
        await sendCleanMessage(targetId, "❌ သင်ပို့ထားသော ငွေလွှဲ Screenshot ကို အတည်မပြုနိုင်ပါ။ ကျေးဇူးပြု၍ Admin ထံ ဆက်သွယ်ပေးပါ။").catch(() => {});
      }
    });
  });
}

app.listen(PORT, () => {
  console.log(`YeYintZ Auth + VIP Bot Backend running on port ${PORT}`);
});

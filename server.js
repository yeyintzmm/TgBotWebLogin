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
const CLIENT_ID = String(process.env.TELEGRAM_CLIENT_ID || "").trim();
const OWNER_ID = String(process.env.OWNER_ID || "6010873017").trim();
const SESSION_SECRET = String(process.env.SESSION_SECRET || "yeyintz-secret-key-change-me").trim();
const ALLOWED_ORIGIN = String(process.env.ALLOWED_ORIGIN || "https://yeyintz.site").trim();

const KPAY_NUMBER = String(process.env.KPAY_NUMBER || "09xxxxxxxxx").trim();
const KPAY_NAME = String(process.env.KPAY_NAME || "Ye Yint").trim();

const PRO_USER_IDS = new Set((process.env.PRO_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));
const PLUS_USER_IDS = new Set((process.env.PLUS_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));

// ── Simple JSON Storage ──
const DB_DIR = path.join(__dirname, "db");
const USERS_DB_FILE = path.join(DB_DIR, "users.json");
const USAGE_DB_FILE = path.join(DB_DIR, "usage.json");

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

function loadJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function saveJson(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Failed to save JSON:", file, err.message);
  }
}

let usersDb = loadJson(USERS_DB_FILE, {});
let usageDb = loadJson(USAGE_DB_FILE, {});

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

function resolveUserRecord(uid) {
  const id = String(uid);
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
      saveJson(USERS_DB_FILE, usersDb);
    }
  }
  return rec;
}

function deleteUserData(uid) {
  const id = String(uid);
  const existed = Boolean(usersDb[id] || usageDb[id]);
  delete usersDb[id];
  delete usageDb[id];
  saveJson(USERS_DB_FILE, usersDb);
  saveJson(USAGE_DB_FILE, usageDb);
  return existed;
}

function resetUserUsage(uid) {
  const id = String(uid);
  delete usageDb[id];
  saveJson(USAGE_DB_FILE, usageDb);
}

function getUserUsage(uid) {
  const id = String(uid);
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

// ── Signed Session Token Helpers ──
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

// ── Express Middleware (Built-in CORS & Cookie Parser) ──
app.set("trust proxy", 1);
app.use(express.json());

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use((req, _res, next) => {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies.y2z_session;
  const session = verifySession(bearer || cookieToken);
  req.userId = session && session.id ? String(session.id) : null;
  next();
});

// ── Telegram OIDC / Login Verification ──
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

// ── API Endpoints ──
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

app.get("/api/me", (req, res) => {
  const stats = getGlobalStats();
  if (!req.userId) {
    return res.json({
      user: null,
      logged_in: false,
      botUsername: BOT_USERNAME,
      usage: { used: 0, limit: TIER_CONFIG.free.dailyLimit, remaining: TIER_CONFIG.free.dailyLimit },
      ...stats
    });
  }

  const rec = resolveUserRecord(req.userId);
  const cfg = TIER_CONFIG[rec.tier] || TIER_CONFIG.free;
  const usage = getUserUsage(req.userId);

  res.json({
    logged_in: true,
    botUsername: BOT_USERNAME,
    user: {
      id: rec.id,
      username: rec.username,
      display_name: rec.display_name,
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
      if (claims && claims.sub) {
        tgUser = {
          id: String(claims.sub),
          username: claims.preferred_username || claims.username || "",
          display_name: claims.name || claims.given_name || "Telegram User"
        };
      }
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
          redirect_uri: String(body.redirect_uri || `${ALLOWED_ORIGIN}/engine/`)
        })
      });
      const tokenJson = await tokenRes.json();
      const claims = decodeJwtPayload(tokenJson.id_token);
      if (!claims || !claims.sub) {
        return res.status(401).json({ ok: false, error: "Telegram OIDC token exchange failed." });
      }
      tgUser = {
        id: String(claims.sub),
        username: claims.preferred_username || claims.username || "",
        display_name: claims.name || claims.given_name || "Telegram User"
      };
    } else if (body.id && body.hash) {
      if (!verifyLegacyTelegramHash(body)) {
        return res.status(401).json({ ok: false, error: "Invalid Telegram signature." });
      }
      tgUser = {
        id: String(body.id),
        username: body.username || "",
        display_name: [body.first_name, body.last_name].filter(Boolean).join(" ").trim() || "Telegram User"
      };
    } else if (body.user && body.user.id) {
      tgUser = {
        id: String(body.user.id),
        username: body.user.username || "",
        display_name: [body.user.first_name, body.user.last_name].filter(Boolean).join(" ").trim() || "Telegram User"
      };
    }

    if (!tgUser || !tgUser.id) {
      return res.status(400).json({ ok: false, error: "Unsupported Telegram auth payload." });
    }

    const existing = resolveUserRecord(tgUser.id);
    const updated = {
      ...existing,
      id: tgUser.id,
      username: tgUser.username || existing.username || "",
      display_name: tgUser.display_name || existing.display_name || "User"
    };
    usersDb[tgUser.id] = updated;
    saveJson(USERS_DB_FILE, usersDb);

    const sessionToken = signSession({ id: tgUser.id, ts: Date.now() });
    res.setHeader(
      "Set-Cookie",
      `y2z_session=${sessionToken}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=None`
    );

    const cfg = TIER_CONFIG[updated.tier] || TIER_CONFIG.free;
    const usage = getUserUsage(tgUser.id);
    const stats = getGlobalStats();

    res.json({
      ok: true,
      token: sessionToken,
      botUsername: BOT_USERNAME,
      user: {
        id: updated.id,
        username: updated.username,
        display_name: updated.display_name,
        tier: cfg,
        expire: updated.expire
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
  saveJson(USAGE_DB_FILE, usageDb);

  res.json({ ok: true, usage: getUserUsage(id), ...getGlobalStats() });
});

app.post("/api/logout", (_req, res) => {
  res.setHeader("Set-Cookie", "y2z_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None");
  res.json({ ok: true });
});

// ── Telegram VIP Payment & Admin Bot (HTML Parse Mode — Safe from _ underscores) ──
if (BOT_TOKEN) {
  const bot = new TelegramBot(BOT_TOKEN, { polling: true });
  const pendingPlan = {};

  function setUserTier(uid, tierKey, days) {
    const id = String(uid);
    const rec = resolveUserRecord(id);
    rec.tier = tierKey;
    rec.expire = days ? new Date(Date.now() + days * 86400000).toISOString() : null;
    usersDb[id] = rec;
    saveJson(USERS_DB_FILE, usersDb);
    return rec;
  }

  function sendAdminPanel(chatId) {
    const allIds = Array.from(new Set([...Object.keys(usersDb), ...PRO_USER_IDS, ...PLUS_USER_IDS]));
    if (!allIds.length) {
      return bot.sendMessage(chatId, "📭 No registered users in database yet.");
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

    return bot.sendMessage(chatId, lines.join("\n"), {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: keyboard }
    });
  }

  bot.onText(/\/start(?:\s+(.+))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const uid = String(msg.from.id);
    const param = (match && match[1] ? match[1].trim() : "");

    const existing = resolveUserRecord(uid);
    usersDb[uid] = {
      ...existing,
      id: uid,
      username: msg.from.username || existing.username || "",
      display_name: [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ").trim() || "User"
    };
    saveJson(USERS_DB_FILE, usersDb);

    if (param === "buy_plus" || param === "buy_pro") {
      const plan = param === "buy_plus" ? "plus" : "pro";
      pendingPlan[uid] = plan;
      const priceText = plan === "plus" ? "Plus (1 Month) — 3,000 MMK" : "Pro (3 Months) — 5,000 MMK";
      return bot.sendMessage(
        chatId,
        `💳 <b>Upgrade to ${escapeHtml(priceText)}</b>\n\n` +
        `KPay Number: <code>${escapeHtml(KPAY_NUMBER)}</code>\n` +
        `Account Name: <b>${escapeHtml(KPAY_NAME)}</b>\n\n` +
        `ငွေလွှဲပြီးပါက <b>Screenshot</b> ကို ဒီ Chat ထဲသို့ ပို့ပေးပါ။ Admin စစ်ဆေးပြီး ချက်ချင်း Approve ပေးပါမည်။`,
        { parse_mode: "HTML" }
      );
    }

    const u = resolveUserRecord(uid);
    const safeName = escapeHtml(msg.from.first_name || "Creator");
    const safeTier = escapeHtml(u.tier.toUpperCase());
    await bot.sendMessage(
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
  });

  // Admin Panel Command
  bot.onText(/\/panel/, async (msg) => {
    if (String(msg.from.id) !== OWNER_ID) return;
    await sendAdminPanel(msg.chat.id);
  });

  // Admin Delete User Account & Data Command: /del <user_id>
  bot.onText(/\/(?:del|delete)\s+(\d+)/, async (msg, match) => {
    if (String(msg.from.id) !== OWNER_ID) return;
    const targetId = match[1];
    const removed = deleteUserData(targetId);
    if (removed) {
      await bot.sendMessage(msg.chat.id, `🗑 User <code>${targetId}</code> ၏ Account နှင့် Data အားလုံးကို အပြီးတိုင် ဖျက်လိုက်ပါပြီ။`, { parse_mode: "HTML" });
    } else {
      await bot.sendMessage(msg.chat.id, `⚠️ User <code>${targetId}</code> ကို Database ထဲတွင် မတွေ့ပါ။`, { parse_mode: "HTML" });
    }
  });

  // Admin Reset User Daily Usage Command: /reset <user_id>
  bot.onText(/\/reset\s+(\d+)/, async (msg, match) => {
    if (String(msg.from.id) !== OWNER_ID) return;
    const targetId = match[1];
    resetUserUsage(targetId);
    await bot.sendMessage(msg.chat.id, `🔄 User <code>${targetId}</code> ၏ Usage အကြိမ်ရေကို Reset လုပ်ပြီးပါပြီ။`, { parse_mode: "HTML" });
  });

  // Receive Payment Screenshot
  bot.on("photo", async (msg) => {
    const uid = String(msg.from.id);
    const plan = pendingPlan[uid] || "pro";
    const uname = msg.from.username ? `@${escapeHtml(msg.from.username)}` : escapeHtml(msg.from.first_name || "User");
    const photoId = msg.photo[msg.photo.length - 1].file_id;

    await bot.sendMessage(msg.chat.id, "✅ Screenshot လက်ခံရရှိပါပြီ။ Admin အတည်ပြုပေးသည်ကို ခဏစောင့်ပေးပါ။");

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
  });

  // Inline Button Callbacks
  bot.on("callback_query", async (query) => {
    const data = query.data || "";
    const fromId = String(query.from.id);

    if (data === "select_plus" || data === "select_pro") {
      const plan = data === "select_plus" ? "plus" : "pro";
      pendingPlan[fromId] = plan;
      const priceText = plan === "plus" ? "Plus (1 Month) — 3,000 MMK" : "Pro (3 Months) — 5,000 MMK";
      await bot.answerCallbackQuery(query.id);
      return bot.sendMessage(
        query.message.chat.id,
        `💳 <b>Upgrade to ${escapeHtml(priceText)}</b>\n\n` +
        `KPay Number: <code>${escapeHtml(KPAY_NUMBER)}</code>\n` +
        `Account Name: <b>${escapeHtml(KPAY_NAME)}</b>\n\n` +
        `ငွေလွှဲ Screenshot ကို ဒီ Chat ထဲ ပို့ပေးပါ။`,
        { parse_mode: "HTML" }
      );
    }

    if (fromId !== OWNER_ID) {
      return bot.answerCallbackQuery(query.id, { text: "Admin only.", show_alert: true });
    }

    if (data.startsWith("adm_plus_")) {
      const targetId = data.replace("adm_plus_", "");
      setUserTier(targetId, "plus", 30);
      await bot.answerCallbackQuery(query.id, { text: "Plus Activated!" });
      await bot.sendMessage(query.message.chat.id, `✅ User <code>${targetId}</code> upgraded to <b>PLUS (30 Days)</b>.`, { parse_mode: "HTML" });
      await bot.sendMessage(targetId, "🎉 သင်၏ <b>Plus (1 Month)</b> Plan ကို Admin မှ အတည်ပြုပေးလိုက်ပါပြီ! Website ကို Refresh လုပ်ပြီး အသုံးပြုနိုင်ပါပြီ။", { parse_mode: "HTML" }).catch(() => {});
    } else if (data.startsWith("adm_pro_")) {
      const targetId = data.replace("adm_pro_", "");
      setUserTier(targetId, "pro", 90);
      await bot.answerCallbackQuery(query.id, { text: "Pro Activated!" });
      await bot.sendMessage(query.message.chat.id, `💎 User <code>${targetId}</code> upgraded to <b>PRO (90 Days)</b>.`, { parse_mode: "HTML" });
      await bot.sendMessage(targetId, "🎉 သင်၏ <b>Pro (3 Months)</b> Plan ကို Admin မှ အတည်ပြုပေးလိုက်ပါပြီ! 120 FPS Pro နှင့် Unlimited Upload ကို ချက်ချင်း သုံးနိုင်ပါပြီ။", { parse_mode: "HTML" }).catch(() => {});
    } else if (data.startsWith("adm_free_")) {
      const targetId = data.replace("adm_free_", "");
      setUserTier(targetId, "free", null);
      await bot.answerCallbackQuery(query.id, { text: "Set to Free." });
      await bot.sendMessage(query.message.chat.id, `🆓 User <code>${targetId}</code> set to <b>FREE</b>.`, { parse_mode: "HTML" });
    } else if (data.startsWith("adm_rst_")) {
      const targetId = data.replace("adm_rst_", "");
      resetUserUsage(targetId);
      await bot.answerCallbackQuery(query.id, { text: "Usage Reset!" });
      await bot.sendMessage(query.message.chat.id, `🔄 User <code>${targetId}</code> usage counter reset to 0.`, { parse_mode: "HTML" });
    } else if (data.startsWith("adm_del_")) {
      const targetId = data.replace("adm_del_", "");
      deleteUserData(targetId);
      await bot.answerCallbackQuery(query.id, { text: "User & Data Deleted!", show_alert: true });
      await bot.sendMessage(query.message.chat.id, `🗑 User <code>${targetId}</code> ၏ Account နှင့် Data အားလုံးကို ဖျက်လိုက်ပါပြီ။`, { parse_mode: "HTML" });
    } else if (data.startsWith("adm_rej_")) {
      const targetId = data.replace("adm_rej_", "");
      await bot.answerCallbackQuery(query.id, { text: "Rejected." });
      await bot.sendMessage(query.message.chat.id, `❌ Rejected payment for <code>${targetId}</code>.`, { parse_mode: "HTML" });
      await bot.sendMessage(targetId, "❌ သင်ပို့ထားသော ငွေလွှဲ Screenshot ကို အတည်မပြုနိုင်ပါ။ ကျေးဇူးပြု၍ Admin ထံ ဆက်သွယ်ပေးပါ။").catch(() => {});
    }
  });
}

app.listen(PORT, () => {
  console.log(`YeYintZ Auth + VIP Bot Backend running on port ${PORT}`);
});

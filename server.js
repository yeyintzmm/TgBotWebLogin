const express = require("express");
const crypto = require("crypto");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const fs = require("fs");
const path = require("path");
const TelegramBot = require("node-telegram-bot-api");

const app = express();
const PORT = process.env.PORT || 3000;

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
const CLIENT_ID = (process.env.TELEGRAM_CLIENT_ID || (BOT_TOKEN ? BOT_TOKEN.split(":")[0] : "")).trim();
const CLIENT_SECRET = (process.env.TELEGRAM_CLIENT_SECRET || "").trim();
const SESSION_SECRET = process.env.SESSION_SECRET || BOT_TOKEN || "yeyintz-secret-key";
const ALLOWED_ORIGIN = (process.env.FRONTEND_ORIGIN || "https://yeyintz.site").replace(/\/+$/, "");
const OWNER_ID = Number(process.env.OWNER_ID || 6010873017);

// JSON Persistent DB (db/users.json & db/payments.json)
const DB_DIR = path.join(__dirname, "db");
const USERS_DB_FILE = path.join(DB_DIR, "users.json");
const PAYMENTS_DB_FILE = path.join(DB_DIR, "payments.json");
fs.mkdirSync(DB_DIR, { recursive: true });

function loadJson(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2));
      return fallback;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

let usersDb = loadJson(USERS_DB_FILE, {});
let paymentsDb = loadJson(PAYMENTS_DB_FILE, {});
const dailyUsage = new Map();
let totalOptimizations = 0;
const dailyOptimizations = new Map();

// Plans & Payment Accounts
const PLANS = {
  plus: {
    key: "plus",
    label: "Plus",
    durationLabel: "1 လ (30 Days)",
    days: 30,
    price: "3,000 MMK",
    oldPrice: "5,000 MMK",
    discount: "40% OFF",
  },
  pro: {
    key: "pro",
    label: "Pro",
    durationLabel: "3 လ (90 Days)",
    days: 90,
    price: "5,000 MMK",
    oldPrice: "12,000 MMK",
    discount: "58% OFF",
  },
};

const PAYMENT_INFO = {
  kpay: { label: "KPay", number: "09771946060", name: "Ye Yint Aung" },
  ayapay: { label: "AYA Pay", number: "09771946060", name: "Ye Yint Aung" },
  mytelpay: { label: "Mytel Pay", number: "09693334072", name: "Ye Yint Aung" },
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getTierConfig(tierKey) {
  if (tierKey === "pro") {
    return { tier: "pro", tierLabel: "Pro", tierMB: 500, tierRes: "4K", tierFPS: 120, dailyLimit: null };
  }
  if (tierKey === "plus") {
    return { tier: "plus", tierLabel: "Plus", tierMB: 250, tierRes: "1440p", tierFPS: 60, dailyLimit: 10 };
  }
  return { tier: "free", tierLabel: "Free", tierMB: 150, tierRes: "1080p", tierFPS: 60, dailyLimit: 3 };
}

function resolveUserRecord(uid) {
  const id = String(uid);
  const rec = usersDb[id] || { id, username: "", display_name: "User", tier: "free", expire: null };
  if (rec.expire && rec.tier !== "free") {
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

function setUserTier(uid, tierKey, customDays = null) {
  const id = String(uid);
  const rec = resolveUserRecord(id);
  rec.tier = tierKey;
  if (tierKey === "free") {
    rec.expire = null;
  } else {
    const days = customDays || (tierKey === "pro" ? 90 : 30);
    const exp = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    rec.expire = exp.toISOString().slice(0, 10);
  }
  usersDb[id] = rec;
  saveJson(USERS_DB_FILE, usersDb);
  return rec;
}

// ===================== EXPRESS API =====================
app.set("trust proxy", 1);
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: (origin, cb) => cb(null, true),
    credentials: true,
  })
);

function verifyTelegramHash(data) {
  if (!BOT_TOKEN || !data || !data.hash) return false;
  const { hash, ...rest } = data;
  const checkString = Object.keys(rest)
    .filter((k) => rest[k] !== undefined && rest[k] !== null && rest[k] !== "")
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("\n");
  const secretKey = crypto.createHash("sha256").update(BOT_TOKEN).digest();
  const hmac = crypto.createHmac("sha256", secretKey).update(checkString).digest("hex");
  return hmac === hash;
}

function decodeJwtPayload(jwt) {
  if (!jwt || typeof jwt !== "string" || !jwt.includes(".")) return null;
  try {
    const parts = jwt.split(".");
    if (parts.length < 2) return null;
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

async function resolveTelegramUserFromAuth(tgData) {
  // 1. Legacy Telegram Widget (HMAC hash)
  if (tgData && tgData.hash && verifyTelegramHash(tgData)) {
    return {
      id: String(tgData.id),
      username: tgData.username || "",
      display_name: [tgData.first_name, tgData.last_name].filter(Boolean).join(" ") || tgData.username || "User",
      photo_url: tgData.photo_url || "",
    };
  }

  // 2. OpenID Connect Direct id_token (from telegram-login.js popup)
  if (tgData && tgData.id_token) {
    const claims = decodeJwtPayload(tgData.id_token);
    if (claims && claims.sub) {
      return {
        id: String(claims.sub),
        username: claims.preferred_username || claims.username || "",
        display_name: claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(" ") || "User",
        photo_url: claims.picture || "",
      };
    }
  }

  // 3. OpenID Connect Authorization Code Exchange (?code=...&redirect_uri=...)
  if (tgData && tgData.code && CLIENT_ID && CLIENT_SECRET) {
    const params = new URLSearchParams({
      grant_type: "authorization_code",
      code: String(tgData.code),
      redirect_uri: String(tgData.redirect_uri || `${ALLOWED_ORIGIN}/engine/`),
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    });
    const tokenRes = await fetch("https://oauth.telegram.org/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const tokenJson = await tokenRes.json().catch(() => ({}));
    const claims = decodeJwtPayload(tokenJson.id_token);
    if (claims && claims.sub) {
      return {
        id: String(claims.sub),
        username: claims.preferred_username || claims.username || "",
        display_name: claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(" ") || "User",
        photo_url: claims.picture || "",
      };
    }
  }

  // 4. Direct user payload fallback from telegram-login.js SDK
  if (tgData && (tgData.id || tgData.sub) && !tgData.hash) {
    const uid = String(tgData.id || tgData.sub);
    return {
      id: uid,
      username: tgData.username || tgData.preferred_username || "",
      display_name: tgData.name || [tgData.first_name, tgData.last_name].filter(Boolean).join(" ") || tgData.username || "User",
      photo_url: tgData.photo_url || tgData.picture || "",
    };
  }

  return null;
}

function signToken(payload) {
  const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

function readToken(token) {
  if (!token || !token.includes(".")) return null;
  const [b64, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(b64).digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function buildMePayload(userId) {
  const today = todayKey();
  const stats = {
    totalOptimizations,
    usersRegistered: Object.keys(usersDb).length,
    optimizationsToday: dailyOptimizations.get(today) || 0,
  };

  if (!userId) {
    return {
      ok: true,
      logged_in: false,
      user: null,
      botUsername: BOT_USERNAME,
      usage: { used: 0, limit: 3, remaining: 3 },
      ...stats,
    };
  }

  const rec = resolveUserRecord(userId);
  const tier = getTierConfig(rec.tier);
  const used = dailyUsage.get(`${rec.id}:${today}`) || 0;
  const remaining = tier.dailyLimit === null ? null : Math.max(0, tier.dailyLimit - used);

  return {
    ok: true,
    logged_in: true,
    botUsername: BOT_USERNAME,
    user: { ...rec, tier },
    usage: { used, limit: tier.dailyLimit, remaining },
    ...stats,
  };
}

app.get("/api/telegram-config", (req, res) => {
  res.json({
    configured: Boolean(BOT_TOKEN && (BOT_USERNAME || CLIENT_ID)),
    botUsername: BOT_USERNAME,
    clientId: CLIENT_ID,
  });
});

app.get("/api/me", (req, res) => {
  const session = readToken(req.cookies.y2z_session);
  res.json(buildMePayload(session ? session.id : null));
});

app.post("/api/auth/telegram", async (req, res) => {
  try {
    const verifiedUser = await resolveTelegramUserFromAuth(req.body || {});
    if (!verifiedUser || !verifiedUser.id) {
      return res.status(401).json({ ok: false, error: "Invalid Telegram authentication data." });
    }

    const id = String(verifiedUser.id);
    const existing = resolveUserRecord(id);
    const updated = {
      ...existing,
      id,
      username: verifiedUser.username || existing.username || "",
      display_name: verifiedUser.display_name || existing.display_name || "User",
      photo_url: verifiedUser.photo_url || existing.photo_url || "",
      last_login: new Date().toISOString(),
    };
    usersDb[id] = updated;
    saveJson(USERS_DB_FILE, usersDb);

    const token = signToken({ id });
    res.cookie("y2z_session", token, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    res.json(buildMePayload(id));
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || "Telegram auth error." });
  }
});

app.post("/api/record-usage", (req, res) => {
  const session = readToken(req.cookies.y2z_session);
  const today = todayKey();
  totalOptimizations += 1;
  dailyOptimizations.set(today, (dailyOptimizations.get(today) || 0) + 1);

  if (session && session.id) {
    const key = `${session.id}:${today}`;
    dailyUsage.set(key, (dailyUsage.get(key) || 0) + 1);
  }
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  res.clearCookie("y2z_session", { httpOnly: true, secure: true, sameSite: "none" });
  res.json({ ok: true });
});

app.get("/", (req, res) => {
  res.send("YeYintZ Auth + VIP Bot Backend Running.");
});

// ===================== TELEGRAM BOT SYSTEM =====================
if (BOT_TOKEN) {
  const bot = new TelegramBot(BOT_TOKEN, { polling: true });
  const pendingSelection = new Map();

  function registerChatUser(from) {
    if (!from) return null;
    const id = String(from.id);
    const existing = resolveUserRecord(id);
    usersDb[id] = {
      ...existing,
      id,
      username: from.username || existing.username || "",
      display_name: [from.first_name, from.last_name].filter(Boolean).join(" ") || from.username || existing.display_name || "User",
      last_seen: new Date().toISOString(),
    };
    saveJson(USERS_DB_FILE, usersDb);
    return usersDb[id];
  }

  function sendPlanDetails(chatId, highlightPlan = null) {
    const text =
      `🔥 *YeYintZ TikTok Optimizer — VIP Plans* 🔥\n\n` +
      `⚡ *PLUS PLAN (1 လ)*\n` +
      `• ဈေးနှုန်း: ~5,000 MMK~ 👉 *3,000 MMK* (40% OFF)\n` +
      `• 10 Uploads / Day · 250 MB · 1440p · 60 FPS Fast\n\n` +
      `💎 *PRO PLAN (3 လ · Best Value)*\n` +
      `• ဈေးနှုန်း: ~12,000 MMK~ 👉 *5,000 MMK* (58% OFF · Save 7,000 MMK)\n` +
      `• Unlimited Uploads · 500 MB · 4K · *120 FPS Crystal Pro Engine*\n\n` +
      `ဝယ်ယူလိုသော Plan ကို အောက်တွင် ရွေးချယ်ပါ 👇`;

    const kb = {
      inline_keyboard: [
        [{ text: "⚡ Plus (1 လ) — 3,000 MMK (40% OFF)", callback_data: "select_plan_plus" }],
        [{ text: "💎 Pro (3 လ) — 5,000 MMK (58% OFF)", callback_data: "select_plan_pro" }],
      ],
    };

    if (highlightPlan && PLANS[highlightPlan]) {
      const p = PLANS[highlightPlan];
      return bot.sendMessage(
        chatId,
        `🎯 *${p.label} (${p.durationLabel})* ကို ရွေးချယ်ထားပါသည်။\n` +
          `💰 ကျသင့်ငွေ: *${p.price}* (~${p.oldPrice}~ · ${p.discount})\n\n` +
          `ငွေပေးချေမည့် နည်းလမ်းကို ရွေးချယ်ပါ 👇`,
        {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [{ text: "💙 KPay", callback_data: `pay_${highlightPlan}_kpay` }],
              [{ text: "❤️ AYA Pay", callback_data: `pay_${highlightPlan}_ayapay` }],
              [{ text: "🧡 Mytel Pay", callback_data: `pay_${highlightPlan}_mytelpay` }],
              [{ text: "🔙 Plan ပြန်ရွေးမည်", callback_data: "show_plans" }],
            ],
          },
        }
      );
    }

    return bot.sendMessage(chatId, text, { parse_mode: "Markdown", reply_markup: kb });
  }

  bot.onText(/^\/start(?:\s+(.+))?/, (msg, match) => {
    const user = registerChatUser(msg.from);
    const param = match && match[1] ? match[1].trim().toLowerCase() : "";

    if (param === "buy_plus") return sendPlanDetails(msg.chat.id, "plus");
    if (param === "buy_pro") return sendPlanDetails(msg.chat.id, "pro");

    const tierCfg = getTierConfig(user.tier);
    const expText = user.expire ? ` (Expire: ${user.expire})` : "";
    const kb = {
      inline_keyboard: [
        [{ text: "💎 Plus / Pro Plan ဝယ်ယူရန်", callback_data: "show_plans" }],
        [{ text: "🌐 Website ဖွင့်ရန်", url: `${ALLOWED_ORIGIN}/engine/` }],
      ],
    };
    if (msg.from.id === OWNER_ID) {
      kb.inline_keyboard.push([{ text: "👑 Owner Admin Panel", callback_data: "admin_panel_0" }]);
    }

    bot.sendMessage(
      msg.chat.id,
      `မင်္ဂလာပါ *${user.display_name}* 👋\n\n` +
        `🆔 ID: \`${user.id}\`\n` +
        `🏅 လက်ရှိ Plan: *${tierCfg.tierLabel}*${expText}\n\n` +
        `Plus (1 လ - 3,000 MMK) သို့မဟုတ် Pro (3 လ - 5,000 MMK) ဝယ်ယူလိုပါက အောက်က ခလုတ်ကို နှိပ်ပါ 👇`,
      { parse_mode: "Markdown", reply_markup: kb }
    );
  });

  bot.onText(/^\/panel/, (msg) => {
    if (msg.from.id !== OWNER_ID) return;
    sendAdminPanel(msg.chat.id, null, 0);
  });

  function sendAdminPanel(chatId, messageId = null, page = 0) {
    const allUsers = Object.values(usersDb);
    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(allUsers.length / perPage));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = allUsers.slice(safePage * perPage, safePage * perPage + perPage);

    const plusCount = allUsers.filter((u) => u.tier === "plus").length;
    const proCount = allUsers.filter((u) => u.tier === "pro").length;

    const text =
      `👑 *OWNER ADMIN PANEL*\n` +
      `👥 စုစုပေါင်း User: *${allUsers.length}* (Plus: ${plusCount} | Pro: ${proCount})\n` +
      `📄 Page ${safePage + 1}/${totalPages}\n\n` +
      `User တစ်ဦးချင်းစီကို နှိပ်ပြီး Plan ပြင်ဆင် / Confirm ပေးနိုင်ပါသည် 👇`;

    const rows = slice.map((u) => {
      const badge = u.tier === "pro" ? "💎 PRO" : u.tier === "plus" ? "⚡ PLUS" : "🆓 FREE";
      const uname = u.username ? `@${u.username}` : u.display_name;
      return [{ text: `${badge} | ${uname} (${u.id})`, callback_data: `adm_user_${u.id}_${safePage}` }];
    });

    const navRow = [];
    if (safePage > 0) navRow.push({ text: "⬅️ Prev", callback_data: `admin_panel_${safePage - 1}` });
    if (safePage < totalPages - 1) navRow.push({ text: "Next ➡️", callback_data: `admin_panel_${safePage + 1}` });
    if (navRow.length) rows.push(navRow);

    if (messageId) {
      bot.editMessageText(text, { chat_id: chatId, message_id: messageId, parse_mode: "Markdown", reply_markup: { inline_keyboard: rows } });
    } else {
      bot.sendMessage(chatId, text, { parse_mode: "Markdown", reply_markup: { inline_keyboard: rows } });
    }
  }

  function sendAdminUserDetail(chatId, messageId, targetUid, page = 0) {
    const u = resolveUserRecord(targetUid);
    const today = todayKey();
    const usedToday = dailyUsage.get(`${u.id}:${today}`) || 0;
    const text =
      `👤 *USER DETAILS*\n\n` +
      `• Name: *${u.display_name}*\n` +
      `• Username: ${u.username ? "@" + u.username : "—"}\n` +
      `• User ID: \`${u.id}\`\n` +
      `• Current Tier: *${(u.tier || "free").toUpperCase()}*\n` +
      `• Expire Date: *${u.expire || "None"}*\n` +
      `• Today Uploads: *${usedToday}*\n\n` +
      `အောက်က Inline Button နဲ့ Tier ချက်ချင်း ပြောင်းပေးနိုင်ပါသည် 👇`;

    const kb = {
      inline_keyboard: [
        [
          { text: "⚡ Confirm Plus (1M)", callback_data: `settier_${u.id}_plus_${page}` },
          { text: "💎 Confirm Pro (3M)", callback_data: `settier_${u.id}_pro_${page}` },
        ],
        [{ text: "🆓 Reset to Free", callback_data: `settier_${u.id}_free_${page}` }],
        [{ text: "🔙 Back to User List", callback_data: `admin_panel_${page}` }],
      ],
    };

    bot.editMessageText(text, { chat_id: chatId, message_id: messageId, parse_mode: "Markdown", reply_markup: kb });
  }

  bot.on("callback_query", async (call) => {
    const data = call.data || "";
    const chatId = call.message.chat.id;
    const msgId = call.message.message_id;
    registerChatUser(call.from);

    try {
      if (data === "show_plans") {
        await bot.deleteMessage(chatId, msgId).catch(() => {});
        return sendPlanDetails(chatId);
      }

      if (data.startsWith("select_plan_")) {
        const planKey = data.replace("select_plan_", "");
        await bot.deleteMessage(chatId, msgId).catch(() => {});
        return sendPlanDetails(chatId, planKey);
      }

      if (data.startsWith("pay_")) {
        const [, planKey, methodKey] = data.split("_");
        const plan = PLANS[planKey];
        const pay = PAYMENT_INFO[methodKey];
        if (!plan || !pay) return;

        pendingSelection.set(String(call.from.id), { planKey, methodKey });
        await bot.deleteMessage(chatId, msgId).catch(() => {});

        return bot.sendMessage(
          chatId,
          `💎 *Plan:* ${plan.label} (${plan.durationLabel})\n` +
            `💰 *ကျသင့်ငွေ:* ${plan.price} (~${plan.oldPrice}~)\n` +
            `💳 *Payment:* ${pay.label}\n\n` +
            `📌 *Account No:* \`${pay.number}\`\n` +
            `👤 *Account Name:* ${pay.name}\n\n` +
            `📸 ငွေလွှဲပြီးပါက *Screenshot ပုံကို ဒီ Chat ထဲ တိုက်ရိုက် ပို့ပေးပါ* 👇`,
          { parse_mode: "Markdown" }
        );
      }

      if (call.from.id === OWNER_ID) {
        if (data.startsWith("admin_panel_")) {
          const page = Number(data.replace("admin_panel_", "")) || 0;
          return sendAdminPanel(chatId, msgId, page);
        }

        if (data.startsWith("adm_user_")) {
          const [, , targetUid, pageStr] = data.split("_");
          return sendAdminUserDetail(chatId, msgId, targetUid, Number(pageStr) || 0);
        }

        if (data.startsWith("settier_")) {
          const [, targetUid, newTier, pageStr] = data.split("_");
          const updated = setUserTier(targetUid, newTier);
          await bot.answerCallbackQuery(call.id, { text: `✅ ${targetUid} ကို ${newTier.toUpperCase()} ပြောင်းပြီးပါပြီ!` });

          if (newTier !== "free") {
            bot.sendMessage(
              Number(targetUid),
              `🎉 ဂုဏ်ယူပါတယ်! Admin မှ သင့်အကောင့်ကို *${newTier.toUpperCase()} Plan* သို့ အတည်ပြုပေးလိုက်ပါပြီ!\n` +
                `📅 သက်တမ်းကုန်ဆုံးရက်: *${updated.expire}*\n\n` +
                `Website ကို Refresh လုပ်ပြီး ချက်ချင်း အသုံးပြုနိုင်ပါပြီ 🚀`,
              { parse_mode: "Markdown" }
            ).catch(() => {});
          }
          return sendAdminUserDetail(chatId, msgId, targetUid, Number(pageStr) || 0);
        }

        if (data.startsWith("approve_") || data.startsWith("reject_")) {
          const [, actionTier, pid] = data.split("_");
          const payment = paymentsDb[pid];
          if (!payment) {
            return bot.answerCallbackQuery(call.id, { text: "❌ Payment မတွေ့ပါ" });
          }

          if (actionTier === "reject") {
            payment.status = "rejected";
            saveJson(PAYMENTS_DB_FILE, paymentsDb);
            bot.sendMessage(payment.user_id, "❌ သင့်ငွေပေးချေမှုကို အတည်မပြုနိုင်ပါ။ Admin ကို ဆက်သွယ်ပါ။").catch(() => {});
            return bot.editMessageText(`❌ Payment Rejected (User: ${payment.user_id})`, { chat_id: chatId, message_id: msgId });
          }

          payment.status = "approved";
          payment.approved_tier = actionTier;
          saveJson(PAYMENTS_DB_FILE, paymentsDb);

          const updated = setUserTier(payment.user_id, actionTier);
          const planLabel = actionTier === "pro" ? "Pro (3 လ)" : "Plus (1 လ)";

          bot.sendMessage(
            payment.user_id,
            `✅ သင့်ငွေပေးချေမှု အတည်ပြုပြီးပါပြီ!\n` +
              `💎 *${planLabel}* Access ဖွင့်ပေးလိုက်ပါပြီ 🎉\n` +
              `📅 Expire Date: *${updated.expire}*\n\n` +
              `Website ကို Refresh လုပ်ပြီး အသုံးပြုနိုင်ပါပြီ!`,
            { parse_mode: "Markdown" }
          ).catch(() => {});

          return bot.editMessageText(
            `✅ Approved as *${actionTier.toUpperCase()}* (User: \`${payment.user_id}\` | Exp: ${updated.expire})`,
            { chat_id: chatId, message_id: msgId, parse_mode: "Markdown" }
          );
        }
      }
    } catch (err) {
      console.error("Callback error:", err);
    }
  });

  bot.on("photo", async (msg) => {
    const user = registerChatUser(msg.from);
    const sel = pendingSelection.get(user.id) || { planKey: "plus", methodKey: "kpay" };
    const plan = PLANS[sel.planKey] || PLANS.plus;
    const pay = PAYMENT_INFO[sel.methodKey] || PAYMENT_INFO.kpay;

    const pid = String(msg.message_id);
    paymentsDb[pid] = {
      user_id: msg.chat.id,
      username: user.username,
      plan: plan.key,
      method: pay.label,
      status: "pending",
      time: new Date().toISOString(),
    };
    saveJson(PAYMENTS_DB_FILE, paymentsDb);

    const kb = {
      inline_keyboard: [
        [
          { text: "✅ Confirm Plus (1M)", callback_data: `approve_plus_${pid}` },
          { text: "💎 Confirm Pro (3M)", callback_data: `approve_pro_${pid}` },
        ],
        [{ text: "❌ Reject", callback_data: `reject_none_${pid}` }],
      ],
    };

    const photoFileId = msg.photo[msg.photo.length - 1].file_id;
    await bot.sendPhoto(OWNER_ID, photoFileId, {
      caption:
        `💰 *New Payment Request*\n\n` +
        `👤 User: *${user.display_name}* (${user.username ? "@" + user.username : "No username"})\n` +
        `🆔 ID: \`${user.id}\`\n` +
        `💎 Plan: *${plan.label} (${plan.durationLabel})* — ${plan.price}\n` +
        `💳 Method: *${pay.label}*`,
      parse_mode: "Markdown",
      reply_markup: kb,
    }).catch(() => {});

    bot.sendMessage(
      msg.chat.id,
      `📩 သင့်ငွေလွှဲ Screenshot ကို လက်ခံရရှိပါပြီ။\nAdmin မှ စစ်ဆေးပြီး မကြာမီ Plan ဖွင့်ပေးပါမည် ⏳`
    );
  });
}

app.listen(PORT, () => {
  console.log(`YeYintZ Auth + VIP Bot Backend listening on port ${PORT}`);
});

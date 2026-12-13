const express = require("express");
const crypto = require("crypto");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const app = express();
const PORT = process.env.PORT || 3000;

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
const SESSION_SECRET = process.env.SESSION_SECRET || BOT_TOKEN || "yeyintz-secret-key";
const ALLOWED_ORIGIN = (process.env.FRONTEND_ORIGIN || "https://yeyintz.site").replace(/\/+$/, "");

// Booster / Premium Telegram IDs (comma-separated in Env Vars)
const BOOSTER_IDS = new Set((process.env.BOOSTER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));
const PREMIUM_IDS = new Set((process.env.PREMIUM_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));

app.set("trust proxy", 1);
app.use(express.json());
app.use(cookieParser());

// CORS (InfinityFree domain မှ Cookies ပါဝင်ခွင့်ပြုရန်)
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (origin === ALLOWED_ORIGIN || origin.endsWith(".infinityfreeapp.com") || origin.endsWith(".rf.gd")) {
        return cb(null, true);
      }
      return cb(null, true);
    },
    credentials: true,
  })
);

// In-memory store (Render restart ဖြစ်လျှင် reset ဖြစ်မည်)
const users = new Map();
const dailyUsage = new Map(); // key: `${userId}:${YYYY-MM-DD}` -> count
let totalOptimizations = 0;
const dailyOptimizations = new Map();

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getTierForUser(id) {
  const uid = String(id);
  if (PREMIUM_IDS.has(uid)) {
    return { tier: "donor", tierLabel: "Premium", tierMB: 500, tierRes: "4K", tierFPS: 120, dailyLimit: null };
  }
  if (BOOSTER_IDS.has(uid)) {
    return { tier: "booster", tierLabel: "Booster", tierMB: 200, tierRes: "1440P", tierFPS: 60, dailyLimit: 5 };
  }
  return { tier: "member", tierLabel: "Free", tierMB: 150, tierRes: "1080p", tierFPS: 60, dailyLimit: 3 };
}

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

function buildMePayload(user) {
  const today = todayKey();
  const stats = {
    totalOptimizations,
    usersRegistered: users.size,
    optimizationsToday: dailyOptimizations.get(today) || 0,
  };

  if (!user) {
    return {
      ok: true,
      logged_in: false,
      user: null,
      usage: { used: 0, limit: 3, remaining: 3 },
      ...stats,
    };
  }

  const tier = getTierForUser(user.id);
  const used = dailyUsage.get(`${user.id}:${today}`) || 0;
  const remaining = tier.dailyLimit === null ? null : Math.max(0, tier.dailyLimit - used);

  return {
    ok: true,
    logged_in: true,
    user: { ...user, tier },
    usage: { used, limit: tier.dailyLimit, remaining },
    ...stats,
  };
}

// 1. Telegram Bot Config ပေးပို့ခြင်း
app.get("/api/telegram-config", (req, res) => {
  res.json({
    configured: Boolean(BOT_TOKEN && BOT_USERNAME),
    botUsername: BOT_USERNAME,
  });
});

// 2. လက်ရှိ Login User နှင့် Usage စစ်ဆေးခြင်း
app.get("/api/me", (req, res) => {
  const session = readToken(req.cookies.y2z_session);
  const user = session ? users.get(String(session.id)) || session : null;
  res.json(buildMePayload(user));
});

// 3. Telegram Login Widget မှ ပို့လာသော Data ကို စစ်ဆေးပြီး Cookie ထုတ်ပေးခြင်း
app.post("/api/auth/telegram", (req, res) => {
  const tgData = req.body || {};
  if (!verifyTelegramHash(tgData)) {
    return res.status(401).json({ ok: false, error: "Invalid Telegram authentication signature." });
  }

  const user = {
    id: String(tgData.id),
    username: tgData.username || "",
    display_name: [tgData.first_name, tgData.last_name].filter(Boolean).join(" ") || tgData.username || "User",
    photo_url: tgData.photo_url || "",
  };
  users.set(user.id, user);

  const token = signToken(user);
  res.cookie("y2z_session", token, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  res.json(buildMePayload(user));
});

// 4. Video Optimize ပြီးတိုင်း Daily Usage မှတ်တမ်းတင်ခြင်း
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

// 5. Logout
app.post("/api/logout", (req, res) => {
  res.clearCookie("y2z_session", { httpOnly: true, secure: true, sameSite: "none" });
  res.json({ ok: true });
});

app.get("/", (req, res) => {
  res.send("YeYintZ Telegram Auth Backend is Online.");
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

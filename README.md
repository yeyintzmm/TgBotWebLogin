<div align="center">

# 🎬 TikTok Optimizer & Y2Z Cloud Engine

**Full Quality TikTok Uploads · 60 FPS Fast Original & 120 FPS Optical Flow Pro · Web FFmpeg Studio**

<br/>

<!-- Social & Creator Badges -->
<a href="https://www.tiktok.com/@yeyintz.aep" target="_blank">
  <img src="https://img.shields.io/badge/TikTok-@yeyintz.aep-050506?style=for-the-badge&logo=tiktok&logoColor=30ACC4&labelColor=121216" alt="TikTok @yeyintz.aep"/>
</a>
<a href="https://t.me/YeYintZ_AEP" target="_blank">
  <img src="https://img.shields.io/badge/Telegram-@YeYintZ__AEP-0A66C2?style=for-the-badge&logo=telegram&logoColor=white&labelColor=0F172A" alt="Telegram @YeYintZ_AEP"/>
</a>
<a href="https://github.com/yeyintzmm" target="_blank">
  <img src="https://img.shields.io/badge/GitHub-@yeyintzmm-181717?style=for-the-badge&logo=github&logoColor=38BDF8&labelColor=0D1117" alt="GitHub @yeyintzmm"/>
</a>

<br/>

<!-- Tech Stack Badges -->
<img src="https://img.shields.io/badge/Y2Z_Engine-v2.0-30ACC4?style=flat-square&labelColor=090D16" alt="Y2Z Engine v2.0"/>
<img src="https://img.shields.io/badge/Deploy_on-Render-46E3B7?style=flat-square&logo=render&logoColor=black&labelColor=090D16" alt="Render"/>
<img src="https://img.shields.io/badge/Cloud_Engine-Private_API-A855F7?style=flat-square&logo=huggingface&logoColor=white&labelColor=090D16" alt="Private Cloud API"/>
<img src="https://img.shields.io/badge/FFmpeg-60FPS_%2F_120FPS-F43F5E?style=flat-square&logo=ffmpeg&logoColor=white&labelColor=090D16" alt="FFmpeg"/>

</div>

---

## ✨ Key Features

* **⚡ Y2Z Engine (Original · 60 FPS):** Fast H.264/AAC encoding (`yuv420p`, `BT.709`, `15 Mbps`, `faststart`) preserving original aspect ratio and crisp clarity.
* **💎 Y2Z Engine (Pro · 120 FPS FFmpeg):** Optical Flow frame interpolation (`minterpolate`), Lanczos upscale, CAS sharpening, denoising, and `22 Mbps` anti-compression lock.
* **🛠️ Web-based FFmpeg Studio:** Server-side presets for video enhancement, compression, format conversion, trimming, scaling, and audio extraction.
* **📊 TikTok Analyzer & Best Times:** Inspect video metadata, resolution, FPS, codec, region, shadow-ban status, and optimal posting windows.
* **🔐 Telegram Authentication & Tiers:** Seamless Telegram Login Widget integration with daily upload quotas (`Free`, `Booster`, `Premium`).

---

## 🚀 Render Backend Environment Variables

Render Dashboard ရှိ သင့် Web Service ရဲ့ **Environment** tab ထဲတွင် အောက်ပါ Environment Variables များကို ထည့်သွင်းပေးပါ။

| Variable Key | Example Value | Description | Required |
| :--- | :--- | :--- | :---: |
| `PORT` | `10000` | Render server port (Default: `10000`) | ✅ |
| `NODE_ENV` | `production` | Application environment mode | ✅ |
| `FRONTEND_ORIGIN` | `https://your-site.example.com` | Frontend domain URL (CORS ခွင့်ပြုရန်) | ✅ |
| `SESSION_SECRET` | `y2z_super_secret_random_key_9988` | Cookie & Session လုံခြုံရေးအတွက် လျှို့ဝှက်စာသား | ✅ |
| `TELEGRAM_BOT_TOKEN` | `7123456789:AAHxxxxxxxxxxxxxxxxxxxx` | `@BotFather` မှ ရရှိသော Bot Token | ✅ |
| `TELEGRAM_BOT_USERNAME` | `YourOptimizerBot` | Bot username (`@` မထည့်ရပါ) | ✅ |
| `HF_VIDEO_ENHANCE_URL` | `https://your-username-your-space.hf.space` | Private Cloud Engine API Space URL | ✅ |
| `PREMIUM_USER_IDS` | `123456789,987654321` | Premium (Unlimited) ရမည့် Telegram User IDs | ⬜ |
| `BOOSTER_USER_IDS` | `555666777,888999000` | Booster (5/day) ရမည့် Telegram User IDs | ⬜ |
| `TEMP_CLEANUP_MINUTES` | `10` | Server ပေါ်ရှိ ယာယီဖိုင်များ အလိုအလျောက် ဖျက်မည့်အချိန် | ⬜ |

---

## 📋 Quick Copy (`.env` Format)

Render ရဲ့ **Add from .env** ခလုတ်ကို နှိပ်ပြီး အောက်ပါအတိုင်း တစ်ခါတည်း Copy & Paste ထည့်သွင်းနိုင်ပါသည်-

```env
PORT=10000
NODE_ENV=production
FRONTEND_ORIGIN=https://your-site.example.com
SESSION_SECRET=change_this_to_a_long_random_string_2026
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_BOT_USERNAME=your_bot_username_without_at
HF_VIDEO_ENHANCE_URL=https://your-username-your-space.hf.space
PREMIUM_USER_IDS=123456789
BOOSTER_USER_IDS=987654321
TEMP_CLEANUP_MINUTES=10
```

---

## 🛠️ Setup Checklist

### 1. Telegram Bot Domain ချိတ်ဆက်ခြင်း
1. Telegram တွင် `@BotFather` သို့ သွားပါ။
2. `/setdomain` ကို ရိုက်ထည့်ပြီး သင့် Bot ကို ရွေးချယ်ပါ။
3. သင့် Frontend Website Domain (ဥပမာ - `your-site.example.com`) ကို ပေးပို့ပါ။

### 2. Frontend `config.js` ပြင်ဆင်ခြင်း
Static Hosting ပေါ်ရှိ `config.js` ဖိုင်ထဲတွင် သင့် Backend နှင့် Cloud Engine URL များကို ထည့်သွင်းပါ-

```javascript
window.YEYINTZ_API_BASE = "https://your-backend-service.onrender.com";
window.WEB_FFMPEG_API_URL = window.YEYINTZ_API_BASE;
window.FFMPEG_API_URL = window.YEYINTZ_API_BASE;
window.HF_VIDEO_ENHANCE_URL = "https://your-username-your-space.hf.space";
```

---

## 📁 Project Structure

```text
├── index.html          # Main TikTok Optimizer & Tiers Dashboard
├── howto.html          # Step-by-Step Upload & Method Guide
├── analytics.html      # TikTok Video Analyzer & Best Posting Times
├── privacy.html        # Privacy Policy
├── terms.html          # Terms of Use
├── styles.css          # Apple Liquid Glass UI Design System
├── config.js           # Backend & Cloud Engine Endpoints
├── api-base.js         # Fetch & Credential Wrapper
├── app.js              # Core Optimizer, Telegram Auth & Stream Logic
├── ffmpeg-studio.js    # Web-based FFmpeg Preset Controller
├── analytics.js        # TikTok Metadata & Best Time Renderer
└── app.py              # Private API-Only Cloud Engine Server
```

---

<div align="center">

### 👤 Connect with Creator

<a href="https://www.tiktok.com/@yeyintz.aep" target="_blank">
  <img src="https://img.shields.io/badge/Follow_on_TikTok-@yeyintz.aep-00F2FE?style=for-the-badge&logo=tiktok&logoColor=white&labelColor=050506" alt="TikTok"/>
</a>
<a href="https://t.me/YeYintZ_AEP" target="_blank">
  <img src="https://img.shields.io/badge/Message_on_Telegram-@YeYintZ__AEP-26A5E4?style=for-the-badge&logo=telegram&logoColor=white&labelColor=0B192C" alt="Telegram"/>
</a>
<a href="https://github.com/yeyintzmm" target="_blank">
  <img src="https://img.shields.io/badge/Follow_on_GitHub-@yeyintzmm-8B5CF6?style=for-the-badge&logo=github&logoColor=white&labelColor=111827" alt="GitHub"/>
</a>

<br/><br/>

<sub>Not affiliated with TikTok. Temporary files are automatically purged after processing. Crafted by <b>@yeyintzmm</b> · <b>@yeyintz.aep</b></sub>

</div>
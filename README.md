# 🎬 @YeYintZ TikTok Optimizer & Y2Z Cloud Engine

> **Full Quality TikTok Uploads · 60 FPS Fast Original & 120 FPS Optical Flow Pro · Web FFmpeg Studio**

[![Engine](https://img.shields.io/badge/Y2Z_Engine-v2.0-30ACC4?style=for-the-badge)](https://github.com/)
[![Backend](https://img.shields.io/badge/Deploy_on-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://render.com/)
[![AI Space](https://img.shields.io/badge/Hugging_Face-EnchantVD-FFD21E?style=for-the-badge&logo=huggingface&logoColor=black)](https://huggingface.co/)

---

## ✨ Features

* **⚡ Y2Z Engine (Original · 60 FPS):** Fast H.264/AAC encoding (`yuv420p`, `BT.709`, `15 Mbps`, `faststart`) preserving original aspect ratio.
* **💎 Y2Z Engine (Pro · 120 FPS FFmpeg):** Optical Flow frame interpolation, Lanczos upscale, CAS sharpening, denoising, and `22 Mbps` anti-compression lock.
* **🛠️ Web-based FFmpeg Studio:** Server-side presets for video enhancement, compression, format conversion, trimming, scaling, and audio extraction.
* **📊 TikTok Analyzer & Best Times:** Inspect video metadata, resolution, FPS, codec, region, and optimal posting windows.
* **🔐 Telegram Authentication & Tiers:** Built-in Telegram Login Widget integration with daily upload limits (`Free`, `Booster`, `Premium`).

---

## 🚀 Render Backend Environment Variables

Render Dashboard ရှိ သင့် Web Service ရဲ့ **Environment** tab ထဲတွင် အောက်ပါ Environment Variables များကို ထည့်သွင်းပေးပါ။

| Variable Key | Example Value | Description | Required |
| :--- | :--- | :--- | :---: |
| `PORT` | `10000` | Render server port (Default: `10000`) | ✅ |
| `NODE_ENV` | `production` | Application environment mode | ✅ |
| `FRONTEND_ORIGIN` | `https://your-site.infinityfreeapp.com` | Frontend domain URL (CORS ခွင့်ပြုရန်) | ✅ |
| `SESSION_SECRET` | `y2z_super_secret_random_key_9988` | Cookie & Session လုံခြုံရေးအတွက် လျှို့ဝှက်စာသား | ✅ |
| `TELEGRAM_BOT_TOKEN` | `7123456789:AAHxxxxxxxxxxxxxxxxxxxx` | `@BotFather` မှ ရရှိသော Bot Token | ✅ |
| `TELEGRAM_BOT_USERNAME` | `YeYintZOptimizerBot` | Bot username (`@` မထည့်ရပါ) | ✅ |
| `HF_VIDEO_ENHANCE_URL` | `https://yeyintz-enchantvd.hf.space` | Hugging Face Gradio AI Engine URL | ✅ |
| `MLS_VIDEO_ENHANCE_URL` | `https://shafiq786-video-enhance.hf.space` | External MLS Video Enhancer Space URL | ⬜ |
| `PREMIUM_USER_IDS` | `123456789,987654321` | Premium (Unlimited) ရမည့် Telegram User IDs | ⬜ |
| `BOOSTER_USER_IDS` | `555666777,888999000` | Booster (5/day) ရမည့် Telegram User IDs | ⬜ |
| `TEMP_CLEANUP_MINUTES` | `10` | Server ပေါ်ရှိ ယာယီဖိုင်များ အလိုအလျောက် ဖျက်မည့်အချိန် | ⬜ |

---

## 📋 Quick Copy (`.env` Format)

Render ရဲ့ **Add from .env** ခလုတ်ကို နှိပ်ပြီး အောက်ပါအတိုင်း တစ်ခါတည်း Copy & Paste ထည့်သွင်းနိုင်ပါသည်-

```env
PORT=10000
NODE_ENV=production
FRONTEND_ORIGIN=https://your-domain.com
SESSION_SECRET=change_this_to_a_long_random_string_2026
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_BOT_USERNAME=your_bot_username_without_at
HF_VIDEO_ENHANCE_URL=https://yeyintz-enchantvd.hf.space
MLS_VIDEO_ENHANCE_URL=https://shafiq786-video-enhance.hf.space
PREMIUM_USER_IDS=123456789
BOOSTER_USER_IDS=987654321
TEMP_CLEANUP_MINUTES=10
```

---

## 🛠️ Setup Checklist

### 1. Telegram Bot Domain ချိတ်ဆက်ခြင်း
1. Telegram တွင် `@BotFather` သို့ သွားပါ။
2. `/setdomain` ကို ရိုက်ထည့်ပြီး သင့် Bot ကို ရွေးချယ်ပါ။
3. သင့် Frontend Website Domain (ဥပမာ - `your-site.infinityfreeapp.com`) ကို ပေးပို့ပါ။ *(Login Widget အလုပ်လုပ်ရန် မဖြစ်မနေ လိုအပ်ပါသည်)*

### 2. Frontend `config.js` ပြင်ဆင်ခြင်း
Static Hosting ပေါ်ရှိ `config.js` ဖိုင်ထဲတွင် သင့် Render Backend URL ကို မှန်ကန်စွာ ထည့်သွင်းပါ-

```javascript
window.YEYINTZ_API_BASE = "https://your-app-name.onrender.com";
window.WEB_FFMPEG_API_URL = window.YEYINTZ_API_BASE;
window.FFMPEG_API_URL = window.YEYINTZ_API_BASE;
window.HF_VIDEO_ENHANCE_URL = "https://yeyintz-enchantvd.hf.space";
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
├── config.js           # Backend & Hugging Face Space Endpoints
├── api-base.js         # Fetch & Credential Wrapper
├── app.js              # Core Optimizer, Telegram Auth & Gradio Stream Logic
├── ffmpeg-studio.js    # Web-based FFmpeg Preset Controller
└── analytics.js        # TikTok Metadata & Best Time Renderer
```

---

## ⚠️ Disclaimer
Not affiliated with TikTok. Temporary files are automatically purged after processing. Built for **@yeyintz.aep**.
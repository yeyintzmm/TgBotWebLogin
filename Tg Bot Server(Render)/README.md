<div align="center">

# 🎬 TikTok Optimizer & Y2Z Cloud Engine

**Full Quality TikTok Uploads · 60 FPS Fast Original & 120 FPS Optical Flow Pro · VIP Telegram Bot**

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
<img src="https://img.shields.io/badge/Auth-Telegram_OIDC-26A5E4?style=flat-square&logo=telegram&logoColor=white&labelColor=090D16" alt="Telegram OIDC"/>

</div>

---

## ✨ Key Features

* **⚡ Y2Z Engine (Original · 60 FPS):** Fast H.264/AAC encoding (`yuv420p`, `BT.709`, `15 Mbps`, `faststart`) preserving original aspect ratio and crisp clarity.
* **💎 Y2Z Engine (Pro · 120 FPS FFmpeg):** Optical Flow frame interpolation, Lanczos upscale, CAS sharpening, denoising, and `22 Mbps` anti-compression lock.
* **🔐 Telegram OpenID Login & VIP Bot:** Supports Telegram's OpenID Connect login (`telegram-login.js`) with automated **Free**, **Plus (1 Month)**, and **Pro (3 Months)** tier management and payment screenshot approval via Telegram Bot.
* **📊 TikTok Analyzer & Best Times:** Inspect video metadata, resolution, FPS, codec, region, shadow-ban status, and optimal posting windows.

---

## 🚀 Render Backend Environment Variables

Render Dashboard ရှိ သင့် Web Service ရဲ့ **Environment** tab ထဲတွင် အောက်ပါ Environment Variables များကို ထည့်သွင်းပေးပါ။

| Variable Key | Example Value | Description | Required |
| :--- | :--- | :--- | :---: |
| `PORT` | `3000` | Render server port | ✅ |
| `FRONTEND_ORIGIN` | `https://your-site.example.com` | Frontend root domain URL (နောက်ဆုံး `/` မထည့်ရ) | ✅ |
| `SESSION_SECRET` | `y2z_super_secret_random_key_9988` | Cookie & Session လုံခြုံရေးအတွက် လျှို့ဝှက်စာသား | ✅ |
| `TELEGRAM_BOT_TOKEN` | `7123456789:AAHxxxxxxxxxxxxxxxxxxxx` | `@BotFather` မှ ရရှိသော Bot Token အရှည် | ✅ |
| `TELEGRAM_BOT_USERNAME` | `YourOptimizerBot` | Bot username (`@` မထည့်ရပါ) | ✅ |
| `TELEGRAM_CLIENT_ID` | `7123456789` | Telegram Login Widget မှ Client ID (Bot ID) | ✅ |
| `TELEGRAM_CLIENT_SECRET` | `your_telegram_client_secret_here` | Telegram Login Widget မှ Client Secret | ✅ |
| `OWNER_ID` | `6010873017` | Bot Admin Panel နှင့် Payment Approve ရမည့် Owner ID | ✅ |

---

## 📋 Quick Copy (`.env` Format)

Render ရဲ့ **Add from .env** ခလုတ်ကို နှိပ်ပြီး အောက်ပါအတိုင်း တစ်ခါတည်း Copy & Paste ထည့်သွင်းနိုင်ပါသည်-

```env
PORT=3000
FRONTEND_ORIGIN=[https://your-site.example.com](https://your-site.example.com)
SESSION_SECRET=change_this_to_a_long_random_string_2026
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_BOT_USERNAME=your_bot_username_without_at
TELEGRAM_CLIENT_ID=your_telegram_client_id_here
TELEGRAM_CLIENT_SECRET=your_telegram_client_secret_here
OWNER_ID=6010873017

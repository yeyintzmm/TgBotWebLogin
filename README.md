<div align="center">

# Y2Z Engine (Open Source)

### A focused video optimization workspace for creators

<p>
  <a href="https://github.com/yeyintzmm/TgBotWebLogin/tree/y2z-tt-auto-post"><img src="https://img.shields.io/badge/Release-TT%20Auto%20Post-16D9C5?style=for-the-badge&labelColor=0B1020" alt="TT Auto Post release"></a>
  <a href="https://github.com/yeyintzmm/TgBotWebLogin"><img src="https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111827&labelColor=0B1020" alt="Vanilla JavaScript"></a>
  <a href="https://github.com/yeyintzmm/TgBotWebLogin/blob/y2z-tt-auto-post/SUPABASE_ZERNIO_SETUP.md"><img src="https://img.shields.io/badge/Storage-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white&labelColor=0B1020" alt="Supabase"></a>
</p>

<p>
  <strong>Optimize with intention. Inspect with clarity. Publish when ready.</strong>
</p>

</div>

---

## Overview

Y2Z Engine is a creator-focused video workflow that brings optimization, TikTok diagnostics, and optional direct publishing into one lightweight interface. The project keeps the visual experience fast and approachable while retaining the existing Telegram-based access and tier behavior.

## Highlights

- **Quality optimization workflow** with original and enhanced processing modes.
- **TT Auto Post** beside the optimized-video download action.
- **Zernio integration** for authenticated TikTok publishing after a user confirms the post.
- **TikTok Video Analyzer** for metadata, resolution, frame rate, codec, engagement, and visibility signals.
- **Best Upload Times** analytics based on recent public TikTok activity.
- **Telegram access and membership flow** preserved from the original project.
- **Supabase-backed encrypted credential storage** for Zernio API keys.
- **Responsive dark interface** with visual customization and lightweight effects.

## Project structure

```text
Y2Z Engine/
├── Frontend/                 # Static interface, optimization controls, analytics UI
├── Backend/                  # Authentication, optimization orchestration, API routes
├── supabase/migrations/      # Database migration for encrypted Zernio credentials
├── SUPABASE_ZERNIO_SETUP.md  # Credential-storage setup notes
└── README.md
```

## Getting started

### Frontend

Open `Frontend/index.html` through your preferred static web workflow. Update `Frontend/config.js` when the API base URL needs to point to a different environment.

### Backend

```bash
cd Backend
npm install
npm start
```

The backend reads its configuration from environment variables. Keep secrets out of the repository and use a strong `SESSION_SECRET` for signed sessions and encrypted Zernio credentials.

## Configuration

Core authentication and service variables include:

| Variable | Purpose |
| --- | --- |
| `SESSION_SECRET` | Signs sessions and encrypts stored Zernio credentials |
| `TELEGRAM_BOT_TOKEN` | Telegram bot authentication |
| `TELEGRAM_BOT_USERNAME` | Telegram login configuration |
| `TELEGRAM_CLIENT_ID` | Telegram client identifier |
| `TELEGRAM_CLIENT_SECRET` | Telegram client secret |
| `OWNER_ID` | Owner access control; default project owner is `6010873017` |
| `FRONTEND_ORIGIN` | Allowed frontend origin |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase access |

For Zernio credential storage, apply the migration in `supabase/migrations/20261216_zernio_credentials.sql` and follow [SUPABASE_ZERNIO_SETUP.md](SUPABASE_ZERNIO_SETUP.md).

## TT Auto Post flow

1. Finish video optimization.
2. Select **TT Auto Post**.
3. Enter and save the Zernio API key from the user's Zernio account.
4. Add the TikTok title, caption, hashtags, and optional account ID.
5. Review the post details and submit.

The API key is encrypted on the backend and is never returned to the frontend.

## Analytics

The Analytics area provides two focused tools:

- **TikTok Video Analyzer** — inspect a public TikTok URL and review media and engagement signals.
- **Best Upload Times** — enter a TikTok username to receive weighted upload-window recommendations.

The frontend uses the project API first and retains a public metadata fallback for resilient analytics behavior.

## Security notes

Never commit `.env` files, bot tokens, Supabase service-role keys, or Zernio API keys. Use HTTPS for production traffic and rotate credentials if they are ever exposed.

## License

This repository is maintained for the Y2Z Engine project. Add a project-specific license before redistributing the code.

<div align="center">

**Built for a cleaner creator workflow.**

</div>

## Render deployment

The repository includes `render.yaml` with the deployment path already set to `Backend`.

For an existing service, use these settings:

```text
Branch: main
Root Directory: Backend
Build Command: npm ci
Start Command: npm start
Health Check Path: /
```

The service starts `Backend/server.js` through the `start` script in `Backend/package.json`. Add the required environment variables in the service settings; do not commit their values.

# Y2Z Engine v2.1

Y2Z Engine is a creator-oriented video workflow with clear 60 FPS and 120 FPS choices, Telegram access, usage plans, and optional TikTok publishing. The public interface keeps encoding details and service links out of the user workflow.

## Project layout

- `Frontend/` — browser interface and video-service client configuration.
- `Backend/` — Telegram authentication, account and usage state, theme settings, and encrypted publishing credentials.
- `MONGODB_SETUP.md` — MongoDB environment and deployment setup.

## Run the backend

```bash
cd Backend
npm install
npm start
```

The backend requires a reachable MongoDB database. Set `MONGODB_URI`, `MONGODB_DB` (optional; defaults to `y2z_engine`), and a strong, stable `SESSION_SECRET` in the backend host's server-side environment. See `MONGODB_SETUP.md` for the collection names, first-run JSON import behavior, and credential-encryption note.

Other server-side settings include Telegram bot credentials, allowed frontend origin, and optional membership allowlists. Never put backend secrets in `Frontend/config.js` or commit them to source control.

## Video processing note

This repository contains the web client, not the remote video-processing service. It preserves the 60/120 FPS selection and gives users a simpler interface, but actual output quality and processing speed depend on the separately configured processing service and its available compute.

## Runtime components and deployment

The canonical backend is `Backend/server.js`; the old membership-gated duplicate is archived under `Archive/legacy/` and is not a second entry point. Run it from `Backend/` with Node.js 20.19+ using `npm ci --omit=dev && npm start`. Configure `SESSION_SECRET` (32+ characters), `VIDEO_ENGINE_SECRET` (32+ characters), `MONGODB_URI`, `MONGODB_DB`, Telegram OAuth/bot settings, and comma-separated `ALLOWED_ORIGIN`/`ALLOWED_REDIRECT_URIS` values before deployment. Do not commit `.env`, database snapshots, tokens, or logs.

`VideoEngine/t4_fast_engine.py` is a separately deployed FastAPI/PyTorch service. It accepts short-lived backend-signed bearer tickets, uses bounded upload paths, and should be exposed only through the configured public engine URL/ngrok tunnel. The frontend obtains tickets from `/api/engine-ticket` and records completed optimizations through `/api/record-usage`.

TikTok Auto Post requires a user-owned Zernio API key and selected TikTok account; the backend streams video through a private temporary file instead of buffering a 500 MB request in RAM.

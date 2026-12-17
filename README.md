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

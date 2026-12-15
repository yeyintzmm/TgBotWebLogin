# Supabase + Zernio setup

1. Activate a Supabase project and run `supabase/migrations/20261216_zernio_credentials.sql` in the SQL editor.
2. Add these deployment environment variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a strong existing `SESSION_SECRET`.
3. Never put `SUPABASE_SERVICE_ROLE_KEY` or a Zernio API key in frontend files.
4. Users connect TikTok in Zernio, copy their `sk_...` API key, then use **TT Auto Post** after optimization.
5. The backend encrypts the API key with `SESSION_SECRET`; it is never returned to the browser.

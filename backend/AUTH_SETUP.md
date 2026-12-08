# Authentication setup

Copy `.env.example` to `.env`, then set `MONGO_URI` and a unique random `JWT_SECRET` of at least 32 bytes. `.env` is ignored by Git. Set `FRONTEND_ORIGINS` to the exact comma-separated browser origins allowed to use cookie authentication. In production, serve both apps over HTTPS and set `NODE_ENV=production` so the session cookie is marked Secure.

Teachers and students can self-register. A Teacher role is self-selected and does not represent institutional verification.

## Existing assignments

Existing assignment documents do not have an owner and are intentionally not exposed through the authenticated API. To preserve them, register the account that should own the legacy assignments, back up the database, then run `LEGACY_ASSIGNMENT_OWNER_EMAIL=that-account@example.com npm run migrate:legacy-assignments`. The migration only assigns documents without an owner; it does not overwrite existing ownership.

## Android client

Send `X-Client-Type: native` on `/api/auth/login` to receive a short-lived bearer token instead of a browser cookie. Send it on authenticated API calls as `Authorization: Bearer <token>`. Store the token only in Android Keystore-backed encrypted storage, use HTTPS, and never log or place it in URLs. The CSRF check is skipped for bearer-authenticated requests because the token is explicitly attached by the client.

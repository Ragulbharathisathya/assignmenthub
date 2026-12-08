# Private assignment file storage

Create a **private** bucket in Supabase Storage (the default name in `.env.example` is `assignmenthub-private`). Configure these values in the backend environment only:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_STORAGE_BUCKET`
- `MAX_ATTACHMENT_SIZE_MB` (defaults to 10 MB per file; accepted configuration range is 1–100 MB)
- `SIGNED_ATTACHMENT_URL_TTL_SECONDS` (defaults to 60 seconds and is clamped to 30–300 seconds)

Do not add the service-role key to Vite variables or frontend code. The backend uses it only for private uploads, cleanup and signed URL creation. The browser receives a short-lived URL only after classroom ownership or active student membership and published-assignment access have been checked.

Supabase credentials were not present when this phase was implemented. The adapter and tests are ready, but uploads and downloads intentionally return a configuration error until the backend variables are set and the private bucket exists. Drafts without attachments can still be created and managed.

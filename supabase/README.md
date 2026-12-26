# CaseScan AI — Supabase setup

Project: `casescan-ai` (Mumbai region).

## Frontend environment variables

Configure these in the Bolt project environment settings (and in `.env.local` for local development):

- `VITE_SUPABASE_URL=https://blhecrnmtskaurzjzmoe.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<project publishable key>`

The publishable key is designed for browser use. Never put a Supabase secret/service-role key in frontend code or a `VITE_*` variable.

## Database

The initial migration creates `public.advocate_abbreviations`. Row Level Security is enabled and each signed-in user can access only rows whose `user_id` matches their authenticated user ID.

No anonymous access is granted. Add authentication before wiring application screens to this table.

## Important

This is the initial backend foundation, not a complete CaseScan workflow. Cause-list PDF storage, extraction/OCR, verification, case history, court lookups, and scheduled reports are not implemented by this migration.

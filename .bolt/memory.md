# Project memory

## Product intent & audience

- **CaseScan AI**: legal case intelligence/tracking platform for individual lawyers — organize cases, review cause lists, track hearings, manage records.
- Evolving beyond frontend-only: Supabase-backed auth now exists in the codebase (AuthGate, sign-in screen), though most data features remain local/demo. OCR, court APIs, and deeper backend integration still deferred.

## Brand personality & voice

- Premium, minimal, professional legal-tech SaaS tone.
- Honest UI copy: features that aren't implemented are clearly labelled as unavailable; sample data is explicitly marked as local demo data — never presented as real court records.

## Visual design & UX direction

- Clean SaaS aesthetic: generous spacing, subtle borders/shadows, rounded cards/buttons, consistent lucide iconography.
- Light + dark mode via class-based dark strategy; theme toggle persists in localStorage.
- App shell: collapsible left sidebar (logo + 9 nav items, active highlighting, mobile drawer) and topbar (page title, visual search, theme toggle, notifications, profile dropdown opening Settings).
- Polished empty states are a first-class pattern on every page; disabled buttons carry explanatory labels.
- Responsive across desktop/tablet/mobile.

## Decisions, constraints & rationale

- 9 routes: Overview, My Cases, Hearing Calendar, Upload Cause List, PDF Archive, Verification Queue, Daily Reports, Abbreviations, Settings.
- Working frontend features: navigation, sidebar collapse, theme toggle/persistence, local search/filtering, abbreviation CRUD (local state), PDF select/remove, calendar month navigation, profile dropdown, auth-gated entry via AuthGate.
- Supabase env credentials are loaded from env config; keep them out of code review artifacts and memory — reference only that `.env` wiring exists.
- `@/` path alias was dropped in `AuthGate.tsx` and `Topbar.tsx` in favor of relative paths after a stale dev-server module-graph issue caused alias resolution errors; verify alias reliability on server restarts.
- Long-running processes (dev server) are managed by Bolt's supervisor — the assistant cannot restart them; config-touch or user-side restart is the fallback.
- No fabricated legal data: hearings, cases, statuses labelled as samples or empty states; calendar ships empty.
- No extra UI/icon/theme packages (per global instructions); typecheck and production build verified passing.

## Open questions & assumptions

- Remaining backend work (storage, PDF processing/OCR, reports) to be integrated; component boundaries left ready for API swap.
- Auth flow exists but scope/roles/credentials management still to be defined; secrets belong in env/secure storage only — never in code or memory.
- Verification Queue confidence indicators and processing statuses are placeholders awaiting real extraction logic.
- Notifications are visual-only; behavior TBD once backend exists.
- Whether to fully restore `@/` alias usage after the relative-path workaround is undecided.
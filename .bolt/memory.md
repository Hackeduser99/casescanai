# Project memory

## Product intent & audience

- **CaseScan AI**: legal case intelligence/tracking platform for individual lawyers — organize cases, review cause lists, track hearings, manage records.
- Current phase is **frontend-only** (React + TypeScript + Vite + Tailwind + React Router + lucide-react); backend, OCR, court APIs, and auth are explicitly out of scope and deliberately deferred.

## Brand personality & voice

- Premium, minimal, professional legal-tech SaaS tone.
- Honest UI copy: features that aren't implemented are clearly labelled as unavailable; all sample data is explicitly marked as local demo data — never presented as real court records.

## Visual design & UX direction

- Clean SaaS aesthetic: generous spacing, subtle borders/shadows, rounded cards/buttons, consistent lucide iconography.
- Light + dark mode via class-based dark strategy; toggle persists theme in localStorage.
- App shell: collapsible left sidebar (logo + 9 nav items, active highlighting, mobile drawer) and topbar (page title, visual search, theme toggle, visual notifications, profile dropdown that opens Settings).
- Polished empty states are a first-class pattern on every page; disabled buttons carry explanatory labels rather than looking broken.
- Responsive across desktop/tablet/mobile.

## Decisions, constraints & rationale

- 9 routes: Overview, My Cases, Hearing Calendar, Upload Cause List, PDF Archive, Verification Queue, Daily Reports, Abbreviations, Settings.
- Genuinely working frontend features: navigation, sidebar collapse, theme toggle/persistence, local search/filtering, abbreviation CRUD (local state only), PDF select/remove, calendar month navigation, profile dropdown.
- No fabricated legal data: hearings, cases, statuses are labelled samples or empty states; calendar ships empty.
- No extra UI/icon/theme packages (per global instructions); `@/` path alias used.
- Build and typecheck pass; code structured for easy backend swap later.

## Open questions & assumptions

- Backend (storage, PDF processing/OCR, reports) will be developed separately; component boundaries left ready for API integration.
- Auth: none in this phase; when added, credentials belong in secure storage only — never in code or memory.
- Verification Queue confidence indicators and processing statuses are placeholders awaiting real extraction logic.
- Notifications are visual-only; behavior TBD once backend exists.
# Automatic official cause-list date refresh

CaseScan now has a read-only discovery and exact-match refresh path for publicly published Bombay High Court, Aurangabad Bench cause lists.

## What happens when My Cases or Hearing Calendar opens

1. The signed-in user's browser obtains its existing Supabase access token and calls `/api/cause_list_sync`. The request is throttled in that browser to once every four hours; the button can force another scan.
2. The server checks the official eCourts High Court metadata endpoint for today through the next seven calendar days.
3. Only non-eliminated **Daily Main** and **Daily Supplementary** lists are considered. Taken-on-Board and Production lists are deliberately excluded from this automated next-date path.
4. Each filename is validated and fetched from the fixed official eCourts document host. The response must begin with the PDF signature. There is no arbitrary URL fetch, Telegram scraping, CAPTCHA solving, or CAPTCHA bypass.
5. The parser extracts selectable PDF text. Scanned PDFs are skipped; OCR is not silently guessed.
6. Case identifiers are matched only by exact normalized case type + number + year. Filing numbers, party-name-only matches, ambiguous duplicate saved identifiers, and non-matches are excluded.
7. A match creates or updates the user's own `hearings` row using the user's JWT, so Supabase RLS remains active. It also mirrors the date to `cases.next_hearing_date` and records a `hearing_events` audit item.

## Date policy

- The calendar calls these dates **Board-listed · source-backed**. They are not described as independently verified next-hearing dates.
- Existing current/future dates are preserved. The sync does not replace one future date with a different board date.
- Manual, provider, email-notice, and SMS-notice source dates are protected.
- An expired date can be replaced only by a newly parsed future board listing for the same exact case identifier.
- Absence from a board is never treated as proof that no hearing is scheduled.
- If the same case appears on different upcoming board dates in the scan window, the case is flagged as a conflict and no automatic date is selected. Same-day duplicate appearances use the Daily Main source as the representative record.
- The nearby extracted PDF text is saved with the hearing record and audit event as source evidence.
- The board date, list type, filename, page number, and official PDF URL are retained as source evidence.

## Limitations that remain

- The court metadata and PDF endpoints must be reachable from the deployed Vercel function. The court may change its response format, require an interactive session, or return CAPTCHA/error content; the refresh then fails closed and leaves dates unchanged.
- This branch has not yet been proven against a live runtime fetch of the current PDFs. The official channel publishes real Daily Main/Supplementary PDFs, and the official eCourts metadata endpoint is configured, but end-to-end download success still needs preview deployment verification.
- Only selectable-text PDFs are processed. A scanned PDF is not OCR'd automatically.
- The browser performs the refresh when a signed-in user opens My Cases or Hearing Calendar. It is not a server-side background schedule, so it does not refresh while nobody is using the app.
- Production is unchanged until the pull request is reviewed, merged, and deployed.

## Tests

```bash
python -m unittest tests.test_cause_list_parser tests.test_cause_list_matching tests.test_cause_list_sync
```

The tests cover strict date/list policy, exact matching, filing-number exclusion, ambiguity rejection, nearest board-date selection, and preservation of existing future dates.

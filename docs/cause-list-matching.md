# Cause-list matching (free, source-backed path)

This branch adds a deterministic parser foundation for published cause-list PDFs.

## Current scope
- Extract selectable PDF text with PyMuPDF or pypdf if already available in the API environment.
- Read the board date from the first page.
- Extract strict `CASETYPE/NUMBER/YEAR` identifiers.
- Deduplicate repeated entries while retaining page number and source-line evidence.
- Return preview data only. It does not update `cases`, `hearings`, or `hearing_events`.

## Safety and correctness
- Scanned PDFs are not OCR'd by this module; they return a clear error rather than silently guessing.
- No party-name fuzzy matching.
- No conclusion is drawn when a case is absent from a board.
- A listing date is labelled as a board/listing date, not a verified next hearing date.
- A future integration must match exact normalized case identifiers (and CNR where available), retain the source PDF/page, and write an audit event only after validation.
- Older board dates must never overwrite a newer current hearing date.

## Dependencies
The runtime must already include either PyMuPDF (`fitz`) or `pypdf`. This change deliberately does not modify production dependencies or deploy anything.

## Tests
Run `python -m unittest tests.test_cause_list_parser`.

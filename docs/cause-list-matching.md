# Cause-list parsing and matching (free, source-backed path)

This branch contains a deterministic parser foundation for publicly published Bombay High Court, Aurangabad Bench cause-list PDFs.

## Current scope
- Extract selectable PDF text with PyMuPDF or pypdf if installed in the API environment.
- Read the board date from the first-page heading, including the court's spelled-out format (for example, "For Saturday The 12th September 2026").
- Extract strict `CASETYPE/NUMBER/YEAR` identifiers across line breaks.
- Mark `(Filing No.)` references separately, including when the PDF text extractor splits the word across lines.
- Deduplicate by identifier and reference kind while retaining page number and nearby source evidence.
- Return preview data only. It does not update `cases`, `hearings`, or `hearing_events`.

## Source-format observations
The official 47-page Daily Main Cause List for Aurangabad Bench dated 12 September 2026 demonstrates:
- a spelled-out board date in the first-page heading;
- case identifiers in table cells, sometimes split across lines;
- connected matters introduced by "WITH";
- filing-number entries marked with "(Filing No.)";
- case-specific remarks elsewhere on the page.

The parser therefore treats filing references separately and does not infer a hearing date from remarks or from a case's absence.

## Safety and correctness
- Scanned PDFs are not OCR'd by this module; they return a clear error rather than silently guessing.
- No party-name fuzzy matching.
- Filing numbers are never matched to saved registered case numbers.
- No conclusion is drawn when a case is absent from a board.
- A listing date is labelled as a board/listing date, not a verified next hearing date.
- A future integration must match exact normalized registered case identifiers (and CNR where available), retain the source PDF/page, and write an audit event only after validation.
- Older board dates must never overwrite a newer current hearing date.
- The matching function always returns `automatic_date_updates_allowed: false`.

## Dependencies
The runtime must include either PyMuPDF (`fitz`) or `pypdf`. Neither dependency has been added to production requirements in this branch.

## Tests
Run:
```bash
python -m unittest tests.test_cause_list_parser tests.test_cause_list_matching
```

These tests cover date headings, multiline identifiers, filing-number separation, deduplication, exact matching and ambiguous saved identifiers. They still need to be executed in the repository CI/runtime before merge.

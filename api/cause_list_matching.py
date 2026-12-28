"""Exact-only matching between parsed cause-list IDs and a user's saved cases.

The caller MUST query saved cases scoped to the authenticated user before
passing them here. This module does not access a database or mutate hearing data.
"""
from __future__ import annotations

import re
from collections import defaultdict
from typing import Iterable


_CASE_ID = re.compile(
    r"^\s*([A-Z][A-Z0-9().-]{0,19})\s*/\s*(\d{1,7})\s*/\s*(20\d{2})\s*$",
    re.IGNORECASE,
)


def normalize_case_id(value: str) -> str | None:
    if not isinstance(value, str):
        return None
    match = _CASE_ID.fullmatch(value.upper())
    if not match:
        return None
    case_type, number, year = match.groups()
    return f"{case_type}/{int(number)}/{int(year)}"


def match_cause_list_entries(entries: Iterable[dict], saved_cases: Iterable[dict]) -> dict:
    """Return exact matches and unmatched entries; never fuzzy-match party names."""
    by_id: dict[str, list[dict]] = defaultdict(list)
    for case in saved_cases:
        normalized = normalize_case_id(case.get("case_number", ""))
        if normalized:
            by_id[normalized].append(case)

    matches = []
    unmatched = []
    ambiguous = []
    for entry in entries:
        normalized = normalize_case_id(entry.get("normalized_case_id", ""))
        if not normalized:
            unmatched.append({"entry": entry, "reason": "invalid_case_identifier"})
            continue
        candidates = by_id.get(normalized, [])
        if len(candidates) == 1:
            matches.append({
                "entry": entry,
                "case_id": candidates[0].get("id"),
                "matched_case_number": normalized,
                "match_method": "exact_case_type_number_year",
            })
        elif len(candidates) > 1:
            ambiguous.append({
                "entry": entry,
                "reason": "multiple_saved_cases_share_identifier",
                "candidate_case_ids": [case.get("id") for case in candidates],
            })
        else:
            unmatched.append({"entry": entry, "reason": "no_exact_saved_case_match"})

    return {
        "matches": matches,
        "unmatched": unmatched,
        "ambiguous": ambiguous,
        "automatic_date_updates_allowed": False,
        "note": (
            "Matching only identifies cases present in this board. A board date is "
            "not automatically a verified next hearing date; validate source semantics "
            "and preserve the PDF/page evidence before any hearing-register write."
        ),
    }

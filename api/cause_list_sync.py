"""Authenticated refresh from the official public eCourts cause-list service.

This endpoint only considers Daily Main and Daily Supplementary lists for the
Aurangabad Bench. It downloads PDFs from a fixed official host, extracts
selectable text, matches complete case type/number/year identifiers, and writes
source-backed board dates with the signed-in user's JWT (RLS remains active).

No CAPTCHA is solved or bypassed. No party-name matching is attempted. A date
is stored as source-backed / Board-listed, never as independently verified.
"""
from __future__ import annotations

import json
import logging
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta
from http.server import BaseHTTPRequestHandler
from zoneinfo import ZoneInfo

from api.cause_list_parser import parse_cause_list_pdf
from api.cause_list_matching import normalize_case_id
from api.official_cause_lists import COURT_URL, SOURCE_BASE, parse_records

SUPABASE_URL = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.environ.get("VITE_SUPABASE_PUBLISHABLE_KEY", "")
MAX_REQUEST_BYTES = 4096
MAX_METADATA_BYTES = 2_000_000
MAX_PDF_BYTES = 12 * 1024 * 1024
MAX_LISTS_PER_DATE = 8
LISTING_TYPES = ("daily main", "daily supplementary")
PROTECTED_SOURCES = {"manual_verified", "provider_case_detail", "email_notice", "sms_notice"}


def send_json(handler, status: int, payload: dict) -> None:
    body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def request_bytes(url: str, *, method: str = "GET", data: bytes | None = None,
                  headers: dict | None = None, timeout: int = 9,
                  limit: int = MAX_METADATA_BYTES) -> bytes:
    request = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        if response.status != 200:
            raise RuntimeError("Upstream service returned a non-200 response.")
        content = response.read(limit + 1)
        if len(content) > limit:
            raise RuntimeError("Upstream response exceeded the safe size limit.")
        return content


def authenticated_user(authorization: str | None) -> dict | None:
    if not SUPABASE_URL or not SUPABASE_KEY or not authorization or not authorization.lower().startswith("bearer "):
        return None
    try:
        raw = request_bytes(
            SUPABASE_URL + "/auth/v1/user",
            headers={"apikey": SUPABASE_KEY, "Authorization": authorization},
            timeout=8,
            limit=100_000,
        )
        user = json.loads(raw.decode("utf-8"))
        return user if user.get("id") else None
    except Exception:
        return None


def supabase_rest(access_token: str, path: str, *, method: str = "GET",
                  payload: dict | None = None, prefer: str = "return=representation"):
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": "Bearer " + access_token,
        "Accept": "application/json",
    }
    if body is not None:
        headers["Content-Type"] = "application/json"
        headers["Prefer"] = prefer
    raw = request_bytes(
        SUPABASE_URL + "/rest/v1/" + path,
        method=method,
        data=body,
        headers=headers,
        timeout=8,
        limit=2_000_000,
    )
    if not raw:
        return []
    return json.loads(raw.decode("utf-8"))


def fetch_metadata_for_date(board_date: date) -> list[dict]:
    form = urllib.parse.urlencode({
        "action_code": "pulishedCauselist",
        "state_code": "1",
        "dist_code": "1",
        "court_code": "3",
        "causelist_dt": board_date.strftime("%d-%m-%Y"),
    }).encode("ascii")
    raw = request_bytes(
        COURT_URL,
        method="POST",
        data=form,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "CaseScanAI/1.0 (public cause-list refresh)",
            "Accept": "text/plain, text/html;q=0.9, */*;q=0.8",
            "Referer": "https://hcservices.ecourts.gov.in/ecourtindiaHC/cases/highcourt_causelist.php?court_code=3&dist_cd=1&state_cd=1",
        },
        timeout=9,
        limit=MAX_METADATA_BYTES,
    )
    decoded = raw.decode("utf-8-sig", errors="replace")
    return parse_records(decoded, board_date)


def download_and_parse(metadata: dict, expected_date: date) -> dict:
    filename = str(metadata.get("filename") or "")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,128}\.pdf", filename, re.I):
        raise ValueError("Official metadata contained an invalid PDF filename.")
    url = SOURCE_BASE + "?" + urllib.parse.urlencode({"filename": filename})
    raw = request_bytes(
        url,
        headers={
            "User-Agent": "CaseScanAI/1.0 (public cause-list PDF reader)",
            "Accept": "application/pdf,application/octet-stream;q=0.9,*/*;q=0.5",
            "Referer": "https://hcservices.ecourts.gov.in/ecourtindiaHC/cases/highcourt_causelist.php?court_code=3&dist_cd=1&state_cd=1",
        },
        timeout=9,
        limit=MAX_PDF_BYTES,
    )
    if not raw.startswith(b"%PDF-"):
        raise ValueError("The official document endpoint did not return a PDF. It may require an interactive court session.")
    parsed = parse_cause_list_pdf(raw)
    if parsed["board_date"] != expected_date.isoformat():
        raise ValueError("PDF heading date did not match the official metadata date.")
    list_type = str(metadata.get("list_type") or "").strip()
    return {
        "filename": filename,
        "source_url": url,
        "list_type": list_type,
        "board_date": parsed["board_date"],
        "page_count": parsed["page_count"],
        "entries": parsed["entries"],
    }


def is_supported_list(list_type: str) -> bool:
    value = re.sub(r"[^a-z ]", " ", (list_type or "").lower())
    value = " ".join(value.split())
    return any(value.startswith(item) or value == item for item in LISTING_TYPES)


def build_next_board_candidates(parsed_lists: list[dict], saved_cases: list[dict], today: date) -> dict:
    by_identifier: dict[str, list[dict]] = {}
    for case in saved_cases:
        normalized = normalize_case_id(case.get("case_number", ""))
        if normalized:
            by_identifier.setdefault(normalized, []).append(case)

    grouped: dict[str, list[dict]] = {}
    unmatched = 0
    ambiguous = 0
    for parsed in parsed_lists:
        board_day = date.fromisoformat(parsed["board_date"])
        if board_day < today or not is_supported_list(parsed["list_type"]):
            continue
        for entry in parsed["entries"]:
            if entry.get("reference_kind") != "registered_case_number":
                unmatched += 1
                continue
            normalized = normalize_case_id(entry.get("normalized_case_id", ""))
            matches = by_identifier.get(normalized or "", [])
            if len(matches) != 1:
                if len(matches) > 1:
                    ambiguous += 1
                else:
                    unmatched += 1
                continue
            case = matches[0]
            candidate = {
                "case_id": case["id"],
                "case_number": case["case_number"],
                "board_date": board_day.isoformat(),
                "page_number": int(entry["page_number"]),
                "list_type": parsed["list_type"],
                "filename": parsed["filename"],
                "source_url": parsed["source_url"],
                "source_reference": parsed["filename"] + " | " + parsed["list_type"],
                "evidence": str(entry.get("evidence", ""))[:500],
            }
            grouped.setdefault(case["id"], []).append(candidate)

    candidates: list[dict] = []
    conflicts: list[dict] = []
    for case_id, matches in grouped.items():
        dates = sorted({item["board_date"] for item in matches})
        if len(dates) > 1:
            conflicts.append({
                "case_id": case_id,
                "case_number": matches[0]["case_number"],
                "board_dates": dates,
                "sources": [
                    {"date": item["board_date"], "list_type": item["list_type"], "filename": item["filename"], "page_number": item["page_number"]}
                    for item in matches
                ],
            })
            continue
        # Same-day duplicate appearances may share one calendar date. Prefer
        # Daily Main as the representative source, then the lowest page.
        matches.sort(key=lambda item: (
            0 if str(item["list_type"]).lower().startswith("daily main") else 1,
            item["page_number"],
            item["filename"],
        ))
        candidates.append(matches[0])

    return {
        "candidates": candidates,
        "conflicts": conflicts,
        "conflict_count": len(conflicts),
        "unmatched_entry_count": unmatched,
        "ambiguous_entry_count": ambiguous,
    }


def is_protected_hearing(source_type: str | None, case_source_type: str | None) -> bool:
    return (source_type in PROTECTED_SOURCES) or (case_source_type in PROTECTED_SOURCES)


def should_apply_board_date(existing_date: str | None, board_date: str, today: date) -> tuple[bool, str]:
    """Conservative policy: only create missing dates or replace expired dates.

    Never replace a current/future saved date with a different board date.
    """
    if not existing_date:
        return True, "new_source_backed_date"
    try:
        current = date.fromisoformat(existing_date[:10])
        candidate = date.fromisoformat(board_date)
    except ValueError:
        return False, "existing_date_unparseable"
    if current == candidate:
        return False, "same_date_already_saved"
    if current >= today:
        return False, "existing_current_or_future_date_preserved"
    if candidate < today:
        return False, "candidate_is_past"
    return True, "replacing_expired_date"


def sync_user_cases(access_token: str, user_id: str, candidates: list[dict], checked_at: str, today: date, saved_cases: list[dict]) -> dict:
    cases = saved_cases
    hearings = supabase_rest(
        access_token,
        "hearings?select=id,case_id,hearing_date,source_type,verification_status,source_checked_at&user_id=eq."
        + urllib.parse.quote(user_id, safe="") + "&is_current=eq.true",
    )
    cases_by_id = {row["id"]: row for row in cases}
    hearings_by_case = {row["case_id"]: row for row in hearings}
    updated, preserved, failures = [], [], []

    for candidate in candidates:
        case = cases_by_id.get(candidate["case_id"])
        if not case:
            continue
        current = hearings_by_case.get(candidate["case_id"])
        existing_date = (current or {}).get("hearing_date") or case.get("next_hearing_date")
        existing_source = (current or {}).get("source_type")
        if is_protected_hearing(existing_source, case.get("hearing_date_source_type")):
            preserved.append({"case_number": candidate["case_number"], "reason": "protected_verified_source"})
            continue

        allowed, reason = should_apply_board_date(existing_date, candidate["board_date"], today)
        if not allowed:
            if reason == "same_date_already_saved" and current and current.get("source_type") == "official_cause_list":
                try:
                    supabase_rest(
                        access_token,
                        "hearings?id=eq." + urllib.parse.quote(current["id"], safe="") + "&user_id=eq." + urllib.parse.quote(user_id, safe=""),
                        method="PATCH",
                        payload={"source_checked_at": checked_at, "last_successful_fetch_at": checked_at, "updated_at": checked_at},
                    )
                except Exception as exc:
                    failures.append({"case_number": candidate["case_number"], "reason": type(exc).__name__})
            else:
                preserved.append({"case_number": candidate["case_number"], "reason": reason})
            continue

        hearing_payload = {
            "user_id": user_id,
            "case_id": candidate["case_id"],
            "hearing_date": candidate["board_date"],
            "source_type": "official_cause_list",
            "verification_status": "source_backed",
            "source_url": candidate["source_url"],
            "source_page": candidate["page_number"],
            "source_reference": candidate["source_reference"],
            "notes": candidate.get("evidence", "")[:500],
            "source_checked_at": checked_at,
            "last_successful_fetch_at": checked_at,
            "is_current": True,
            "updated_at": checked_at,
        }
        try:
            if current:
                hearing_result = supabase_rest(
                    access_token,
                    "hearings?id=eq." + urllib.parse.quote(current["id"], safe="") + "&user_id=eq." + urllib.parse.quote(user_id, safe=""),
                    method="PATCH",
                    payload=hearing_payload,
                )
                hearing_id = current["id"]
            else:
                hearing_result = supabase_rest(access_token, "hearings", method="POST", payload=hearing_payload)
                hearing_id = (hearing_result[0]["id"] if hearing_result else None)
            if not hearing_result or not hearing_id:
                raise RuntimeError("Hearing register did not return a saved hearing record.")

            case_update = supabase_rest(
                access_token,
                "cases?id=eq." + urllib.parse.quote(candidate["case_id"], safe="") + "&user_id=eq." + urllib.parse.quote(user_id, safe=""),
                method="PATCH",
                payload={
                    "next_hearing_date": candidate["board_date"],
                    "hearing_date_source_document_id": None,
                    "hearing_date_source_page": candidate["page_number"],
                    "hearing_date_verified_at": None,
                    "hearing_date_source_type": "official_cause_list",
                    "hearing_date_source_url": candidate["source_url"],
                    "hearing_date_source_list_type": candidate["list_type"],
                    "hearing_date_source_checked_at": checked_at,
                },
            )
            if not case_update:
                raise RuntimeError("Case register did not confirm the date update.")
            event = {
                "user_id": user_id,
                "case_id": candidate["case_id"],
                "hearing_id": hearing_id,
                "event_type": "date_changed" if existing_date else "created",
                "previous_date": existing_date,
                "new_date": candidate["board_date"],
                "source_type": "official_cause_list",
                "verification_status": "source_backed",
                "source_reference": candidate["source_reference"],
                "details": {
                    "origin": "official_ecourts_public_cause_list",
                    "board_label": "Board-listed",
                    "list_type": candidate["list_type"],
                    "source_page": candidate["page_number"],
                    "source_url": candidate["source_url"],
                    "source_evidence": candidate.get("evidence", "")[:500],
                    "matching": "exact_case_type_number_year",
                },
            }
            supabase_rest(access_token, "hearing_events", method="POST", payload=event, prefer="return=minimal")
            updated.append({
                "case_number": candidate["case_number"],
                "board_date": candidate["board_date"],
                "list_type": candidate["list_type"],
                "page_number": candidate["page_number"],
                "source_url": candidate["source_url"],
            })
        except Exception as exc:
            logging.exception("Official cause-list write failed for case %s (%s)", candidate["case_number"], type(exc).__name__)
            failures.append({"case_number": candidate["case_number"], "reason": "database_write_failed"})

    return {"updated": updated, "preserved": preserved, "write_failures": failures}


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        user = authenticated_user(self.headers.get("Authorization"))
        if not user:
            return send_json(self, 401, {"error": "Sign in to CaseScan before refreshing your cause-list dates."})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > MAX_REQUEST_BYTES:
                return send_json(self, 400, {"error": "Invalid request size."})
            if length:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(payload, dict):
                    return send_json(self, 400, {"error": "Invalid request."})
            else:
                payload = {}
            days_ahead = payload.get("days_ahead", 7)
            if not isinstance(days_ahead, int) or isinstance(days_ahead, bool) or not 0 <= days_ahead <= 10:
                return send_json(self, 400, {"error": "days_ahead must be a whole number from 0 to 10."})

            today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
            board_dates = [today + timedelta(days=offset) for offset in range(days_ahead + 1)]
            discovered: list[dict] = []
            failures: list[dict] = []
            with ThreadPoolExecutor(max_workers=4) as pool:
                jobs = {pool.submit(fetch_metadata_for_date, day): day for day in board_dates}
                metadata_rows = []
                for future in as_completed(jobs):
                    day = jobs[future]
                    try:
                        rows = future.result()
                        metadata_rows.extend(row for row in rows if not row.get("eliminated") and is_supported_list(row.get("list_type", "")))
                    except Exception as exc:
                        failures.append({"date": day.isoformat(), "reason": type(exc).__name__})

            metadata_rows = metadata_rows[:MAX_LISTS_PER_DATE * len(board_dates)]
            with ThreadPoolExecutor(max_workers=4) as pool:
                jobs = {pool.submit(download_and_parse, row, date.fromisoformat(row["list_date"])): row for row in metadata_rows}
                parsed_lists = []
                for future in as_completed(jobs):
                    row = jobs[future]
                    try:
                        parsed_lists.append(future.result())
                    except Exception as exc:
                        logging.warning("Could not parse official PDF %s (%s)", row.get("filename"), type(exc).__name__)
                        failures.append({"filename": row.get("filename", ""), "reason": type(exc).__name__})

            user_id = user["id"]
            saved_cases = supabase_rest(
                self.headers.get("Authorization").split(" ", 1)[1],
                "cases?select=id,case_number,next_hearing_date,hearing_date_source_type&user_id=eq." + urllib.parse.quote(user_id, safe=""),
            )
            match_result = build_next_board_candidates(parsed_lists, saved_cases, today)
            access_token = self.headers.get("Authorization").split(" ", 1)[1]
            write_result = sync_user_cases(access_token, user_id, match_result["candidates"], datetime.now(ZoneInfo("Asia/Kolkata")).isoformat(), today, saved_cases)
            return send_json(self, 200, {
                "source": "Official eCourts High Court Services · Aurangabad Bench",
                "date_window": {"from": today.isoformat(), "through": board_dates[-1].isoformat()},
                "lists_discovered": len(metadata_rows),
                "pdfs_parsed": len(parsed_lists),
                "exact_case_matches": len(match_result["candidates"]),
                "updated_count": len(write_result["updated"]),
                "preserved_count": len(write_result["preserved"]),
                "write_failure_count": len(write_result["write_failures"]),
                "updated": write_result["updated"],
                "preserved": write_result["preserved"],
                "write_failures": write_result["write_failures"],
                "unmatched_entry_count": match_result["unmatched_entry_count"],
                "ambiguous_entry_count": match_result["ambiguous_entry_count"],
                "conflict_count": match_result["conflict_count"],
                "conflicts": match_result["conflicts"],
                "source_failures": failures[:20],
                "date_label": "Board-listed · source-backed",
                "note": "Only exact registered case type/number/year matches from Daily Main and Daily Supplementary PDFs are considered. Current/future dates and protected manual/provider dates are never overwritten. No entry in a list does not imply that no hearing is scheduled. The source date is a board listing, not an independently verified court case-status date.",
            })
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
            return send_json(self, 502, {"error": "The court or database service could not be reached. No unverified date was created."})
        except Exception as exc:
            logging.exception("Automatic official cause-list refresh failed (%s)", type(exc).__name__)
            return send_json(self, 502, {"error": "Automatic cause-list refresh could not complete safely. Existing dates were left unchanged where no validated match was available."})

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "POST, OPTIONS")
        self.end_headers()

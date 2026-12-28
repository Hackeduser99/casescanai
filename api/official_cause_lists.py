"""Read-only discovery of publicly published Bombay HC cause-list metadata.

This endpoint deliberately does not solve or bypass CAPTCHAs, download PDFs,
extract case rows, or write hearing dates. It only lists metadata published by
the official eCourts High Court service for the Aurangabad Bench.
"""
import json
import logging
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler

COURT_URL = "https://hcservices.ecourts.gov.in/ecourtindiaHC/cases/highcourt_causelist_qry.php"
SOURCE_BASE = "https://hcservices.ecourts.gov.in/ecourtindiaHC/cases/display_causelist.php"
MAX_BODY = 4096
MAX_RESPONSE = 2_000_000


def send_json(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def authenticated_user(authorization):
    if not authorization or not authorization.lower().startswith("bearer "):
        return False
    base_url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    public_key = os.environ.get("VITE_SUPABASE_PUBLISHABLE_KEY", "")
    if not base_url or not public_key:
        return False
    req = urllib.request.Request(
        base_url + "/auth/v1/user",
        headers={"apikey": public_key, "Authorization": authorization},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as response:
            user = json.loads(response.read().decode("utf-8"))
            return bool(user.get("id"))
    except (urllib.error.URLError, urllib.error.HTTPError, ValueError, TimeoutError):
        return False


def parse_records(raw, requested_date):
    """Parse the public metadata response; reject malformed or mismatched rows."""
    if not raw or not raw.strip():
        return []
    lowered = raw.lstrip().lower()
    if (
        "invalid captcha" in lowered
        or "captcha" in lowered[:5000]
        or lowered.startswith("error")
        or "<html" in lowered[:2000]
        or "<!doctype" in lowered[:2000]
    ):
        raise ValueError("The official service returned an interactive or unexpected page, not cause-list metadata.")

    no_result_markers = (
        "no record found",
        "no records found",
        "no data found",
        "no cause list found",
        "no causelist found",
        "cause list not available",
    )
    if any(marker in lowered for marker in no_result_markers):
        return []

    results = []
    structured_rows = 0
    invalid_date_rows = 0
    mismatched_date_rows = 0
    for block in raw.split("^#"):
        fields = block.split("~")
        if len(fields) < 9:
            continue
        structured_rows += 1
        try:
            listed_date = datetime.strptime(fields[3].strip(), "%d-%m-%Y").date()
            normalized_date = datetime.strptime(fields[8].strip(), "%Y-%m-%d").date()
        except (ValueError, IndexError):
            invalid_date_rows += 1
            continue
        if listed_date != requested_date or normalized_date != requested_date:
            mismatched_date_rows += 1
            continue
        filename = fields[4].strip()
        if not filename or len(filename) > 512:
            continue
        results.append({
            "bench": fields[1].strip()[:240],
            "list_type": fields[2].strip()[:120],
            "list_date": listed_date.isoformat(),
            "filename": filename,
            "eliminated": fields[5].strip().upper() == "Y",
            "bench_id": fields[6].strip()[:80],
            "cause_list_id": fields[7].strip()[:80],
            "source_url": SOURCE_BASE + "?" + urllib.parse.urlencode({"filename": filename}),
        })

    if structured_rows == 0:
        raise ValueError("The official service response did not match the expected cause-list metadata format.")
    if invalid_date_rows:
        raise ValueError("The official service returned cause-list rows with unrecognized date fields.")
    if mismatched_date_rows and not results:
        raise ValueError("The official service returned records for a different date than requested.")

    # Stable de-duplication; cause-list IDs are not assumed globally unique.
    unique = {}
    for row in results:
        unique[(row["filename"], row["list_date"])] = row
    return list(unique.values())



class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if not authenticated_user(self.headers.get("Authorization")):
            return send_json(self, 401, {"error": "Sign in to CaseScan before checking official cause-list availability."})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                return send_json(self, 400, {"error": "Invalid request size."})
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                return send_json(self, 400, {"error": "Invalid request."})
            raw_date = payload.get("date")
            if not isinstance(raw_date, str):
                return send_json(self, 400, {"error": "Provide a date in YYYY-MM-DD format."})
            try:
                requested_date = date.fromisoformat(raw_date)
            except ValueError:
                return send_json(self, 400, {"error": "Provide a valid date in YYYY-MM-DD format."})
            if requested_date.isoformat() != raw_date:
                return send_json(self, 400, {"error": "Date must use YYYY-MM-DD format."})

            form = urllib.parse.urlencode({
                "action_code": "pulishedCauselist",
                "state_code": "1",
                "dist_code": "1",
                "court_code": "3",
                "causelist_dt": requested_date.strftime("%d-%m-%Y"),
            }).encode("ascii")
            req = urllib.request.Request(
                COURT_URL,
                data=form,
                headers={
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": "CaseScanAI/1.0 (public cause-list metadata lookup)",
                    "Accept": "text/plain, text/html;q=0.9, */*;q=0.8",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as response:
                if response.status != 200:
                    return send_json(self, 502, {"error": "The official court service returned an unexpected response."})
                raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                return send_json(self, 502, {"error": "The official response was larger than the safe processing limit."})
            decoded = raw.decode("utf-8-sig", errors="replace")
            rows = parse_records(decoded, requested_date)
            return send_json(self, 200, {
                "source": "Official eCourts High Court Services",
                "bench": "High Court of Bombay, Aurangabad Bench",
                "requested_date": requested_date.isoformat(),
                "metadata_only": True,
                "count": len(rows),
                "cause_lists": rows,
                "note": "This is cause-list metadata only. It does not establish that a particular case is listed or provide its next hearing date. No result does not prove that no hearing is scheduled.",
            })
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
            return send_json(self, 502, {"error": "The official court service could not be reached. No saved hearing dates were changed."})
        except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            logging.warning("Official cause-list discovery rejected response: %s", type(exc).__name__)
            return send_json(self, 502, {"error": "The official service response could not be safely interpreted. No saved hearing dates were changed."})
        except Exception as exc:
            logging.exception("Official cause-list discovery failed (%s)", type(exc).__name__)
            return send_json(self, 502, {"error": "Cause-list discovery failed. No saved hearing dates were changed."})

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "POST, OPTIONS")
        self.end_headers()

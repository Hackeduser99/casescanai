import asyncio
import json
import logging
import os
import re
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler

# Serverless runtimes may expose an empty HOME. DuckDB needs a writable
# home directory to install/load its httpfs extension.
if not os.environ.get("HOME"):
    os.environ["HOME"] = "/tmp"
os.environ.setdefault("XDG_CACHE_HOME", "/tmp/.cache")

from bharat_courts import ArchiveClient


def json_response(handler, status, payload):
    body = json.dumps(payload, default=str).encode("utf-8")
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
    request = urllib.request.Request(
        base_url + "/auth/v1/user",
        headers={"apikey": public_key, "Authorization": authorization},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            user = json.loads(response.read().decode("utf-8"))
            return bool(user.get("id"))
    except (urllib.error.URLError, urllib.error.HTTPError, ValueError, TimeoutError):
        return False


def result_dict(item):
    court = getattr(item, "court", None)
    court_name = getattr(item, "court_name", "") or getattr(court, "name", "")
    decision_date = getattr(item, "decision_date", None)
    return {
        "title": str(getattr(item, "title", "") or ""),
        "case_id": str(getattr(item, "case_id", "") or ""),
        "cnr": str(getattr(item, "cnr", "") or ""),
        "court": str(court_name or "Bombay High Court"),
        "decision_date": str(decision_date or ""),
        "judges": [str(x) for x in (getattr(item, "judges", None) or [])],
        "citation": str(getattr(item, "citation", "") or ""),
        "disposal_nature": str(getattr(item, "disposal_nature", "") or ""),
        "source": str(getattr(item, "source", "archive") or "archive"),
    }


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if not authenticated_user(self.headers.get("Authorization")):
            return json_response(self, 401, {"error": "Sign in again to search the court archive."})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 12000:
                return json_response(self, 400, {"error": "Invalid request size."})
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            year = int(payload.get("year", 0))
            parties = payload.get("parties", [])
            if not 1950 <= year <= 2035:
                return json_response(self, 400, {"error": "Enter a valid case year."})
            if not isinstance(parties, list):
                return json_response(self, 400, {"error": "Invalid party search."})
            parties = [re.sub(r"\\s+", " ", str(p)).strip()[:120] for p in parties]
            parties = list(dict.fromkeys(p for p in parties if len(p) >= 3))[:2]
            if not parties:
                return json_response(self, 400, {"error": "A petitioner or respondent name is needed for archive search."})

            async def search_archive():
                async with ArchiveClient(metadata_cache=False) as client:
                    gathered = []
                    for party in parties:
                        rows = await client.search(court="bombay", year=year, party=party, limit=8)
                        gathered.extend(result_dict(row) for row in rows)
                    unique = {}
                    for row in gathered:
                        key = row["case_id"] or (row["title"] + "|" + row["decision_date"])
                        unique[key] = row
                    return sorted(unique.values(), key=lambda row: row["decision_date"], reverse=True)[:12]

            results = asyncio.run(search_archive())
            return json_response(self, 200, {
                "source": "Bharat Courts historical judgment archive",
                "court": "Bombay High Court",
                "year": year,
                "results": results,
                "note": "Archive-only results. The archive contains decided judgments and can lag live court records by a few months. A name match is not proof that this is the same case; verify the case number, parties and source document.",
            })
        except Exception as exc:
            logging.exception("Bharat Courts archive lookup failed (%s)", type(exc).__name__)
            return json_response(self, 502, {"error": "The Bharat Courts archive service failed while searching. Please retry shortly."})

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "POST, OPTIONS")
        self.end_headers()

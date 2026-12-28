"""Deterministic parser for text extracted from official cause-list PDFs.

Only high-confidence case identifiers are extracted. Filing numbers are marked
separately and are never eligible for matching to registered case numbers.
This module never writes to the hearing register.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from datetime import date, datetime
from typing import Iterable


# Allow whitespace/newlines between components because PDF text extraction
# frequently splits a case number across table cells/lines.
_CASE_ID = re.compile(
    r"(?<![A-Z0-9])"
    r"(?P<case_type>[A-Z][A-Z0-9().-]{0,19})"
    r"\s*/\s*(?P<number>\d{1,7})\s*/\s*(?P<year>20\d{2})"
    r"(?P<filing>\s*/?\s*\(\s*Filing\s+No\.?\s*\))?"
    r"(?!\d)",
    re.IGNORECASE,
)
_NUMERIC_BOARD_DATE = re.compile(
    r"\b(?:DATE|BOARD\s+DATE|CAUSE\s+LIST\s+DATE)\s*[:.-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b",
    re.I,
)
_SPELLED_BOARD_DATE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(January|February|March|April|May|June|July|August|September|October|November|December)"
    r"\s+(20\d{2})\b",
    re.I,
)


@dataclass(frozen=True)
class CaseListEntry:
    case_type: str
    case_number: str
    case_year: int
    reference_kind: str
    board_date: str
    page_number: int
    evidence: str

    @property
    def normalized_case_id(self) -> str:
        return f"{self.case_type}/{self.case_number}/{self.case_year}"

    def to_dict(self) -> dict:
        result = asdict(self)
        result["normalized_case_id"] = self.normalized_case_id
        return result


def _parse_date(value: str) -> date | None:
    value = value.replace("-", "/")
    try:
        return datetime.strptime(value, "%d/%m/%Y").date()
    except ValueError:
        return None


def extract_board_date(text: str) -> date:
    """Extract the board date from the heading area of the first page."""
    header = "\n".join(text.splitlines()[:25])
    for match in _NUMERIC_BOARD_DATE.finditer(header):
        parsed = _parse_date(match.group(1))
        if parsed:
            return parsed
    for match in _SPELLED_BOARD_DATE.finditer(header):
        try:
            return datetime.strptime(
                f"{match.group(1)} {match.group(2)} {match.group(3)}",
                "%d %B %Y",
            ).date()
        except ValueError:
            continue
    for match in re.finditer(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b", header):
        parsed = _parse_date(match.group(1))
        if parsed:
            return parsed
    raise ValueError("Could not confidently identify the cause-list date from the first-page heading.")


def parse_case_entries(pages: Iterable[str], board_date: date) -> list[CaseListEntry]:
    """Extract identifiers across line breaks, retaining page and source evidence."""
    entries: dict[tuple[str, str, int, str], CaseListEntry] = {}
    for page_number, page_text in enumerate(pages, start=1):
        for match in _CASE_ID.finditer(page_text.upper()):
            case_type = re.sub(r"\s+", "", match.group("case_type")).upper()
            number = str(int(match.group("number")))
            year = int(match.group("year"))
            if year < 1950 or year > board_date.year + 1:
                continue
            reference_kind = "filing_number" if match.group("filing") else "registered_case_number"
            key = (case_type, number, year, reference_kind)
            start, end = max(0, match.start() - 100), min(len(page_text), match.end() + 100)
            evidence = " ".join(page_text[start:end].split())[:500]
            entries.setdefault(key, CaseListEntry(
                case_type=case_type,
                case_number=number,
                case_year=year,
                reference_kind=reference_kind,
                board_date=board_date.isoformat(),
                page_number=page_number,
                evidence=evidence,
            ))
    return list(entries.values())


def extract_pdf_pages(pdf_bytes: bytes) -> list[str]:
    """Extract selectable text from a PDF; OCR is intentionally not attempted."""
    if not pdf_bytes or not pdf_bytes.startswith(b"%PDF-"):
        raise ValueError("The uploaded file is not a valid PDF.")
    try:
        import fitz
        document = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            return [page.get_text("text") for page in document]
        finally:
            document.close()
    except ImportError:
        pass
    try:
        from pypdf import PdfReader
        import io
        reader = PdfReader(io.BytesIO(pdf_bytes), strict=False)
        return [(page.extract_text() or "") for page in reader.pages]
    except ImportError as exc:
        raise RuntimeError(
            "PDF text extraction needs PyMuPDF or pypdf installed in the API environment."
        ) from exc


def parse_cause_list_pdf(pdf_bytes: bytes) -> dict:
    """Return a preview payload. No database writes occur in this function."""
    pages = extract_pdf_pages(pdf_bytes)
    if not pages or not any(page.strip() for page in pages):
        raise ValueError("No selectable text found. This PDF may be scanned and needs OCR.")
    board_date = extract_board_date(pages[0])
    entries = parse_case_entries(pages, board_date)
    return {
        "board_date": board_date.isoformat(),
        "page_count": len(pages),
        "entry_count": len(entries),
        "entries": [entry.to_dict() for entry in entries],
        "extraction_mode": "selectable_text",
        "writes_performed": False,
        "warning": (
            "Preview only. Confirm board type and matches against the source PDF. "
            "Filing numbers are not registered case numbers. Absence from a board "
            "does not imply any hearing status."
        ),
    }

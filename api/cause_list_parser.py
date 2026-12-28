"""Deterministic parser for text extracted from official cause-list PDFs.

This module intentionally extracts only high-confidence case identifiers.
It does not infer a hearing date from a case's absence, and it does not write
to the hearing register. Callers must retain the source PDF and page evidence.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from datetime import date, datetime
from typing import Iterable


# Strict formats only: TYPE/NUMBER/YEAR, with common punctuation/spacing
# variations. We deliberately avoid party-name or fuzzy-number matching.
_CASE_ID = re.compile(
    r"(?<![A-Z0-9])"
    r"(?P<case_type>[A-Z][A-Z0-9().-]{0,19})"
    r"\s*/\s*(?P<number>\d{1,7})\s*/\s*(?P<year>20\d{2})"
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

    # Prefer an explicitly labelled numeric date.
    for match in _NUMERIC_BOARD_DATE.finditer(header):
        parsed = _parse_date(match.group(1))
        if parsed:
            return parsed

    # Bombay HC headings commonly use: 'For Saturday The 12th September 2026'.
    for match in _SPELLED_BOARD_DATE.finditer(header):
        try:
            return datetime.strptime(
                f"{match.group(1)} {match.group(2)} {match.group(3)}",
                "%d %B %Y",
            ).date()
        except ValueError:
            continue

    # Last resort: a numeric date in the heading only, never deep page remarks.
    for match in re.finditer(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b", header):
        parsed = _parse_date(match.group(1))
        if parsed:
            return parsed

    raise ValueError("Could not confidently identify the cause-list date from the first-page heading.")


def parse_case_entries(pages: Iterable[str], board_date: date) -> list[CaseListEntry]:
    """Extract strict case IDs, retaining page number and matching text."""
    entries: dict[tuple[str, str, int], CaseListEntry] = {}
    for page_number, page_text in enumerate(pages, start=1):
        for line in page_text.splitlines():
            for match in _CASE_ID.finditer(line.upper()):
                case_type = re.sub(r"\s+", "", match.group("case_type")).upper()
                number = str(int(match.group("number")))
                year = int(match.group("year"))
                if year < 1950 or year > board_date.year + 1:
                    continue
                key = (case_type, number, year)
                evidence = " ".join(line.split())[:500]
                entries.setdefault(key, CaseListEntry(
                    case_type=case_type,
                    case_number=number,
                    case_year=year,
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
        import fitz  # PyMuPDF, if already installed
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
    full_text = "\n".join(pages)
    board_date = extract_board_date(full_text)
    entries = parse_case_entries(pages, board_date)
    return {
        "board_date": board_date.isoformat(),
        "page_count": len(pages),
        "entry_count": len(entries),
        "entries": [entry.to_dict() for entry in entries],
        "extraction_mode": "selectable_text",
        "writes_performed": False,
        "warning": (
            "Preview only. Confirm the board date and case matches against the source PDF. "
            "A case absent from this board has no implied hearing status."
        ),
    }

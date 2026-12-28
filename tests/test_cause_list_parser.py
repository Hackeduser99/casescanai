import unittest
from datetime import date

from api.cause_list_parser import extract_board_date, parse_case_entries
from api.cause_list_matching import match_cause_list_entries


class CauseListParserTests(unittest.TestCase):
    def test_extracts_explicit_numeric_board_date(self):
        self.assertEqual(
            extract_board_date("HIGH COURT OF BOMBAY\nCAUSE LIST DATE: 24/12/2026"),
            date(2026, 12, 24),
        )

    def test_extracts_bombay_hc_spelled_heading_date(self):
        self.assertEqual(
            extract_board_date(
                "HIGH COURT OF BOMBAY BENCH AT AURANGABAD\n"
                "DAILY MAIN CAUSELIST\n"
                "For Saturday The 12th September 2026\n"
                "COURT NO. 14"
            ),
            date(2026, 9, 12),
        )

    def test_extracts_multiline_case_ids_and_marks_filing_numbers(self):
        pages = [
            "HIGH COURT\nABA/14676/2026/(F\niling No.) [Criminal]\n"
            "FA/2047/2022 [Civil]\nWITH\nFA/2941/2022"
        ]
        entries = parse_case_entries(pages, date(2026, 12, 25))
        refs = {entry.normalized_case_id: entry.reference_kind for entry in entries}
        self.assertEqual(refs["ABA/14676/2026"], "filing_number")
        self.assertEqual(refs["FA/2047/2022"], "registered_case_number")
        self.assertEqual(refs["FA/2941/2022"], "registered_case_number")
        self.assertTrue(all(entry.page_number == 1 for entry in entries))

    def test_deduplicates_identifiers(self):
        entries = parse_case_entries(
            ["APPLN/5427/2026 repeated", "APPLN/5427/2026 again"],
            date(2026, 12, 24),
        )
        self.assertEqual(len(entries), 1)


class CauseListFilingNumberMatchingTests(unittest.TestCase):
    def test_filing_numbers_are_never_matched_to_registered_cases(self):
        entry = {
            "normalized_case_id": "ABA/14676/2026",
            "reference_kind": "filing_number",
        }
        result = match_cause_list_entries(
            [entry],
            [{"id": "saved-1", "case_number": "ABA/14676/2026"}],
        )
        self.assertEqual(result["matches"], [])
        self.assertEqual(
            result["unmatched"][0]["reason"],
            "filing_number_not_registered_case_number",
        )


if __name__ == "__main__":
    unittest.main()

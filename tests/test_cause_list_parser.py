import unittest
from datetime import date

from api.cause_list_parser import extract_board_date, parse_case_entries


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

    def test_extracts_and_deduplicates_strict_case_ids(self):
        pages = [
            "APPLN/5427/2026 ABDUL ALEEM v STATE\nWP/120/2025",
            "APPLN/5427/2026 repeated entry",
        ]
        entries = parse_case_entries(pages, date(2026, 12, 24))
        self.assertEqual([e.normalized_case_id for e in entries], [
            "APPLN/5427/2026", "WP/120/2025"
        ])
        self.assertEqual(entries[0].page_number, 1)

    def test_rejects_future_year_outlier(self):
        entries = parse_case_entries(["WP/10/2099"], date(2026, 12, 24))
        self.assertEqual(entries, [])


if __name__ == "__main__":
    unittest.main()

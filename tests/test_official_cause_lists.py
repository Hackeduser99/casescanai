import unittest
from datetime import date

from api.official_cause_lists import parse_records


class OfficialCauseListMetadataTests(unittest.TestCase):
    def test_parses_requested_date_metadata_record(self):
        fields = [
            "record", "Aurangabad", "Daily Main", "29-12-2026",
            "29122026_2687_1001.pdf", "N", "3", "2687", "2026-12-29",
        ]
        result = parse_records("~".join(fields), date(2026, 12, 29))
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["filename"], "29122026_2687_1001.pdf")
        self.assertEqual(result[0]["list_type"], "Daily Main")
        self.assertFalse(result[0]["eliminated"])

    def test_explicit_no_result_message_returns_empty(self):
        self.assertEqual(parse_records("No records found", date(2026, 12, 29)), [])

    def test_empty_response_returns_empty(self):
        self.assertEqual(parse_records("", date(2026, 12, 29)), [])

    def test_html_or_captcha_response_fails_closed(self):
        for raw in (
            "<!doctype html><html><body>Cause List</body></html>",
            "INVALID CAPTCHA",
            "Please complete captcha to continue",
        ):
            with self.subTest(raw=raw):
                with self.assertRaises(ValueError):
                    parse_records(raw, date(2026, 12, 29))

    def test_unrecognized_metadata_format_fails_closed(self):
        with self.assertRaises(ValueError):
            parse_records("unknown|metadata|format", date(2026, 12, 29))

    def test_date_mismatch_fails_closed(self):
        fields = [
            "record", "Aurangabad", "Daily Main", "28-12-2026",
            "28122026_2687_1001.pdf", "N", "3", "2687", "2026-12-28",
        ]
        with self.assertRaises(ValueError):
            parse_records("~".join(fields), date(2026, 12, 29))


if __name__ == "__main__":
    unittest.main()

import unittest

from api.cause_list_matching import match_cause_list_entries, normalize_case_id


class CauseListMatchingTests(unittest.TestCase):
    def test_normalizes_leading_zeroes(self):
        self.assertEqual(normalize_case_id("APPLN/005427/2026"), "APPLN/5427/2026")

    def test_only_exact_case_identifier_matches(self):
        entries = [
            {"normalized_case_id": "APPLN/5427/2026", "page_number": 1},
            {"normalized_case_id": "WP/9/2025", "page_number": 2},
        ]
        saved = [
            {"id": "case-1", "case_number": "APPLN/5427/2026"},
            {"id": "case-2", "case_number": "APPLN/5427/2025"},
        ]
        result = match_cause_list_entries(entries, saved)
        self.assertEqual([m["case_id"] for m in result["matches"]], ["case-1"])
        self.assertEqual(result["unmatched"][0]["reason"], "no_exact_saved_case_match")
        self.assertFalse(result["automatic_date_updates_allowed"])

    def test_duplicate_saved_identifiers_are_ambiguous(self):
        result = match_cause_list_entries(
            [{"normalized_case_id": "WP/1/2026"}],
            [{"id": "a", "case_number": "WP/1/2026"},
             {"id": "b", "case_number": "WP/01/2026"}],
        )
        self.assertEqual(len(result["ambiguous"]), 1)
        self.assertEqual(len(result["matches"]), 0)

    def test_filing_number_is_not_matched(self):
        result = match_cause_list_entries(
            [{"normalized_case_id": "ABA/14676/2026", "reference_kind": "filing_number"}],
            [{"id": "case-1", "case_number": "ABA/14676/2026"}],
        )
        self.assertEqual(result["matches"], [])
        self.assertEqual(
            result["unmatched"][0]["reason"],
            "filing_number_not_registered_case_number",
        )


if __name__ == "__main__":
    unittest.main()

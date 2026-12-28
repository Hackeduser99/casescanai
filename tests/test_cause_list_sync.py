import unittest
from datetime import date

from api.cause_list_sync import (
    build_next_board_candidates,
    is_protected_hearing,
    is_supported_list,
    should_apply_board_date,
)


class CauseListSyncPolicyTests(unittest.TestCase):
    def test_only_daily_main_and_supplementary_are_supported(self):
        self.assertTrue(is_supported_list("Daily Main"))
        self.assertTrue(is_supported_list("Daily Supplementary"))
        self.assertFalse(is_supported_list("Taken on Board"))
        self.assertFalse(is_supported_list("Production"))

    def test_exact_registered_case_match_uses_board_date_and_page(self):
        parsed = [{
            "filename": "29122026_2687_1001.pdf",
            "source_url": "https://hcservices.ecourts.gov.in/cause.pdf",
            "list_type": "Daily Main",
            "board_date": "2026-12-29",
            "entries": [{
                "normalized_case_id": "APPLN/5427/2026",
                "reference_kind": "registered_case_number",
                "page_number": 2,
                "evidence": "APPLN/5427/2026 listed in Court Room 19",
            }],
        }]
        saved = [{"id": "case-1", "case_number": "APPLN/05427/2026"}]
        result = build_next_board_candidates(parsed, saved, date(2026, 12, 28))
        self.assertEqual(len(result["candidates"]), 1)
        self.assertEqual(result["candidates"][0]["case_id"], "case-1")
        self.assertEqual(result["candidates"][0]["board_date"], "2026-12-29")
        self.assertEqual(result["candidates"][0]["page_number"], 2)
        self.assertEqual(result["candidates"][0]["evidence"], "APPLN/5427/2026 listed in Court Room 19")

    def test_filing_numbers_never_match_registered_cases(self):
        parsed = [{
            "filename": "29122026_2687_1001.pdf",
            "source_url": "https://example.invalid/list.pdf",
            "list_type": "Daily Main",
            "board_date": "2026-12-29",
            "entries": [{
                "normalized_case_id": "APPLN/5427/2026",
                "reference_kind": "filing_number",
                "page_number": 2,
            }],
        }]
        saved = [{"id": "case-1", "case_number": "APPLN/5427/2026"}]
        result = build_next_board_candidates(parsed, saved, date(2026, 12, 28))
        self.assertEqual(result["candidates"], [])
        self.assertEqual(result["unmatched_entry_count"], 1)

    def test_ambiguous_saved_identifiers_are_not_matched(self):
        parsed = [{
            "filename": "29122026_2687_1001.pdf",
            "source_url": "https://example.invalid/list.pdf",
            "list_type": "Daily Main",
            "board_date": "2026-12-29",
            "entries": [{
                "normalized_case_id": "APPLN/5427/2026",
                "reference_kind": "registered_case_number",
                "page_number": 2,
            }],
        }]
        saved = [
            {"id": "case-1", "case_number": "APPLN/5427/2026"},
            {"id": "case-2", "case_number": "APPLN/05427/2026"},
        ]
        result = build_next_board_candidates(parsed, saved, date(2026, 12, 28))
        self.assertEqual(result["candidates"], [])
        self.assertEqual(result["ambiguous_entry_count"], 1)

    def test_conflicting_future_board_dates_are_flagged_not_auto_selected(self):
        entries = [{
            "normalized_case_id": "APPLN/5427/2026",
            "reference_kind": "registered_case_number",
            "page_number": 3,
            "evidence": "APPLN/5427/2026",
        }]
        lists = [
            {"filename": "30122026_a.pdf", "source_url": "u2", "list_type": "Daily Supplementary", "board_date": "2026-12-30", "entries": entries},
            {"filename": "29122026_a.pdf", "source_url": "u1", "list_type": "Daily Main", "board_date": "2026-12-29", "entries": entries},
        ]
        result = build_next_board_candidates(lists, [{"id": "c", "case_number": "APPLN/5427/2026"}], date(2026, 12, 28))
        self.assertEqual(result["candidates"], [])
        self.assertEqual(result["conflict_count"], 1)
        self.assertEqual(result["conflicts"][0]["board_dates"], ["2026-12-29", "2026-12-30"])

    def test_same_day_duplicate_appearance_uses_daily_main_and_keeps_evidence(self):
        lists = [
            {"filename": "29122026_s.pdf", "source_url": "u2", "list_type": "Daily Supplementary", "board_date": "2026-12-29", "entries": [{
                "normalized_case_id": "APPLN/5427/2026", "reference_kind": "registered_case_number", "page_number": 4, "evidence": "Supplementary evidence",
            }]},
            {"filename": "29122026_m.pdf", "source_url": "u1", "list_type": "Daily Main", "board_date": "2026-12-29", "entries": [{
                "normalized_case_id": "APPLN/5427/2026", "reference_kind": "registered_case_number", "page_number": 2, "evidence": "Main list evidence",
            }]},
        ]
        result = build_next_board_candidates(lists, [{"id": "c", "case_number": "APPLN/5427/2026"}], date(2026, 12, 28))
        self.assertEqual(result["conflict_count"], 0)
        self.assertEqual(len(result["candidates"]), 1)
        self.assertEqual(result["candidates"][0]["list_type"], "Daily Main")
        self.assertEqual(result["candidates"][0]["evidence"], "Main list evidence")

    def test_existing_future_date_is_never_overwritten(self):
        self.assertEqual(
            should_apply_board_date("2027-01-05", "2026-12-29", date(2026, 12, 28)),
            (False, "existing_current_or_future_date_preserved"),
        )

    def test_expired_date_can_be_replaced_by_new_future_board_date(self):
        self.assertEqual(
            should_apply_board_date("2026-12-20", "2026-12-29", date(2026, 12, 28)),
            (True, "replacing_expired_date"),
        )

    def test_manual_provider_and_notice_dates_are_protected(self):
        for source in ("manual_verified", "provider_case_detail", "email_notice", "sms_notice"):
            self.assertTrue(is_protected_hearing(source, None))
            self.assertTrue(is_protected_hearing(None, source))


if __name__ == "__main__":
    unittest.main()

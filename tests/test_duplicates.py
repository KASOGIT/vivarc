import json
import shutil
import unittest

from jsrun import run_js

A, B = "https://a.example/", "https://b.example/"


def tab(id, url=A, used=0, **extra):
    return {"id": id, "url": url, "active": False, "audible": False, "pinned": False, "lastAccessed": used, **extra}


def extras(tabs, bound=()):
    return run_js("09-duplicates.js", "window.__vm.duplicates.extras(tabs, bound).map((t) => t.id)", tabs=tabs, bound=list(bound))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Extras(unittest.TestCase):
    def test_nothing_to_close_without_duplicates(self):
        self.assertEqual([extras([]), extras([tab(1)]), extras([tab(1), tab(2, B)])], [[], [], []])

    def test_the_most_recently_used_one_stays(self):
        self.assertEqual(extras([tab(1, used=10), tab(2, used=30), tab(3, used=20)]), [1, 3])

    def test_the_active_one_stays_even_when_another_was_used_later(self):
        self.assertEqual(extras([tab(1, used=10, active=True), tab(2, used=30)]), [2])

    def test_an_active_tab_on_another_page_changes_nothing(self):
        self.assertEqual(extras([tab(1, B, 90, active=True), tab(2, used=10), tab(3, used=20)]), [2])

    def test_each_page_keeps_one_tab(self):
        self.assertEqual(extras([tab(1, A, 10), tab(2, B, 40), tab(3, A, 20), tab(4, B, 30)]), [1, 4])

    def test_the_first_one_stays_when_they_were_used_at_the_same_time_or_never(self):
        never = [{k: v for k, v in tab(id).items() if k != "lastAccessed"} for id in (1, 2)]
        self.assertEqual([extras([tab(1, used=10), tab(2, used=10)]), extras(never)], [[2], [2]])

    def test_only_the_exact_same_address_counts(self):
        self.assertEqual(extras([tab(1), tab(2, A + "#top"), tab(3, A + "?q=1"), tab(4, "http://a.example/")]), [])

    def test_a_tab_on_its_way_to_another_page_counts_for_that_page(self):
        self.assertEqual(extras([tab(1, used=10), tab(2, used=20, pendingUrl=B)]), [])
        self.assertEqual(extras([tab(1, B, 10), tab(2, "", 20, pendingUrl=B)]), [1])

    def test_a_tab_of_a_pin_or_favorite_is_never_closed(self):
        self.assertEqual(extras([tab(1, used=10), tab(2, used=20)], bound=[1]), [])
        self.assertEqual(extras([tab(1, used=10), tab(2, used=20), tab(3, used=30)], bound=[1]), [2])

    def test_a_tab_pinned_in_vivaldi_is_never_closed(self):
        self.assertEqual(extras([tab(1, used=10, pinned=True), tab(2, used=20)]), [])

    def test_a_tab_playing_sound_is_never_closed_even_muted(self):
        self.assertEqual(extras([tab(1, used=10, audible=True), tab(2, used=20)]), [])
        self.assertEqual(extras([tab(1, used=10, audible=True, mutedInfo={"muted": True}), tab(2, used=20)]), [])

    def test_a_loose_copy_closes_when_the_one_that_stays_was_used_last(self):
        self.assertEqual(extras([tab(1, used=30), tab(2, used=20)], bound=[1]), [2])
        self.assertEqual(extras([tab(1, used=30, audible=True), tab(2, used=20)]), [2])

    def test_the_tab_of_a_pin_from_another_space_is_never_closed(self):
        self.assertEqual(extras([tab(1, used=10, vivExtData=json.dumps({"vivarcPin": "42"})), tab(2, used=20)]), [])

    def test_a_tab_in_a_split_view_is_never_closed(self):
        split = [tab(id, used=used, active=id == 1, vivExtData=json.dumps({"tiling": {"id": "s1", "index": id - 1}})) for id, used in ((1, 30), (2, 20))]
        self.assertEqual([extras(split), extras([*split, tab(3, used=10)])], [[], [3]])

    def test_a_tab_with_unreadable_data_can_be_closed(self):
        self.assertEqual(extras([tab(1, used=10, vivExtData="not json"), tab(2, used=20)]), [1])

    def test_blank_tabs_and_tabs_without_an_address_are_left_alone(self):
        for url in ("", "chrome://newtab/", "vivaldi://newtab/", "chrome://vivaldi-webui/startpage"):
            self.assertEqual(extras([tab(1, url), tab(2, url)]), [], url)


if __name__ == "__main__":
    unittest.main()

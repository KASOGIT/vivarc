import json
import shutil
import unittest

from jsrun import run_js


def tab(id, split=None, **extra):
    ext = {"tiling": {"id": split, "layout": "row", "index": 0}} if split else {}
    return {"id": id, "active": False, "discarded": False, "audible": False, "vivExtData": json.dumps(ext), **extra}


def sleepable(tabs, everything=None):
    return run_js("09-sleep.js", "window.__vm.sleep.sleepable(tabs, all).map((t) => t.id)",
                  tabs=tabs, all=everything if everything is not None else tabs)


def carry(ids, added, removed):
    return run_js("09-sleep.js", "window.__vm.sleep.carry(ids, added, removed)", ids=ids, added=added, removed=removed)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Sleepable(unittest.TestCase):
    def test_a_background_tab_can_sleep(self):
        self.assertEqual(sleepable([tab(1)]), [1])
        self.assertEqual(sleepable([]), [])

    def test_the_active_tab_cannot(self):
        self.assertEqual(sleepable([tab(1, active=True), tab(2)]), [2])

    def test_a_tab_already_asleep_cannot(self):
        self.assertEqual(sleepable([tab(1, discarded=True), tab(2)]), [2])

    def test_a_tab_playing_sound_cannot(self):
        self.assertEqual(sleepable([tab(1, audible=True), tab(2)]), [2])

    def test_a_tab_playing_sound_while_muted_cannot(self):
        self.assertEqual(sleepable([tab(1, audible=True, mutedInfo={"muted": True}), tab(2)]), [2])

    def test_a_tab_on_screen_beside_the_active_one_in_a_split_cannot(self):
        self.assertEqual(sleepable([tab(1, "s1", active=True), tab(2, "s1"), tab(3)]), [3])

    def test_the_active_tab_counts_even_when_it_is_not_in_the_list(self):
        self.assertEqual(sleepable([tab(2, "s1"), tab(3)], [tab(1, "s1", active=True), tab(2, "s1"), tab(3)]), [3])

    def test_a_split_that_is_not_on_screen_can_sleep(self):
        self.assertEqual(sleepable([tab(1, "s1", active=True), tab(2, "s2"), tab(3, "s2")]), [2, 3])
        self.assertEqual(sleepable([tab(1, active=True), tab(2, "s2")]), [2])

    def test_a_mixed_selection_sleeps_the_rest_in_its_order(self):
        tabs = [tab(5), tab(4, audible=True), tab(3, active=True), tab(2, discarded=True), tab(1)]
        self.assertEqual(sleepable(tabs), [5, 1])

    def test_a_tab_with_unreadable_data_can_sleep(self):
        self.assertEqual(sleepable([tab(1, "s1", active=True), {**tab(2), "vivExtData": "not json"}]), [2])


# Vivaldi gives a tab a new id when it falls asleep.
@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Carry(unittest.TestCase):
    def test_the_new_id_takes_the_old_ones_place(self):
        self.assertEqual(carry([1, 2, 3], 9, 2), [1, 9, 3])

    def test_a_list_without_the_tab_is_unchanged(self):
        self.assertEqual(carry([1, 3], 9, 2), [1, 3])
        self.assertEqual(carry([], 9, 2), [])


if __name__ == "__main__":
    unittest.main()

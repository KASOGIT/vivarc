import os
import shutil
import sys
import unittest

from jsrun import run_js

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def js(expr, **data):
    return run_js("06-spaces.js", expr, **data)


def profile(name, path, active=False, guest=False, **extra):
    return {"name": name, "path": path, "active": active, "guest": guest, "image": "img-" + name, **extra}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class ProfileChips(unittest.TestCase):
    def chips(self, profiles):
        return js("spaces.profileChips(profiles)", profiles=profiles)

    def test_a_single_profile_needs_no_switcher(self):
        self.assertEqual(self.chips([profile("Solo", "/p/1", active=True)]), [])

    def test_guest_profiles_are_left_out(self):
        chips = self.chips([profile("A", "/p/1", active=True), profile("B", "/p/2"), profile("Guest", "/p/g", guest=True)])
        self.assertEqual([c["name"] for c in chips], ["A", "B"])

    def test_every_other_profile_is_listed_with_the_active_one_marked_and_sorted_by_name(self):
        chips = self.chips([profile("zeta", "/p/3"), profile("Alpha", "/p/1"), profile("Mid", "/p/2", active=True)])
        self.assertEqual([(c["name"], c["active"]) for c in chips], [("Alpha", False), ("Mid", True), ("zeta", False)])

    def test_profiles_with_the_same_name_stay_distinct_by_path(self):
        chips = self.chips([profile("Work", "/p/1", active=True), profile("Work", "/p/2")])
        self.assertEqual([c["path"] for c in chips], ["/p/1", "/p/2"])

    def test_a_custom_avatar_wins_over_the_stock_image(self):
        chips = self.chips([profile("A", "/p/1", active=True, customAvatar="custom"), profile("B", "/p/2")])
        self.assertEqual([c["avatar"] for c in chips], ["custom", "img-B"])

    def test_each_chip_has_a_letter_and_a_stable_colour_for_when_the_avatar_does_not_load(self):
        chips = self.chips([profile("creacard", "/p/1", active=True), profile("Perso", "/p/2")])
        self.assertEqual([c["letter"] for c in chips], ["C", "P"])
        again = self.chips([profile("creacard", "/p/1", active=True), profile("Perso", "/p/2")])
        self.assertEqual([c["hue"] for c in chips], [c["hue"] for c in again])
        self.assertNotEqual(chips[0]["hue"], chips[1]["hue"])

    def test_the_nth_shortcut_picks_the_nth_chip_unless_it_is_the_active_profile(self):
        profiles = [profile("A", "/p/1"), profile("B", "/p/2", active=True), profile("C", "/p/3")]
        self.assertEqual(js("spaces.pathForShortcut(profiles, 'ctrl+meta+3')", profiles=profiles), "/p/3")
        self.assertIsNone(js("spaces.pathForShortcut(profiles, 'ctrl+meta+2')", profiles=profiles))
        self.assertIsNone(js("spaces.pathForShortcut(profiles, 'ctrl+meta+9')", profiles=profiles))
        self.assertIsNone(js("spaces.pathForShortcut(profiles, 'meta+3')", profiles=profiles))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class PreviousAndNext(unittest.TestCase):
    """The arrows step through the profiles that are open; `open` lists the paths that have a window."""
    PROFILES = [profile("C", "/p/3"), profile("A", "/p/1"), profile("B", "/p/2", active=True)]
    ALL = ["/p/1", "/p/2", "/p/3"]

    def path(self, combo, profiles=None, open=None):
        return js("spaces.pathForShortcut(profiles, combo, open)", profiles=profiles or self.PROFILES, combo=combo,
                  open=self.ALL if open is None else open)

    def test_cmd_ctrl_right_goes_to_the_next_profile_by_name(self):
        self.assertEqual(self.path("ctrl+meta+right"), "/p/3")

    def test_cmd_ctrl_left_goes_to_the_previous_profile(self):
        self.assertEqual(self.path("ctrl+meta+left"), "/p/1")

    def test_it_wraps_around_at_either_end(self):
        at_end = [profile("A", "/p/1"), profile("B", "/p/2"), profile("C", "/p/3", active=True)]
        at_start = [profile("A", "/p/1", active=True), profile("B", "/p/2"), profile("C", "/p/3")]
        self.assertEqual(self.path("ctrl+meta+right", at_end), "/p/1")
        self.assertEqual(self.path("ctrl+meta+left", at_start), "/p/3")

    def test_with_two_profiles_both_directions_go_to_the_other_one(self):
        two = [profile("A", "/p/1", active=True), profile("B", "/p/2")]
        self.assertEqual(self.path("ctrl+meta+right", two), "/p/2")
        self.assertEqual(self.path("ctrl+meta+left", two), "/p/2")

    def test_a_closed_profile_is_skipped(self):
        four = [profile("A", "/p/1", active=True), profile("B", "/p/2"), profile("C", "/p/3"), profile("D", "/p/4")]
        self.assertEqual(self.path("ctrl+meta+right", four, open=["/p/1", "/p/3"]), "/p/3")
        self.assertEqual(self.path("ctrl+meta+left", four, open=["/p/1", "/p/3"]), "/p/3")

    def test_it_wraps_past_closed_profiles(self):
        self.assertEqual(self.path("ctrl+meta+right", open=["/p/1", "/p/2"]), "/p/1")
        self.assertEqual(self.path("ctrl+meta+left", open=["/p/2", "/p/3"]), "/p/3")

    def test_nothing_happens_when_no_other_profile_is_open(self):
        for combo in ("ctrl+meta+right", "ctrl+meta+left"):
            self.assertIsNone(self.path(combo, open=["/p/2"]))
            self.assertIsNone(self.path(combo, open=[]))

    def test_the_profile_on_screen_counts_as_open_even_when_it_is_not_listed(self):
        self.assertEqual(self.path("ctrl+meta+right", open=["/p/1"]), "/p/1")

    def test_the_number_keys_still_open_a_closed_profile(self):
        self.assertEqual(self.path("ctrl+meta+3", open=["/p/2"]), "/p/3")
        self.assertEqual(self.path("ctrl+meta+1", open=["/p/2", "/p/3"]), "/p/1")

    def test_nothing_happens_without_a_second_profile_or_with_other_modifiers(self):
        self.assertIsNone(self.path("ctrl+meta+right", [profile("A", "/p/1", active=True)]))
        self.assertIsNone(self.path("meta+right"))
        self.assertIsNone(self.path("ctrl+meta+shift+right"))
        self.assertIsNone(self.path("ctrl+meta+up"))

    def test_only_the_arrows_need_to_know_which_profiles_are_open(self):
        steps = {"ctrl+meta+right": 1, "ctrl+meta+left": -1, "ctrl+meta+1": 0, "ctrl+meta+up": 0, "meta+right": 0}
        for combo, step in steps.items():
            self.assertEqual(js("spaces.stepOf(combo)", combo=combo), step, combo)

    def test_cmd_option_arrows_belong_to_the_spaces_not_the_profiles(self):
        self.assertIsNone(self.path("alt+meta+right"))
        self.assertIsNone(self.path("alt+meta+left"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class WindowsProfileKeys(unittest.TestCase):
    """On Windows, Win+Ctrl+arrows switch virtual desktops, so profiles use Ctrl+Alt+Shift."""
    PROFILES = [profile("C", "/p/3"), profile("A", "/p/1"), profile("B", "/p/2", active=True)]

    def path(self, combo):
        import vivarc
        return run_js("06-spaces.js", "spaces.pathForShortcut(profiles, combo, open)", _vm={"keys": vivarc.KEYS["win"]},
                      profiles=self.PROFILES, combo=combo, open=["/p/1", "/p/2", "/p/3"])

    def test_ctrl_alt_shift_arrows_go_to_the_previous_and_next_profile(self):
        self.assertEqual(self.path("ctrl+alt+shift+right"), "/p/3")
        self.assertEqual(self.path("Shift+Ctrl+Alt+Left"), "/p/1")  # any order or case, as Vivaldi reports it

    def test_ctrl_alt_shift_digits_open_the_nth_profile(self):
        self.assertEqual(self.path("ctrl+alt+shift+1"), "/p/1")

    def test_the_space_keys_and_the_mac_keys_do_nothing_here(self):
        self.assertIsNone(self.path("ctrl+alt+right"))
        self.assertIsNone(self.path("ctrl+meta+right"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class LinuxProfileKeys(unittest.TestCase):
    """On Linux spaces and profiles share Alt+Shift: Left and Right are the spaces', Up and Down the profiles'."""
    PROFILES = [profile("C", "/p/3"), profile("A", "/p/1"), profile("B", "/p/2", active=True)]

    def spaces(self, expr, **data):
        import vivarc
        return run_js("06-spaces.js", expr, _vm={"keys": vivarc.KEYS["linux"], "platform": "linux"}, **data)

    def path(self, combo):
        return self.spaces("spaces.pathForShortcut(profiles, combo, open)", profiles=self.PROFILES, combo=combo, open=["/p/1", "/p/2", "/p/3"])

    def test_alt_shift_up_and_down_go_to_the_previous_and_next_profile(self):
        self.assertEqual(self.path("alt+shift+down"), "/p/3")
        self.assertEqual(self.path("Shift+Alt+Up"), "/p/1")

    def test_alt_shift_left_and_right_never_change_the_profile(self):
        self.assertIsNone(self.path("alt+shift+left"))
        self.assertIsNone(self.path("alt+shift+right"))
        self.assertEqual(self.spaces("['alt+shift+left', 'alt+shift+right', 'alt+shift+up', 'alt+shift+down'].map(spaces.stepOf)"), [0, 0, -1, 1])

    def test_alt_shift_and_a_number_opens_that_profile(self):
        self.assertEqual(self.path("alt+shift+3"), "/p/3")
        self.assertIsNone(self.path("alt+shift+2"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class AccountButton(unittest.TestCase):
    def test_the_button_is_wanted_only_when_there_are_no_chips_to_replace_it(self):
        two = [profile("A", "/p/1", active=True), profile("B", "/p/2")]
        self.assertFalse(js("spaces.wantsAccountButton(profiles)", profiles=two))
        self.assertTrue(js("spaces.wantsAccountButton(profiles)", profiles=two[:1]))
        self.assertTrue(js("spaces.wantsAccountButton(profiles)", profiles=[]))

    BOTTOM = ["NewTab", "FlexibleSpacer", "AccountButton", "FlexibleSpacer", "PanelDownloads", "UpdateButton"]

    def test_the_account_button_leaves_the_bottom_toolbar_when_the_chips_replace_it(self):
        out = js("spaces.withAccountButton(list, false)", list=self.BOTTOM)
        self.assertEqual(out, ["NewTab", "FlexibleSpacer", "FlexibleSpacer", "PanelDownloads", "UpdateButton"])

    def test_it_comes_back_where_it_was_when_there_is_one_profile_again(self):
        gone = ["NewTab", "FlexibleSpacer", "FlexibleSpacer", "PanelDownloads", "UpdateButton"]
        self.assertEqual(js("spaces.withAccountButton(list, true)", list=gone), self.BOTTOM)

    def test_a_list_that_is_already_right_is_returned_unchanged(self):
        self.assertEqual(js("spaces.withAccountButton(list, true)", list=self.BOTTOM), self.BOTTOM)
        gone = ["NewTab", "FlexibleSpacer", "PanelDownloads"]
        self.assertEqual(js("spaces.withAccountButton(list, false)", list=gone), gone)

    def test_without_a_spacer_it_goes_first(self):
        self.assertEqual(js("spaces.withAccountButton(list, true)", list=["PanelDownloads"]), ["AccountButton", "PanelDownloads"])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class DownloadsButton(unittest.TestCase):
    def test_a_list_without_downloads_gets_it_before_the_update_button(self):
        out = js("spaces.withDownloads(list)", list=["NewTab", "FlexibleSpacer", "FlexibleSpacer", "UpdateButton"])
        self.assertEqual(out, ["NewTab", "FlexibleSpacer", "FlexibleSpacer", "PanelDownloads", "UpdateButton"])

    def test_without_an_update_button_it_goes_last(self):
        out = js("spaces.withDownloads(list)", list=["NewTab", "FlexibleSpacer"])
        self.assertEqual(out, ["NewTab", "FlexibleSpacer", "PanelDownloads"])

    def test_a_list_that_already_has_it_is_returned_unchanged(self):
        both = ["NewTab", "PanelDownloads", "UpdateButton"]
        self.assertEqual(js("spaces.withDownloads(list)", list=both), both)


if __name__ == "__main__":
    unittest.main()

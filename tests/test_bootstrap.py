import shutil
import unittest

from jsrun import run_js


def plan(**state):
    return run_js("05-bootstrap.js", "window.__vm.bootstrap.plan({ incognito, stored, version })",
                  _vm={"config": {}, "keys": {}}, **state)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Plan(unittest.TestCase):
    def test_a_private_window_writes_nothing_even_when_the_profile_is_not_set_up(self):
        self.assertEqual(plan(incognito=True, stored=0, version=14),
                         {"sideTabs": False, "steps": False, "width": False, "autoHide": False})

    def test_a_private_window_writes_nothing_when_the_profile_is_set_up(self):
        self.assertEqual(plan(incognito=True, stored=14, version=14),
                         {"sideTabs": False, "steps": False, "width": False, "autoHide": False})

    def test_a_new_profile_gets_every_step_and_the_tab_bar_width(self):
        self.assertEqual(plan(incognito=False, stored=0, version=14),
                         {"sideTabs": True, "steps": True, "width": True, "autoHide": True})

    def test_an_older_profile_reruns_the_steps_but_keeps_its_tab_bar_width_and_auto_hide_choices(self):
        # Like the installer's reapply: a user who pinned the panel open keeps it open after a bootstrap bump.
        self.assertEqual(plan(incognito=False, stored=13, version=14),
                         {"sideTabs": True, "steps": True, "width": False, "autoHide": False})

    def test_a_profile_at_the_current_version_only_checks_the_side_tabs(self):
        self.assertEqual(plan(incognito=False, stored=14, version=14),
                         {"sideTabs": True, "steps": False, "width": False, "autoHide": False})


if __name__ == "__main__":
    unittest.main()

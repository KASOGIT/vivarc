"""The active tab pill: on which side of the list the active tab's row is out of view (node needed)."""
import shutil
import unittest

from jsrun import run_js

LIST = {"top": 100, "bottom": 500, "height": 400}


def side(top, height=34):
    row = {"top": top, "bottom": top + height, "height": height}
    return run_js("09-active-pill.js", "window.__vm.activePill.side(row, list)", row=row, list=LIST)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Side(unittest.TestCase):
    def test_no_pill_while_the_row_is_in_view(self):
        self.assertEqual([side(100), side(300), side(466)], [None, None, None])

    def test_no_pill_while_a_part_of_the_row_shows(self):
        self.assertEqual([side(67), side(499)], [None, None])

    def test_a_row_scrolled_above_the_list_points_up(self):
        self.assertEqual([side(66), side(-900)], ["up", "up"])

    def test_a_row_below_the_list_points_down(self):
        self.assertEqual([side(500), side(2000)], ["down", "down"])

    def test_no_pill_for_a_row_that_takes_no_place(self):
        self.assertEqual([side(0, height=0), side(900, height=0)], [None, None])


if __name__ == "__main__":
    unittest.main()

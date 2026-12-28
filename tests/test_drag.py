import shutil
import unittest

from jsrun import run_js

# Five 36 px rows from y = 100 to y = 280: their centres are at 118, 154, 190, 226 and 262.
ROWS = [{"top": 100 + 36 * i, "bottom": 136 + 36 * i} for i in range(5)]
BAR = {"left": 0, "right": 300, "top": 100, "bottom": 700}


def plan(expr, **data):
    return run_js("09-drag.js", f"window.__vm.dragPlan.{expr}", **data)


def each(call, values, **data):
    return plan(f"constructor && values.map((v) => window.__vm.dragPlan.{call})", values=values, **data)


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class Drag(unittest.TestCase):
    def test_a_press_becomes_a_drag_after_more_than_ten_pixels_in_any_direction(self):
        self.assertEqual(each("lifts(v[0], v[1])", [[0, 0], [10, 0], [0, -10], [6, 8], [11, 0], [0, -11], [8, 8]]),
                         [False, False, False, False, True, True, True])

    def test_the_slot_is_before_the_first_row_whose_centre_is_below_the_pointer(self):
        self.assertEqual(each("slot(v, rows)", [0, 117, 119, 153, 155, 225, 261, 263, 900], rows=ROWS),
                         [0, 0, 1, 1, 2, 3, 4, 5, 5])

    def test_an_empty_list_has_one_slot(self):
        self.assertEqual(plan("slot(50, [])"), 0)

    def test_more_than_forty_pixels_outside_the_sidebar_is_out_of_reach(self):
        self.assertEqual(each("inReach(v[0], v[1], bar)", [[150, 400], [340, 400], [341, 400], [-40, 400], [-41, 400], [150, 740], [150, 741], [150, 60], [150, 59]], bar=BAR),
                         [True, True, False, True, False, True, False, True, False])

    def test_the_middle_third_of_a_header_drops_into_it(self):
        row = {"top": 100, "bottom": 136}
        self.assertEqual(each("zone(v, row)", [100, 111, 113, 118, 123, 125, 135], row=row),
                         ["before", "before", "into", "into", "into", "after", "after"])

    def test_the_list_scrolls_near_its_edges_faster_the_deeper_up_to_seven_pixels_a_frame(self):
        self.assertEqual(each("scrollStep(v, bar)", [128, 127, 124, 123, 112, 100, 60], bar=BAR), [0, -1, -1, -2, -4, -7, -7])
        self.assertEqual(each("scrollStep(v, bar)", [672, 673, 677, 688, 700, 740, 400], bar=BAR), [0, 1, 2, 4, 7, 7, 0])

    def test_the_pointer_aims_after_the_row_it_is_on_or_before_the_next_one(self):
        # Two rows with a 20 px space between them, as between the pinned links and the open tabs.
        rows = [{"top": 100, "bottom": 136}, {"top": 156, "bottom": 192}]
        self.assertEqual(each("aim(v, rows, null)", [90, 117, 119, 136, 146, 173, 175, 400], rows=rows),
                         [{"row": 0, "zone": "before"}, {"row": 0, "zone": "before"}, {"row": 0, "zone": "after"}, {"row": 0, "zone": "after"},
                          {"row": 1, "zone": "before"}, {"row": 1, "zone": "before"}, {"row": 1, "zone": "after"}, {"row": 1, "zone": "after"}])

    def test_only_a_header_is_dropped_into(self):
        rows = [{"top": 100, "bottom": 136, "into": True}, {"top": 136, "bottom": 172}]
        self.assertEqual(each("aim(v, rows, null)", [105, 118, 130, 150], rows=rows),
                         [{"row": 0, "zone": "before"}, {"row": 0, "zone": "into"}, {"row": 0, "zone": "after"}, {"row": 1, "zone": "before"}])

    def test_the_lower_quarter_of_a_folder_s_last_row_and_below_leave_the_folder(self):
        rows = [{"top": 100, "bottom": 136, "last": True}, {"top": 156, "bottom": 192}]
        self.assertEqual(each("aim(v, rows, null)", [120, 126, 128, 136], rows=rows),
                         [{"row": 0, "zone": "after"}, {"row": 0, "zone": "after"}, {"row": 0, "zone": "below"}, {"row": 0, "zone": "below"}])
        self.assertEqual(plan("aim(300, rows.slice(0, 1), null)", rows=rows), {"row": 0, "zone": "below"})

    def test_a_stack_is_placed_by_a_tab_that_stays_in_it(self):
        self.assertEqual(each("staying(v, [7])", [[7, 8, 9], [8, 7, 9], [7]]), [8, 8, 7])
        self.assertEqual(plan("staying([7, 8, 9], [7, 8])"), 9)

    def test_a_pointer_in_the_gap_keeps_its_aim(self):
        rows = [{"top": 100, "bottom": 136}, {"top": 172, "bottom": 208}]
        self.assertEqual(each("aim(v, rows, gap)", [137, 154, 171], rows=rows, gap={"top": 136, "bottom": 172}), ["keep"] * 3)

    def test_nothing_to_aim_at(self):
        self.assertIsNone(plan("aim(100, [], null)"))

    # The list shows the newest tab, the highest index, first. A row holds its tabs' indexes: [7, 6] is a stack.
    # chrome.tabs.move takes the index the tab has once it has moved.
    LIST = [[9], [7, 6], [5], [4], [3]]

    def index(self, slot, moved, rows=LIST):
        return plan("tabIndex(slot, rows, moved)", slot=slot, rows=rows, moved=moved)

    def test_a_tab_moved_up_takes_the_index_of_the_row_it_lands_above(self):
        self.assertEqual([self.index(0, 4), self.index(1, 4), self.index(2, 4)], [9, 7, 5])

    def test_a_tab_moved_down_takes_the_lowest_index_of_the_row_it_lands_below(self):
        self.assertEqual([self.index(2, 9), self.index(4, 9), self.index(5, 9)], [6, 4, 3])

    def test_both_sides_of_a_tab_s_own_row_leave_it_where_it_is(self):
        self.assertEqual([self.index(slot, 5) for slot in (1, 2, 3, 4)], [7, None, None, 4])

    def test_the_tabs_of_a_stack_are_listed_oldest_first(self):
        stack = [[4], [5], [6], [7]]
        self.assertEqual([self.index(0, 6, stack), self.index(4, 5, stack), self.index(3, 4, stack)], [4, 7, 6])

    def test_a_tab_from_outside_the_list_lands_between_the_rows_around_the_slot(self):
        self.assertEqual([self.index(0, 1), self.index(2, 1), self.index(5, 1)], [9, 5, 2])
        self.assertEqual([self.index(0, 12), self.index(2, 12), self.index(5, 12)], [10, 6, 3])


if __name__ == "__main__":
    unittest.main()

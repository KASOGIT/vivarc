import json
import shutil
import unittest

from jsrun import run_js


def tab(tab_id, group=None, layout="row", index=0, **other):
    ext = dict(other)
    if group is not None:
        ext["tiling"] = {"id": group, "layout": layout, "type": "selection", "index": index}
    return {"id": tab_id, "vivExtData": json.dumps(ext)}


def tiling(group, layout, index):
    return {"id": group, "layout": layout, "type": "selection", "index": index}


def plan(active, dragged, side, tabs, new_id="n"):
    out = run_js("20-command-bar.js", "commandBar.splitDropPlan({ active, dragged, side, tabs, newId })",
                 active=active, dragged=dragged, side=side, tabs=tabs, newId=new_id)
    return out if out is None else {w["id"]: w["tiling"] for w in out}


def written(active, dragged, side, tabs, new_id="n"):
    out = run_js("20-command-bar.js", "commandBar.splitDropPlan({ active, dragged, side, tabs, newId })",
                 active=active, dragged=dragged, side=side, tabs=tabs, newId=new_id)
    return None if out is None else sorted(w["id"] for w in out)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the command bar's JavaScript")
class SplitDropPlan(unittest.TestCase):
    def test_two_untiled_tabs_dropped_left_put_the_dragged_tab_first(self):
        a, d = tab(1), tab(2)
        tabs = [a, d, tab(9)]
        self.assertEqual(plan(a, d, "left", tabs),
                         {2: tiling("n", "row", 0), 1: tiling("n", "row", 1)})
        self.assertEqual(written(a, d, "left", tabs), [1, 2])

    def test_two_untiled_tabs_dropped_right_put_the_dragged_tab_last(self):
        a, d = tab(1), tab(2)
        self.assertEqual(plan(a, d, "right", [a, d]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1)})

    def test_two_untiled_tabs_dropped_top_or_bottom_open_a_column_split(self):
        a, d = tab(1), tab(2)
        self.assertEqual(plan(a, d, "top", [a, d]),
                         {2: tiling("n", "column", 0), 1: tiling("n", "column", 1)})
        self.assertEqual(plan(a, d, "bottom", [a, d]),
                         {1: tiling("n", "column", 0), 2: tiling("n", "column", 1)})

    def test_dragged_tab_joins_the_active_group_in_a_fresh_group_on_the_right(self):
        a, d, peer = tab(1, "g", index=0), tab(2), tab(3, "g", index=1)
        self.assertEqual(plan(a, d, "right", [a, d, peer, tab(9)]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1), 3: tiling("n", "row", 2)})

    def test_dragged_tab_joins_the_active_group_in_a_fresh_group_on_the_left(self):
        a, d, peer = tab(1, "g", index=0), tab(2), tab(3, "g", index=1)
        self.assertEqual(plan(a, d, "left", [a, d, peer]),
                         {2: tiling("n", "row", 0), 1: tiling("n", "row", 1), 3: tiling("n", "row", 2)})

    def test_group_order_comes_from_tiling_index_not_array_order(self):
        a, d, peer = tab(3, "g", index=1), tab(2), tab(1, "g", index=0)
        self.assertEqual(plan(a, d, "left", [a, peer, d]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1), 3: tiling("n", "row", 2)})

    def test_column_layout_is_kept_when_joining(self):
        a, d, peer = tab(1, "g", "column", 0), tab(2), tab(3, "g", "column", 1)
        self.assertEqual(plan(a, d, "right", [a, d, peer]),
                         {1: tiling("n", "column", 0), 2: tiling("n", "column", 1), 3: tiling("n", "column", 2)})
        self.assertEqual(plan(a, d, "left", [a, d, peer]),
                         {2: tiling("n", "column", 0), 1: tiling("n", "column", 1), 3: tiling("n", "column", 2)})
        self.assertEqual(plan(a, d, "bottom", [a, d, peer]),
                         {1: tiling("n", "column", 0), 2: tiling("n", "column", 1), 3: tiling("n", "column", 2)})
        self.assertEqual(plan(a, d, "top", [a, d, peer]),
                         {2: tiling("n", "column", 0), 1: tiling("n", "column", 1), 3: tiling("n", "column", 2)})

    def test_a_stale_one_tab_group_on_the_active_tab_is_not_a_split(self):
        a, d = tab(1, "g", "column", 0), tab(2)
        tabs = [a, d, tab(9)]
        self.assertEqual(plan(a, d, "left", tabs),
                         {2: tiling("n", "row", 0), 1: tiling("n", "row", 1)})
        self.assertEqual(plan(a, d, "right", tabs),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1)})
        self.assertEqual(plan(tab(1, "g", "row", 0), d, "top", [tab(1, "g", "row", 0), d]),
                         {2: tiling("n", "column", 0), 1: tiling("n", "column", 1)})
        self.assertEqual(written(a, d, "left", tabs), [1, 2])
        self.assertEqual(written(a, d, "right", tabs), [1, 2])

    def test_a_stale_one_tab_group_on_the_dragged_tab_is_not_a_split(self):
        a, d = tab(1), tab(2, "h", "column", 0)
        tabs = [a, d, tab(9)]
        self.assertEqual(plan(a, d, "right", tabs),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1)})
        self.assertEqual(written(a, d, "right", tabs), [1, 2])

    def test_full_group_refuses_a_fifth_tab(self):
        group = [tab(1, "g", index=0), tab(3, "g", index=1), tab(4, "g", index=2), tab(5, "g", index=3)]
        d = tab(2)
        for side in ["left", "right", "top", "bottom"]:
            with self.subTest(side=side):
                self.assertIsNone(plan(group[0], d, side, group + [d]))
        self.assertEqual(written(group[0], d, "right", group[:3] + [d]), [1, 2, 3, 4])

    def test_dropping_a_tab_on_itself_does_nothing(self):
        a = tab(1)
        self.assertIsNone(plan(a, a, "right", [a, tab(2)]))
        self.assertIsNone(plan(a, tab(1), "left", [a, tab(2)]))
        self.assertEqual(written(a, tab(2), "left", [a, tab(2)]), [1, 2])

    def test_dragged_tab_leaving_a_group_of_two_frees_its_peer(self):
        a, d, peer = tab(1), tab(2, "h", index=0), tab(6, "h", index=1)
        self.assertEqual(plan(a, d, "right", [a, d, peer]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1), 6: None})
        self.assertEqual(written(a, d, "right", [a, d, peer, tab(9)]), [1, 2, 6])

    def test_dragged_tab_leaving_a_group_of_three_reindexes_the_others(self):
        a = tab(1)
        d, p6, p7 = tab(2, "h", "column", 0), tab(6, "h", "column", 1), tab(7, "h", "column", 2)
        self.assertEqual(plan(a, d, "right", [a, p7, d, p6]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1),
                          6: tiling("h", "column", 0), 7: tiling("h", "column", 1)})

    def test_reorder_inside_the_same_group_moves_the_dragged_tab_next_to_the_active_one(self):
        t1, t2, t3 = tab(1, "g", index=0), tab(2, "g", index=1), tab(3, "g", index=2)
        self.assertEqual(plan(t3, t1, "right", [t1, t2, t3]),
                         {2: tiling("n", "row", 0), 3: tiling("n", "row", 1), 1: tiling("n", "row", 2)})

    def test_reorder_inside_a_full_group_is_allowed(self):
        group = [tab(1, "g", index=0), tab(2, "g", index=1), tab(3, "g", index=2), tab(4, "g", index=3)]
        self.assertEqual(plan(group[3], group[0], "right", group),
                         {2: tiling("n", "row", 0), 3: tiling("n", "row", 1),
                          4: tiling("n", "row", 2), 1: tiling("n", "row", 3)})

    def test_other_vivExtData_keys_are_ignored_and_never_written(self):
        a, d = tab(1, workspaceId=5), {"id": 2, "vivExtData": "{}"}
        self.assertEqual(plan(a, d, "right", [a, d]),
                         {1: tiling("n", "row", 0), 2: tiling("n", "row", 1)})

    def test_a_tab_without_vivExtData_counts_as_untiled(self):
        a, d = {"id": 1}, {"id": 2}
        self.assertEqual(plan(a, d, "left", [a, d]),
                         {2: tiling("n", "row", 0), 1: tiling("n", "row", 1)})


@unittest.skipUnless(shutil.which("node"), "node is needed to test the command bar's JavaScript")
class SplitDropSide(unittest.TestCase):
    BOX = {"left": 200, "top": 40, "width": 1000, "height": 800}

    def side(self, x, y, active_layout=None, held=None, box=None):
        return run_js("20-command-bar.js", "commandBar.splitDropSide(x, y, box, activeLayout, held)",
                      x=x, y=y, box=box or self.BOX, activeLayout=active_layout, held=held)

    def layout(self, active, tabs):
        return run_js("20-command-bar.js", "commandBar.activeSplitLayout(active, tabs)",
                      active=active, tabs=tabs)

    # A quarter of 1000 is more than 180, and so is a quarter of 800: every band is 180 px deep.
    def test_each_edge_has_a_band_of_at_most_180_pixels(self):
        self.assertEqual([self.side(379, 440), self.side(1021, 440), self.side(700, 219), self.side(700, 661)],
                         ["left", "right", "top", "bottom"])
        self.assertEqual([self.side(381, 440), self.side(1019, 440), self.side(700, 221), self.side(700, 659)],
                         [None] * 4)

    def test_a_band_is_a_quarter_of_the_length(self):
        box = {"left": 0, "top": 0, "width": 400, "height": 600}
        self.assertEqual([self.side(99, 300, box=box), self.side(101, 300, box=box)], ["left", None])
        self.assertEqual([self.side(200, 149, box=box), self.side(200, 151, box=box)], ["top", None])

    def test_a_band_is_at_least_48_pixels_and_never_past_the_middle(self):
        box = {"left": 0, "top": 0, "width": 160, "height": 80}
        self.assertEqual([self.side(47, 40, "row", box=box), self.side(49, 40, "row", box=box)], ["left", None])
        self.assertEqual([self.side(80, 39, "column", box=box), self.side(80, 41, "column", box=box)], ["top", "bottom"])

    def test_the_side_already_shown_holds_16_pixels_further(self):
        self.assertEqual([self.side(395, 440, held="left"), self.side(397, 440, held="left")], ["left", None])
        self.assertIsNone(self.side(395, 440, held="right"))

    def test_in_a_corner_the_nearest_edge_wins(self):
        for y in [60, 440, 820]:
            with self.subTest(y=y):
                self.assertEqual(self.side(210, y), "left")
                self.assertEqual(self.side(1190, y), "right")
        self.assertEqual(self.side(300, 50), "top")

    def test_a_row_split_only_offers_left_and_right(self):
        self.assertEqual([self.side(300, 50, "row"), self.side(1100, 830, "row"), self.side(700, 50, "row")],
                         ["left", "right", None])

    def test_a_column_split_only_offers_top_and_bottom(self):
        self.assertEqual([self.side(210, 200, "column"), self.side(1190, 700, "column"), self.side(210, 440, "column")],
                         ["top", "bottom", None])

    def test_a_grid_offers_left_and_right(self):
        self.assertEqual([self.side(300, 50, "grid"), self.side(1100, 830, "grid"), self.side(700, 50, "grid")],
                         ["left", "right", None])

    def test_active_split_layout_ignores_a_stale_one_tab_group(self):
        solo = tab(1, "g", "column", 0)
        self.assertIsNone(self.layout(solo, [solo, tab(2)]))
        pair = [tab(1, "g", "column", 0), tab(2, "g", "column", 1)]
        self.assertEqual(self.layout(pair[0], pair), "column")


if __name__ == "__main__":
    unittest.main()

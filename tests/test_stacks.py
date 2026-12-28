import json
import shutil
import unittest

from jsrun import run_js


def tab(id, index, group=None, title=None):
    ext = {"group": group} if group else {}
    if title:
        ext["fixedGroupTitle"] = title
    return {"id": id, "index": index, "title": f"t{id}", "vivExtData": json.dumps(ext)}


def web(id, index, url, group=None, **extra):
    return {**tab(id, index, group), "url": url, **extra}


def tidy(tabs, bound=()):
    return run_js("09-stacks.js", "window.__vm.stacks.tidyPlan(tabs, (t) => bound.includes(t.id))", tabs=tabs, bound=list(bound))


def layout(tabs):
    return run_js("09-stacks.js", "window.__vm.stacks.layout(tabs).map((e) => e.type === 'stack' ? [e.id, e.tabs.map((t) => t.id)] : e.tab.id)", tabs=tabs)


def members(*ids, active=None):
    return [{**tab(i, n, "g"), "active": i == active} for n, i in enumerate(ids)]


def folded(fn, kept, tabs=()):
    return run_js("09-stacks.js", f"window.__vm.stacks.{fn}(kept, tabs)", kept=kept, tabs=list(tabs))


# What a folded stack still lists: `kept` holds those tabs' ids, null means the stack is open.
@unittest.skipUnless(shutil.which("node"), "node is needed to test the stacks' JavaScript")
class FoldedStack(unittest.TestCase):
    def test_an_open_stack_has_no_kept_rows(self):
        self.assertIsNone(folded("shownRows", None, members(1, 2, active=1)))

    def test_a_folded_stack_without_the_active_tab_lists_nothing(self):
        self.assertEqual(folded("shownRows", [], members(1, 2, 3)), [])

    def test_the_active_tab_stays_listed(self):
        self.assertEqual(folded("shownRows", [], members(1, 2, 3, active=2)), [2])

    def test_a_tab_activated_later_joins_the_rows_already_listed_in_stack_order(self):
        self.assertEqual(folded("shownRows", [3], members(1, 2, 3, active=1)), [1, 3])

    def test_an_active_tab_already_listed_is_listed_once(self):
        self.assertEqual(folded("shownRows", [2], members(1, 2, 3, active=2)), [2])

    def test_the_rows_stay_when_the_active_tab_is_outside_the_stack(self):
        self.assertEqual(folded("shownRows", [1, 3], members(1, 2, 3)), [1, 3])

    def test_a_tab_that_left_the_stack_is_dropped(self):
        self.assertEqual(folded("shownRows", [1, 9], members(1, 2)), [1])
        self.assertEqual(folded("shownRows", [9], members(1, 2)), [])

    def test_a_click_on_an_open_stack_folds_it_down_to_the_active_tab(self):
        self.assertEqual(folded("clickHead", None, members(1, 2, 3, active=2)), [2])
        self.assertEqual(folded("clickHead", None, members(1, 2, 3)), [])

    def test_a_click_opens_a_folded_stack_that_lists_at_most_the_active_tab(self):
        self.assertIsNone(folded("clickHead", [], members(1, 2, 3)))
        self.assertIsNone(folded("clickHead", [2], members(1, 2, 3, active=2)))

    def test_a_click_first_hides_the_other_rows_still_listed(self):
        self.assertEqual(folded("clickHead", [1, 2], members(1, 2, 3, active=2)), [2])
        self.assertEqual(folded("clickHead", [1], members(1, 2, 3)), [])

    def test_the_header_is_open_closed_or_ajar_when_a_folded_stack_lists_a_tab(self):
        self.assertEqual(folded("foldState", None), "open")
        self.assertEqual(folded("foldState", []), "closed")
        self.assertEqual(folded("foldState", [1]), "ajar")


# Pinned folders as groups: `kept` maps each folded folder to the links it still lists, an open one is not in it.
@unittest.skipUnless(shutil.which("node"), "node is needed to test the stacks' JavaScript")
class PinnedGroups(unittest.TestCase):
    TREE = [{"id": "a"}, {"id": "F", "children": [{"id": "b"}, {"id": "G", "children": [{"id": "c"}, {"id": "d"}]}, {"id": "E", "children": []}]}]

    def rows(self, **kept):
        out = run_js("09-stacks.js", "window.__vm.stacks.foldTree(tree, (node) => kept[node.id] ?? null)", tree=self.TREE, kept=kept)
        self.assertEqual([r["id"] for r in out], ["a", "F", "b", "G", "c", "d", "E"])
        return [r["id"] for r in out if not r["hidden"]], {r["id"]: r["fold"] for r in out if r.get("fold")}

    def test_open_groups_list_everything(self):
        self.assertEqual(self.rows(), (["a", "F", "b", "G", "c", "d", "E"], {"F": "open", "G": "open", "E": "open"}))

    def test_a_folded_group_lists_only_its_header(self):
        self.assertEqual(self.rows(F=[]), (["a", "F"], {"F": "closed", "G": "closed", "E": "closed"}))

    def test_a_folded_group_keeps_the_active_link_in_sight(self):
        self.assertEqual(self.rows(F=["b"]), (["a", "F", "b"], {"F": "ajar", "G": "closed", "E": "closed"}))

    def test_a_link_kept_in_a_nested_group_shows_without_the_nested_header(self):
        self.assertEqual(self.rows(F=["d"]), (["a", "F", "d"], {"F": "ajar", "G": "ajar", "E": "closed"}))

    def test_a_folded_nested_group_leaves_the_outer_one_open(self):
        self.assertEqual(self.rows(G=["c"]), (["a", "F", "b", "G", "c", "E"], {"F": "open", "G": "ajar", "E": "open"}))

    def test_a_link_shows_only_when_every_folded_group_around_it_keeps_it(self):
        self.assertEqual(self.rows(F=["c", "d"], G=["d"]), (["a", "F", "d"], {"F": "ajar", "G": "ajar", "E": "closed"}))
        self.assertEqual(self.rows(F=["c"], G=[]), (["a", "F"], {"F": "closed", "G": "closed", "E": "closed"}))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the stacks' JavaScript")
class Stacks(unittest.TestCase):
    def test_a_stack_is_listed_where_its_newest_tab_would_be_with_its_tabs_oldest_first(self):
        tabs = [tab(1, 0), tab(2, 1, "g"), tab(3, 2), tab(4, 3, "g"), tab(5, 4)]
        self.assertEqual(layout(tabs), [5, ["g", [2, 4]], 3, 1])

    def test_a_stack_of_one_tab_is_shown_as_a_plain_tab(self):
        self.assertEqual(layout([tab(1, 0, "g"), tab(2, 1)]), [2, 1])

    def test_picked_tabs_keep_the_order_the_sidebar_shows_them_in(self):
        shown = lambda tabs: run_js("09-stacks.js", "window.__vm.stacks.asShown(tabs).map((t) => t.id)", tabs=tabs)
        self.assertEqual(shown([tab(1, 3), tab(2, 4)]), [2, 1])
        self.assertEqual(shown([tab(1, 0), tab(2, 1, "g"), tab(3, 2), tab(4, 3, "g"), tab(5, 4)]), [5, 2, 4, 3, 1])
        self.assertEqual(shown([]), [])

    def test_the_stack_name_is_vivaldis_own_title_when_set(self):
        self.assertEqual(run_js("09-stacks.js", "window.__vm.stacks.nameOf(tabs)", tabs=[tab(1, 0, "g"), tab(2, 1, "g", "Reading")]), "Reading")
        self.assertEqual(run_js("09-stacks.js", "window.__vm.stacks.nameOf(tabs)", tabs=[tab(1, 0, "g")]), "")

    def test_unreadable_data_is_a_loose_tab(self):
        self.assertEqual(run_js("09-stacks.js", "window.__vm.stacks.groupOf({ vivExtData: 'not json' })"), "")

    def test_shift_click_takes_every_tab_between_the_anchor_and_the_click(self):
        self.assertEqual(run_js("09-stacks.js", "window.__vm.stacks.range([5, 4, 3, 2, 1], 2, 4)"), [4, 3, 2])
        self.assertEqual(run_js("09-stacks.js", "window.__vm.stacks.range([5, 4, 3], 9, 4)"), [4])

    def test_tidy_groups_loose_tabs_of_one_domain_in_index_order(self):
        tabs = [web(1, 0, "https://a.com/1"), web(2, 1, "https://b.com/"), web(3, 2, "https://a.com/2"), web(4, 3, "https://a.com/3")]
        self.assertEqual(tidy(tabs), [[1, 3, 4]])

    def test_tidy_two_tabs_of_a_domain_are_enough_and_a_single_one_stays_loose(self):
        tabs = [web(1, 0, "https://a.com/1"), web(2, 1, "https://a.com/2"), web(3, 2, "https://c.com/")]
        self.assertEqual(tidy(tabs), [[1, 2]])

    def test_tidy_ignores_www_and_orders_groups_by_their_first_tab(self):
        tabs = [web(1, 0, "https://b.com/x"), web(2, 1, "https://www.a.com/"), web(3, 2, "https://a.com/y"), web(4, 3, "https://www.b.com/z")]
        self.assertEqual(tidy(tabs), [[1, 4], [2, 3]])

    def test_tidy_leaves_bound_stacked_and_non_web_tabs_alone(self):
        tabs = [web(1, 0, "https://a.com/1"), web(2, 1, "https://a.com/2", group="g"), web(3, 2, "https://a.com/3"),
                web(4, 3, "https://a.com/4"), web(5, 4, "chrome://startpage/"), web(6, 5, "chrome://startpage/")]
        self.assertEqual(tidy(tabs, bound=[4]), [[1, 3]])

    def test_tidy_with_nothing_to_group_is_empty(self):
        self.assertEqual(tidy([]), [])
        self.assertEqual(tidy([web(1, 0, "https://a.com/"), web(2, 1, "https://b.com/")]), [])
        self.assertEqual(tidy([web(1, 0, "https://a.com/1"), web(2, 1, "https://a.com/2")], bound=[1]), [])

    def test_tidy_follows_tab_order_not_array_order(self):
        tabs = [web(3, 2, "https://a.com/3"), web(1, 0, "https://a.com/1"), web(2, 1, "https://a.com/2")]
        self.assertEqual(tidy(tabs), [[1, 2, 3]])

    def test_tidy_leaves_vivaldi_pinned_and_split_view_tabs_alone(self):
        tiled = {**web(3, 2, "https://a.com/3"), "vivExtData": json.dumps({"tiling": {"id": "t", "layout": "row"}})}
        tabs = [web(1, 0, "https://a.com/1"), web(2, 1, "https://a.com/2", pinned=True), tiled, web(4, 3, "https://a.com/4")]
        self.assertEqual(tidy(tabs), [[1, 4]])

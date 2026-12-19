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


@unittest.skipUnless(shutil.which("node"), "node is needed to test the stacks' JavaScript")
class Stacks(unittest.TestCase):
    def test_a_stack_is_listed_where_its_newest_tab_would_be_with_its_tabs_oldest_first(self):
        tabs = [tab(1, 0), tab(2, 1, "g"), tab(3, 2), tab(4, 3, "g"), tab(5, 4)]
        self.assertEqual(layout(tabs), [5, ["g", [2, 4]], 3, 1])

    def test_a_stack_of_one_tab_is_shown_as_a_plain_tab(self):
        self.assertEqual(layout([tab(1, 0, "g"), tab(2, 1)]), [2, 1])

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

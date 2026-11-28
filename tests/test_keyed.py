import shutil
import unittest

from jsrun import run_js


def rows(keys, sigs=None):
    sigs = sigs or {}
    return [{"key": k, "sig": sigs.get(k, "1")} for k in keys]


def plan(prev, next):
    return run_js("09-keyed.js", "window.__vm.keyed.plan(prev, next)", prev=prev, next=next)


def apply(prev_keys, ops):
    keys = list(prev_keys)
    for o in ops:
        if o["op"] == "remove":
            keys.remove(o["key"])
        elif o["op"] in ("insert", "move"):
            if o["op"] == "move":
                keys.remove(o["key"])
            assert o["before"] is None or o["before"] in keys, f"anchor {o['before']} is not in {keys} when {o} runs"
            at = len(keys) if o["before"] is None else keys.index(o["before"])
            keys.insert(at, o["key"])
    return keys


def count(ops, op):
    return len([o for o in ops if o["op"] == op])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class Keyed(unittest.TestCase):
    def test_identical_lists_need_no_operation(self):
        self.assertEqual(plan(rows("abc"), rows("abc")), [])

    def test_a_row_missing_from_next_is_removed(self):
        self.assertEqual(plan(rows("abc"), rows("ac")), [{"op": "remove", "key": "b"}])

    def test_a_kept_row_with_a_new_sig_is_replaced(self):
        self.assertEqual(plan(rows("abc"), rows("abc", {"b": "2"})), [{"op": "replace", "key": "b"}])

    def test_a_new_row_is_inserted_before_the_next_row_or_at_the_end(self):
        self.assertEqual(plan(rows("ab"), rows("abx")), [{"op": "insert", "key": "x", "before": None}])
        self.assertEqual(plan(rows("ab"), rows("axb")), [{"op": "insert", "key": "x", "before": "b"}])

    def test_a_swap_is_one_move(self):
        ops = plan(rows("abc"), rows("bac"))
        self.assertEqual(len(ops), 1)
        self.assertIn(ops[0], [{"op": "move", "key": "a", "before": "c"}, {"op": "move", "key": "b", "before": "a"}])
        self.assertEqual(apply("abc", ops), list("bac"))

    def test_a_rotation_moves_only_the_row_that_jumped(self):
        self.assertEqual(plan(rows("abcd"), rows("dabc")), [{"op": "move", "key": "d", "before": "a"}])

    def test_removes_come_first_then_replaces_then_inserts_and_moves(self):
        ops = plan(rows("abcd"), rows("cxad", {"c": "2"}))
        self.assertEqual(ops[:2], [{"op": "remove", "key": "b"}, {"op": "replace", "key": "c"}])
        self.assertEqual(apply("abcd", ops), list("cxad"))
        self.assertEqual(count(ops, "insert"), 1)
        self.assertLessEqual(count(ops, "move"), 1)
        self.assertEqual(len(ops), 2 + count(ops, "insert") + count(ops, "move"))

    def test_an_empty_list_gets_every_row_inserted_in_order(self):
        self.assertEqual(plan([], rows("ab")), [{"op": "insert", "key": "a", "before": None}, {"op": "insert", "key": "b", "before": None}])

    def test_rows_added_at_the_front_anchor_on_the_first_stable_row(self):
        self.assertEqual(plan(rows("ab"), rows("xyab")), [{"op": "insert", "key": "x", "before": "a"}, {"op": "insert", "key": "y", "before": "a"}])

    def test_an_insert_anchors_on_a_stable_row_not_on_a_row_that_moves(self):
        self.assertEqual(plan(rows("abc"), rows("cxab")), [{"op": "move", "key": "c", "before": "a"}, {"op": "insert", "key": "x", "before": "a"}])

    def test_an_emptied_list_removes_every_row_in_order(self):
        self.assertEqual(plan(rows("ab"), []), [{"op": "remove", "key": "a"}, {"op": "remove", "key": "b"}])


BASE_TAB = {"id": 7, "title": "A", "url": "https://a.test/", "favIconUrl": "https://a.test/f.ico", "active": False,
            "discarded": False, "audible": False, "index": 3, "windowId": 1}
BASE_EXTRAS = {"muted": False, "tiled": False, "selected": False, "hasIcon": False}
TAB_CHANGES = {"id": 8, "title": "B", "url": "https://b.test/", "favIconUrl": "https://b.test/g.ico", "active": True,
               "discarded": True, "audible": True}


def tab_sig(tab=None, extras=None):
    return run_js("09-keyed.js", "window.__vm.keyed.tabSig(tab, extras)", tab={**BASE_TAB, **(tab or {})}, extras={**BASE_EXTRAS, **(extras or {})})


def stack_sig(name="n", any_active=False, collapsed=False, members=("a", "b")):
    return run_js("09-keyed.js", "window.__vm.keyed.stackSig(name, anyActive, collapsed, members)", name=name, anyActive=any_active, collapsed=collapsed, members=list(members))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class TabSig(unittest.TestCase):
    def test_the_same_inputs_give_the_same_string(self):
        sig = tab_sig()
        self.assertIsInstance(sig, str)
        self.assertEqual(sig, tab_sig())

    def test_each_field_that_shows_in_the_row_changes_the_string(self):
        base = tab_sig()
        for field, value in TAB_CHANGES.items():
            with self.subTest(field=field):
                self.assertNotEqual(tab_sig({field: value}), base)

    def test_each_extra_changes_the_string(self):
        base = tab_sig()
        for extra in BASE_EXTRAS:
            with self.subTest(extra=extra):
                self.assertNotEqual(tab_sig(extras={extra: True}), base)

    def test_the_index_and_the_window_do_not_change_the_string(self):
        base = tab_sig()
        self.assertEqual(tab_sig({"index": 9}), base)
        self.assertEqual(tab_sig({"windowId": 2}), base)

    def test_an_unset_active_or_discarded_is_the_same_as_false(self):
        base = tab_sig()
        for field in ("active", "discarded"):
            with self.subTest(field=field):
                tab = {k: v for k, v in BASE_TAB.items() if k != field}
                self.assertEqual(run_js("09-keyed.js", "window.__vm.keyed.tabSig(tab, extras)", tab=tab, extras=BASE_EXTRAS), base)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class StackSig(unittest.TestCase):
    def test_the_same_inputs_give_the_same_string(self):
        sig = stack_sig()
        self.assertIsInstance(sig, str)
        self.assertEqual(sig, stack_sig())

    def test_each_input_changes_the_string(self):
        base = stack_sig()
        self.assertNotEqual(stack_sig(name="m"), base)
        self.assertNotEqual(stack_sig(any_active=True), base)
        self.assertNotEqual(stack_sig(collapsed=True), base)
        self.assertNotEqual(stack_sig(members=("a", "c")), base)

    def test_member_order_matters(self):
        self.assertNotEqual(stack_sig(members=("a", "b")), stack_sig(members=("b", "a")))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class ExitOf(unittest.TestCase):
    def exit_of(self, key, closed):
        return run_js("09-keyed.js", "window.__vm.keyed.exitOf(key, closed)", key=key, closed=closed)

    def test_a_closed_tab_row_collapses(self):
        self.assertEqual(self.exit_of("t7", [7]), "collapse")

    def test_a_tab_row_that_was_not_closed_is_removed(self):
        self.assertEqual(self.exit_of("t7", [8]), "remove")
        self.assertEqual(self.exit_of("t7", []), "remove")

    def test_a_stack_row_never_collapses(self):
        self.assertEqual(self.exit_of("s7", [7]), "remove")

    def test_ids_are_not_matched_by_prefix(self):
        self.assertEqual(self.exit_of("t17", [1, 7]), "remove")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class Slides(unittest.TestCase):
    def slides(self, prev, next, closed=(), reset=False):
        return run_js("09-keyed.js", "window.__vm.keyed.slides(prev, next, closed, reset)", prev=prev, next=next, closed=list(closed), reset=reset)

    def test_the_highlight_slides_between_two_top_level_tabs(self):
        self.assertIs(self.slides({"id": 1, "topLevel": True}, {"id": 2, "topLevel": True}), True)

    def test_it_does_not_slide_when_nothing_changed_or_a_side_is_missing(self):
        self.assertIs(self.slides({"id": 1, "topLevel": True}, {"id": 1, "topLevel": True}), False)
        self.assertIs(self.slides(None, {"id": 2, "topLevel": True}), False)
        self.assertIs(self.slides({"id": 1, "topLevel": True}, None), False)

    def test_it_does_not_slide_from_or_to_a_tab_that_is_not_top_level(self):
        self.assertIs(self.slides({"id": 1, "topLevel": False}, {"id": 2, "topLevel": True}), False)
        self.assertIs(self.slides({"id": 1, "topLevel": True}, {"id": 2, "topLevel": False}), False)

    def test_it_does_not_slide_from_a_tab_that_was_closed(self):
        self.assertIs(self.slides({"id": 1, "topLevel": True}, {"id": 2, "topLevel": True}, closed=[1]), False)

    def test_it_does_not_slide_on_a_reset(self):
        self.assertIs(self.slides({"id": 1, "topLevel": True}, {"id": 2, "topLevel": True}, reset=True), False)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the keyed planner's JavaScript")
class AutoOpens(unittest.TestCase):
    def auto_opens(self, was_collapsed, reset):
        return run_js("09-keyed.js", "window.__vm.keyed.autoOpens(wasCollapsed, reset)", wasCollapsed=was_collapsed, reset=reset)

    def test_only_a_collapsed_stack_on_a_normal_render_opens(self):
        self.assertIs(self.auto_opens(True, False), True)

    def test_every_other_case_stays_as_it_is(self):
        for was_collapsed, reset in [(False, False), (True, True), (False, True)]:
            with self.subTest(was_collapsed=was_collapsed, reset=reset):
                self.assertIs(self.auto_opens(was_collapsed, reset), False)


if __name__ == "__main__":
    unittest.main()

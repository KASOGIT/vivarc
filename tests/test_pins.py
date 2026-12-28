import json
import shutil
import unittest

from jsrun import run_js


def js(expr, **data):
    return run_js("08-pins.js", expr, **data)


def tab(id, url, index=0, active=False, ext=None, status="complete"):
    return {"id": id, "url": url, "index": index, "active": active, "status": status,
            "vivExtData": json.dumps(ext) if ext is not None else ""}


def plan(tabs, pin_list):
    return js("(() => { const r = pins.plan(tabs, list); return { bound: [...r.bound].map(([p, t]) => [p, t.id]), writes: r.writes }; })()",
              tabs=tabs, list=pin_list)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Binding(unittest.TestCase):
    PIN = {"id": "p1", "url": "https://git.example.com/org/repo/actions"}

    def test_a_bound_tab_stays_on_its_pin_wherever_it_navigates(self):
        away = tab(1, "https://git.example.com/org/settings/members", ext={"vivarcPin": "p1"})
        result = plan([away], [self.PIN])
        self.assertEqual(result["bound"], [["p1", 1]])
        self.assertEqual(result["writes"], [])

    def test_a_tab_on_another_site_stays_bound_too(self):
        away = tab(1, "https://other.example.org/", ext={"vivarcPin": "p1"})
        self.assertEqual(plan([away], [self.PIN])["bound"], [["p1", 1]])

    def test_an_unbound_tab_on_the_pinned_page_gets_bound_and_is_at_home_there(self):
        result = plan([tab(1, "https://git.example.com/org/repo/actions/")], [self.PIN])
        self.assertEqual(result["bound"], [["p1", 1]])
        self.assertEqual(result["writes"], [{"tabId": 1, "patch": {
            "vivarcPin": "p1", "vivarcHome": "https://git.example.com/org/repo/actions"}}])

    def test_an_unbound_tab_on_another_page_of_the_site_gets_bound_but_is_away(self):
        """Opened from a link: the pinned page stays home, or the pin could not bring the tab back to it."""
        for url in ("https://git.example.com/org/repo/actions/runs/1", "https://git.example.com/org/repo/actions?page=2"):
            for status in ("loading", "complete"):
                with self.subTest(url=url, status=status):
                    opened = tab(1, url, status=status)
                    result = plan([opened], [self.PIN])
                    self.assertEqual(result["bound"], [["p1", 1]])
                    self.assertEqual(result["writes"], [{"tabId": 1, "patch": {
                        "vivarcPin": "p1", "vivarcHome": "https://git.example.com/org/repo/actions"}}])
                    settled = tab(1, url, ext=result["writes"][0]["patch"])
                    self.assertTrue(js("pins.away(t, pinUrl)", t=settled, pinUrl=self.PIN["url"]))
                    self.assertEqual(plan([settled], [self.PIN])["writes"], [])

    def test_a_tab_still_loading_is_bound_without_a_landing_url(self):
        result = plan([tab(1, "https://git.example.com/org/repo/actions", status="loading")], [self.PIN])
        self.assertEqual(result["writes"], [{"tabId": 1, "patch": {"vivarcPin": "p1"}}])

    def test_a_bound_tab_without_a_landing_url_gets_one_once_it_has_loaded_on_the_pinned_site(self):
        loaded = tab(1, "https://git.example.com/org/repo/actions/runs/1", ext={"vivarcPin": "p1"})
        self.assertEqual(plan([loaded], [self.PIN])["writes"], [{"tabId": 1, "patch": {
            "vivarcHome": "https://git.example.com/org/repo/actions/runs/1"}}])

    def test_a_bound_tab_that_is_still_loading_or_elsewhere_gets_no_landing_url_yet(self):
        loading = tab(1, "https://git.example.com/org/repo/actions", ext={"vivarcPin": "p1"}, status="loading")
        elsewhere = tab(2, "https://other.example.org/", ext={"vivarcPin": "p2"})
        pin_list = [self.PIN, {"id": "p2", "url": "https://git.example.com/other"}]
        self.assertEqual(plan([loading, elsewhere], pin_list)["writes"], [])

    def test_the_longest_matching_pin_wins(self):
        pin_list = [{"id": "short", "url": "https://x.example.com/a"}, {"id": "long", "url": "https://x.example.com/a/b"}]
        result = plan([tab(1, "https://x.example.com/a/b/c")], pin_list)
        self.assertEqual(result["bound"], [["long", 1]])

    def test_the_active_tab_is_preferred_when_two_tabs_match_one_pin(self):
        tabs = [tab(1, "https://git.example.com/org/repo/actions", index=0),
                tab(2, "https://git.example.com/org/repo/actions", index=1, active=True)]
        self.assertEqual(plan(tabs, [self.PIN])["bound"], [["p1", 2]])

    def test_a_second_tab_on_an_occupied_pin_is_left_alone(self):
        tabs = [tab(1, "https://elsewhere.example.com/", ext={"vivarcPin": "p1"}),
                tab(2, "https://git.example.com/org/repo/actions", index=1)]
        result = plan(tabs, [self.PIN])
        self.assertEqual(result["bound"], [["p1", 1]])
        self.assertEqual(result["writes"], [])

    def test_a_key_pointing_at_a_pin_that_is_gone_is_cleared(self):
        orphan = tab(1, "https://elsewhere.example.com/", ext={"vivarcPin": "trashed", "vivarcHome": "https://x"})
        result = plan([orphan], [self.PIN])
        self.assertEqual(result["bound"], [])
        self.assertEqual(result["writes"], [{"tabId": 1, "patch": {"vivarcPin": None, "vivarcHome": None}}])

    def test_when_two_tabs_claim_one_pin_the_first_one_keeps_it(self):
        tabs = [tab(1, "https://a.example.com/", index=0, ext={"vivarcPin": "p1"}),
                tab(2, "https://b.example.com/", index=1, active=True, ext={"vivarcPin": "p1"})]
        result = plan(tabs, [self.PIN])
        self.assertEqual(result["bound"], [["p1", 1]])
        self.assertEqual([w["tabId"] for w in result["writes"]], [2])

    def test_without_any_pins_nothing_is_cleared(self):
        result = plan([tab(1, "https://a.example.com/", ext={"vivarcPin": "p1"})], [])
        self.assertEqual(result, {"bound": [], "writes": []})

    def test_planning_again_after_the_writes_changes_nothing(self):
        first = [tab(1, "https://git.example.com/org/repo/actions")]
        writes = plan(first, [self.PIN])["writes"]
        settled = [tab(1, first[0]["url"], ext=writes[0]["patch"])]
        self.assertEqual(plan(settled, [self.PIN])["writes"], [])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class AcrossSpaces(unittest.TestCase):
    HERE = {"id": "here", "url": "https://git.example.com/org/repo/actions"}
    ELSEWHERE = {"id": "there", "url": "https://other.example.com/"}

    def plan(self, tabs):
        return js("(() => { const r = pins.plan(tabs, list, all); return { bound: [...r.bound].map(([p, t]) => [p, t.id]), writes: r.writes }; })()",
                  tabs=tabs, list=[self.HERE], all=["here", "there"])

    def test_a_tab_bound_to_a_pin_of_another_space_keeps_its_binding(self):
        result = self.plan([tab(1, "https://other.example.com/", ext={"vivarcPin": "there"})])
        self.assertEqual(result, {"bound": [], "writes": []})

    def test_a_tab_is_still_cleared_when_its_pin_is_in_no_space_at_all(self):
        result = self.plan([tab(1, "https://x.example.com/", ext={"vivarcPin": "gone"})])
        self.assertEqual(result["writes"], [{"tabId": 1, "patch": {"vivarcPin": None, "vivarcHome": None}}])

    def test_pins_of_this_space_still_bind_normally(self):
        result = self.plan([tab(1, "https://git.example.com/org/repo/actions/runs/1")])
        self.assertEqual(result["bound"], [["here", 1]])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class ExtData(unittest.TestCase):
    def test_binding_keeps_the_keys_vivaldi_stores_in_the_same_field(self):
        t = tab(1, "https://x.example.com/", ext={"workspaceId": 7, "tiling": {"id": "t"}})
        merged = json.loads(js("pins.patched(t, { vivarcPin: 'p1' })", t=t))
        self.assertEqual(merged, {"workspaceId": 7, "tiling": {"id": "t"}, "vivarcPin": "p1"})

    def test_an_undefined_patch_value_is_written_as_null_so_vivaldi_removes_the_key(self):
        # Vivaldi merges vivExtData: a key that is only left out stays on the tab.
        t = tab(1, "https://x.example.com/", ext={"workspaceId": 7, "vivarcPin": "p1"})
        merged = json.loads(js("pins.patched(t, { vivarcPin: undefined })", t=t))
        self.assertEqual(merged, {"workspaceId": 7, "vivarcPin": None})

    def test_a_null_key_reads_as_absent(self):
        t = tab(1, "https://x.example.com/", ext={"vivarcPin": None})
        self.assertIsNone(js("pins.pinOf(t) ?? null", t=t))
        self.assertFalse(js("pins.needsWrite(t, { vivarcPin: undefined })", t=t))

    def test_a_write_is_only_needed_when_something_changes(self):
        t = tab(1, "https://x.example.com/", ext={"vivarcPin": "p1"})
        self.assertFalse(js("pins.needsWrite(t, { vivarcPin: 'p1' })", t=t))
        self.assertTrue(js("pins.needsWrite(t, { vivarcPin: 'p2' })", t=t))
        self.assertFalse(js("pins.needsWrite(t, { vivarcHome: undefined })", t=t))
        self.assertTrue(js("pins.needsWrite(t, { vivarcPin: undefined })", t=t))

    def test_unreadable_data_counts_as_empty(self):
        t = {"id": 1, "url": "https://x.example.com/", "vivExtData": "not json"}
        self.assertIsNone(js("pins.pinOf(t)", t=t))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class AtHome(unittest.TestCase):
    def away(self, tab_url, pin_url, home=None):
        t = tab(1, tab_url, ext={"vivarcPin": "p", **({"vivarcHome": home} if home else {})})
        return js("pins.away(t, pinUrl)", t=t, pinUrl=pin_url)

    def test_a_tab_whose_landing_page_is_not_known_yet_is_never_away(self):
        self.assertFalse(self.away("https://www.example.org/en/redirected-while-loading", "https://www.example.org/"))

    def test_the_pinned_url_itself_is_home_even_with_a_trailing_slash_or_a_hash(self):
        self.assertFalse(self.away("https://docs.example.com/page/", "https://docs.example.com/page"))
        self.assertFalse(self.away("https://docs.example.com/page#section", "https://docs.example.com/page"))

    def test_a_site_that_redirects_off_the_root_is_home_at_its_landing_page(self):
        pin = "https://mail.example.com/"
        home = "https://mail.example.com/mail/u/0"
        self.assertFalse(self.away("https://mail.example.com/mail/u/0/#inbox/abc", pin, home))
        self.assertFalse(self.away("https://mail.example.com/mail/u/0/", pin, home))

    def test_another_page_of_the_site_is_away(self):
        self.assertTrue(self.away("https://video.example.com/watch?v=1", "https://video.example.com/", "https://video.example.com"))
        self.assertTrue(self.away("https://mail.example.com/settings", "https://mail.example.com/", "https://mail.example.com/mail/u/0"))

    def test_a_different_query_counts_as_away(self):
        self.assertTrue(self.away("https://git.example.com/org/repo/actions?query=x", "https://git.example.com/org/repo/actions",
                                  "https://git.example.com/org/repo/actions"))

    def test_another_site_is_away(self):
        self.assertTrue(self.away("https://other.example.org/", "https://docs.example.com/page", "https://docs.example.com/page"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Landing(unittest.TestCase):
    """The page to remember as home once a page opened for a pin has loaded."""
    PIN = {"id": "p", "url": "https://mail.example.com/mail"}

    def landing(self, url, again, pin="p", home=None):
        t = tab(1, url, ext={"vivarcPin": pin, **({"vivarcHome": home} if home else {})})
        return js("pins.landing(t, pin, again)", t=t, pin=self.PIN, again=again)

    def test_a_pin_just_opened_remembers_where_it_landed(self):
        self.assertEqual(self.landing("https://mail.example.com/mail/u/0/#inbox", False),
                         {"vivarcHome": "https://mail.example.com/mail/u/0"})

    def test_a_pin_just_opened_keeps_a_home_it_already_has(self):
        self.assertIsNone(self.landing("https://mail.example.com/mail/u/0/", False, home="https://mail.example.com/mail/u/1"))

    def test_going_back_to_the_pinned_page_learns_where_it_lands(self):
        self.assertEqual(self.landing("https://mail.example.com/mail/u/0/", True, home="https://mail.example.com/mail"),
                         {"vivarcHome": "https://mail.example.com/mail/u/0"})

    def test_a_pinned_page_that_redirects_to_another_part_of_its_site_is_learnt_too(self):
        self.assertEqual(self.landing("https://mail.example.com/inbox", True, home="https://mail.example.com/mail"),
                         {"vivarcHome": "https://mail.example.com/inbox"})

    def test_a_sign_in_page_on_the_way_back_is_not_home(self):
        self.assertIsNone(self.landing("https://accounts.example.com/login", True, home="https://mail.example.com/mail/u/0"))

    def test_a_link_followed_before_the_pinned_page_has_loaded_is_not_home(self):
        def followed(home):
            t = tab(1, "https://mail.example.com/mail/help", status="loading",
                    ext={"vivarcPin": "p", **({"vivarcHome": home} if home else {})})
            return [js("pins.landing(t, pin, again, true)", t=t, pin=self.PIN, again=again) for again in (False, True)]
        self.assertEqual(followed(None), [{"vivarcHome": "https://mail.example.com/mail"}] * 2)
        self.assertEqual(followed("https://mail.example.com/mail/u/0"), [None, None])

    def test_only_a_page_load_that_is_no_redirect_leaves_the_pinned_page(self):
        """Each entry: what Vivaldi says of a page load of the tab, from the pinned page's own on."""
        for loads, left in (([], False), ([[]], False), ([["server_redirect"]], False), ([[], ["client_redirect"]], False),
                            ([[], ["client_redirect", "server_redirect"]], False), ([[], []], True),
                            ([["server_redirect"], []], True), ([[], ["client_redirect"], ["from_address_bar"]], True)):
            with self.subTest(loads=loads):
                self.assertEqual(js("pins.leftPinned(loads)", loads=loads), left)

    def test_a_tab_that_belongs_to_another_pin_by_then_is_left_alone(self):
        for again in (False, True):
            self.assertIsNone(self.landing("https://mail.example.com/mail/u/0/", again, pin="other"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Folders(unittest.TestCase):
    TREE = {"id": "root", "children": [
        {"id": "a", "url": "https://a.example.com/"},
        {"id": "f1", "children": [
            {"id": "b", "url": "https://b.example.com/"},
            {"id": "f2", "children": []}]},
        {"id": "f3", "children": [{"id": "f4", "children": [{"id": "c", "url": "https://c.example.com/"}]}]}]}

    def test_every_folder_at_any_depth_is_listed_and_links_are_not(self):
        self.assertEqual(sorted(js("pins.folderIds(tree)", tree=self.TREE)), ["f1", "f2", "f3", "f4"])

    def test_the_pinned_folder_itself_is_not_one_of_its_folders(self):
        self.assertNotIn("root", js("pins.folderIds(tree)", tree=self.TREE))

    def test_nothing_pinned_means_no_folders(self):
        self.assertEqual(js("pins.folderIds(null)"), [])
        self.assertEqual(js("pins.folderIds({ id: 'root' })"), [])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class FolderList(unittest.TestCase):
    def test_folders_come_depth_first_in_sidebar_order_with_only_id_and_title(self):
        root = {"id": "P", "children": [
            {"id": "b1", "url": "https://a.test"},
            {"id": "f1", "title": "Work", "children": [
                {"id": "f2", "title": "Reading", "children": []},
                {"id": "b2", "url": "https://b.test"}]},
            {"id": "f3", "title": "Home", "children": []}]}
        self.assertEqual(js("pins.folders(root)", root=root), [
            {"id": "f1", "title": "Work"},
            {"id": "f2", "title": "Reading"},
            {"id": "f3", "title": "Home"}])

    def test_no_root_means_no_folders(self):
        self.assertEqual(js("pins.folders(null)"), [])

    def test_a_root_with_only_bookmarks_has_no_folders(self):
        root = {"id": "P", "children": [{"id": "b1", "url": "https://a.test"}]}
        self.assertEqual(js("pins.folders(root)", root=root), [])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class FolderPath(unittest.TestCase):
    ROOT = {"id": "P", "children": [
        {"id": "b1", "url": "https://a.test"},
        {"id": "f1", "title": "Work", "children": [
            {"id": "f2", "title": "Reading", "children": [
                {"id": "f4", "title": "Deep", "children": []}]}]},
        {"id": "f3", "title": "Home", "children": []}]}

    def path(self, id):
        return js("pins.folderPath(root, id)", root=self.ROOT, id=id)

    def test_a_nested_folder_gives_every_ancestor_down_to_itself(self):
        self.assertEqual(self.path("f4"), ["f1", "f2", "f4"])

    def test_a_top_level_folder_gives_only_itself(self):
        self.assertEqual(self.path("f3"), ["f3"])

    def test_a_bookmark_is_not_a_folder(self):
        self.assertEqual(self.path("b1"), [])

    def test_an_unknown_id_gives_no_path(self):
        self.assertEqual(self.path("zz"), [])

    def test_no_root_gives_no_path(self):
        self.assertEqual(js("pins.folderPath(null, 'f1')"), [])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class PinFor(unittest.TestCase):
    TAB = {"id": 7, "url": "https://b.test/page"}
    A = {"id": "p1", "url": "https://a.test/"}
    B = {"id": "p2", "url": "https://b.test/page"}

    def pick(self, leaves, bound=()):
        return js("(() => { const p = pins.pinFor(tab, leaves, new Map(bound)); return p ? p.id : null; })()",
                  tab=self.TAB, leaves=leaves, bound=[list(b) for b in bound])

    def test_a_pin_with_the_tabs_exact_url_is_picked(self):
        self.assertEqual(self.pick([self.A, self.B]), "p2")

    def test_a_pin_bound_to_the_tab_wins_over_a_url_match(self):
        self.assertEqual(self.pick([self.A, self.B], [("p1", {"id": 7})]), "p1")

    def test_a_pin_bound_to_another_tab_is_not_picked(self):
        self.assertIsNone(self.pick([self.A], [("p1", {"id": 9})]))

    def test_no_pins_means_no_pick(self):
        self.assertIsNone(self.pick([]))

    def test_only_the_exact_url_matches(self):
        self.assertIsNone(self.pick([{"id": "p2", "url": "https://b.test/page?x=1"}]))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class FavoriteClick(unittest.TestCase):
    """count is the click's place in a quick series (event.detail): 1, then 2 for a double-click. 0 comes from a script."""

    def click(self, count, is_away, began_here=True):
        return js("pins.favoriteClick(count, beganHere, isAway)", count=count, beganHere=began_here, isAway=is_away)

    def test_the_first_click_goes_to_the_favorite_at_once(self):
        for count in (0, 1):
            self.assertEqual(self.click(count, True), "go")
            self.assertEqual(self.click(count, False), "go")

    def test_a_double_click_brings_back_the_saved_page(self):
        self.assertEqual(self.click(2, True), "reset")

    def test_a_double_click_on_the_saved_page_does_nothing(self):
        self.assertIsNone(self.click(2, False))

    def test_more_clicks_do_nothing_more(self):
        for count in (3, 4):
            self.assertIsNone(self.click(count, True))
            self.assertIsNone(self.click(count, False))

    def test_a_second_click_that_began_elsewhere_is_a_first_one_here(self):
        """The first may have been on the tile's speaker, or have closed a menu over the tile."""
        self.assertEqual(self.click(2, True, began_here=False), "go")
        self.assertEqual(self.click(2, False, began_here=False), "go")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class MinusAction(unittest.TestCase):
    def action(self, has_tab, is_away, close_away=False):
        return js("pins.minusAction(hasTab, isAway, closeAway)", hasTab=has_tab, isAway=is_away, closeAway=close_away)

    def test_an_unloaded_pin_is_removed_whatever_the_setting(self):
        self.assertEqual(self.action(False, False, False), "remove")
        self.assertEqual(self.action(False, False, True), "remove")
        self.assertEqual(self.action(False, True, True), "remove")

    def test_a_tab_on_its_pinned_page_closes_whatever_the_setting(self):
        self.assertEqual(self.action(True, False, False), "close")
        self.assertEqual(self.action(True, False, True), "close")

    def test_a_navigated_away_tab_separates_by_default_and_closes_when_the_setting_is_on(self):
        self.assertEqual(self.action(True, True, False), "separate")
        self.assertEqual(self.action(True, True, True), "close")


if __name__ == "__main__":
    unittest.main()

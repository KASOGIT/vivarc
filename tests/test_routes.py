import shutil
import unittest

from jsrun import run_js


def routes(expr, **data):
    return run_js("14-routes.js", f"window.__vm.routes.{expr}", **data)


WORK = {"contains": "github.com/acme", "space": 7, "name": "Work"}
NEWS = {"contains": "news", "space": 0, "name": "Home"}
LIST = [{"id": 7, "name": "Work"}, {"id": 8, "name": "Design"}]


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class Match(unittest.TestCase):
    def test_the_first_rule_found_in_the_url_wins_ignoring_case(self):
        rules = [WORK, NEWS, {"contains": "acme", "space": 8, "name": "Design"}]
        self.assertEqual(routes("match(rules, url)", rules=rules, url="https://GitHub.com/ACME/repo"), WORK)

    def test_no_rule_found_gives_null(self):
        self.assertIsNone(routes("match(rules, url)", rules=[WORK], url="https://github.com/other"))
        self.assertIsNone(routes("match(rules, url)", rules=[], url="https://github.com/acme"))

    def test_an_empty_rule_never_matches(self):
        self.assertIsNone(routes("match(rules, url)", rules=[{"contains": "  ", "space": 7, "name": "Work"}], url="https://x.example/"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class Target(unittest.TestCase):
    def target(self, rule):
        return routes("target(rule, list, 'Home')", rule=rule, list=LIST)

    def test_the_rule_space_while_it_exists(self):
        self.assertEqual(self.target(WORK), 7)
        self.assertEqual(self.target(NEWS), 0)

    def test_a_deleted_space_falls_back_to_the_name(self):
        self.assertEqual(self.target({"contains": "x", "space": 99, "name": " design "}), 8)
        self.assertEqual(self.target({"contains": "x", "space": None, "name": "work"}), 7)
        self.assertEqual(self.target({"contains": "x", "space": None, "name": "HOME"}), 0)

    def test_no_space_and_no_name_match_gives_null(self):
        self.assertIsNone(self.target({"contains": "x", "space": 99, "name": "Gone"}))
        self.assertIsNone(self.target({"contains": "x", "space": None, "name": ""}))


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class Edit(unittest.TestCase):
    def test_add_appends_a_new_site(self):
        self.assertEqual(routes("add(rules, rule)", rules=[WORK], rule=NEWS), [WORK, NEWS])

    def test_add_replaces_the_rule_with_the_same_text_in_place(self):
        moved = {"contains": " GitHub.com/acme ", "space": 8, "name": "Design"}
        self.assertEqual(routes("add(rules, rule)", rules=[WORK, NEWS], rule=moved), [moved, NEWS])

    def test_remove_drops_only_that_rule(self):
        self.assertEqual(routes("remove(rules, 'GITHUB.com/acme')", rules=[WORK, NEWS]), [NEWS])
        self.assertEqual(routes("remove(rules, 'nothing')", rules=[WORK]), [WORK])

    def test_merge_adds_arc_rules_by_name_and_skips_duplicates_and_empty_ones(self):
        arc = [{"contains": "figma.com", "space": "Design"}, {"contains": "github.com/ACME", "space": "Other"},
               {"contains": "", "space": "Work"}, {"contains": "figma.com", "space": "Work"}]
        self.assertEqual(routes("merge(rules, arc)", rules=[WORK], arc=arc), {
            "rules": [WORK, {"contains": "figma.com", "space": None, "name": "Design"}], "added": 1})

    def test_merge_into_no_rules(self):
        self.assertEqual(routes("merge(null, [])"), {"rules": [], "added": 0})


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class External(unittest.TestCase):
    def external(self, tab, focused=False):
        return routes("external(tab, focused, 3)", tab=tab, focused=focused)

    def test_an_active_tab_with_no_opener_while_the_window_is_not_focused(self):
        self.assertTrue(self.external({"id": 1, "windowId": 3, "active": True}))

    def test_not_when_focused_opened_from_a_tab_or_in_another_window(self):
        self.assertFalse(self.external({"id": 1, "windowId": 3, "active": True}, focused=True))
        self.assertFalse(self.external({"id": 1, "windowId": 3, "active": True, "openerTabId": 9}))
        self.assertFalse(self.external({"id": 1, "windowId": 4, "active": True}))

    def test_not_a_background_tab_as_an_extension_opens_them(self):
        # A link from another app always opens active; an extension (Claude in Chrome) can open tabs in the background.
        self.assertFalse(self.external({"id": 1, "windowId": 3, "active": False}))


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class SiteOf(unittest.TestCase):
    def test_the_host_of_a_web_page_without_www(self):
        self.assertEqual(routes("siteOf('https://www.GitHub.com/acme?x=1')"), "github.com")
        self.assertEqual(routes("siteOf('http://docs.example.org:8080/a')"), "docs.example.org")

    def test_no_site_for_other_pages(self):
        for url in ["chrome://settings", "vivaldi://startpage", "file:///tmp/a.html", "", "not a url"]:
            self.assertIsNone(routes("siteOf(url)", url=url), url)


# A fake profile store and the sidebar's space names, set before the stored side is used.
STORED = """(async () => {
  let saved = start;
  window.__vm.store = { get: async (k, fb) => (k === "routes" ? saved ?? fb : fb),
    update: async (k, fn, fb) => { if (k === "routes") saved = fn(saved ?? fb); } };
  window.__vm.activeSpace = 8;
  window.__vm.workspaceList = [{ id: 7, name: "Work" }, { id: 8, name: "Design" }];
  window.__vm.spaceName = (id) => (id === 0 ? "Home" : (window.__vm.workspaceList.find((w) => w.id === id) || {}).name);
  const r = window.__vm.routes;
  const added = await r.addHere({ id: 1, url: "https://www.figma.com/file/x" });
  const listed = await r.list();
  await r.removeRule(listed[0]);
  return { added, listed, after: saved };
})()"""


@unittest.skipUnless(shutil.which("node"), "node is needed to test link routing")
class Stored(unittest.TestCase):
    def test_add_here_saves_the_site_for_the_space_on_screen_and_list_names_each_space(self):
        gone = {"contains": "old.example", "space": 99, "name": "Gone"}
        out = run_js("14-routes.js", STORED, _vm={"store": {}}, start=[WORK, gone])
        self.assertEqual(out["added"], {"contains": "figma.com", "name": "Design"})
        self.assertEqual(out["listed"], [
            {**WORK, "spaceName": "Work"}, {**gone, "spaceName": "Gone (missing)"},
            {"contains": "figma.com", "space": 8, "name": "Design", "spaceName": "Design"}])
        self.assertEqual(out["after"], [gone, {"contains": "figma.com", "space": 8, "name": "Design"}])


if __name__ == "__main__":
    unittest.main()

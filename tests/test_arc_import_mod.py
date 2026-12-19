import os
import shutil
import unittest

from jsrun import JS_DIR, run_js


def plan(tree, titles):
    seed = {"version": 1, "spaces": [{"title": t, "favorites": [], "pinned": [], "unpinned": []} for t in titles]}
    out = run_js("13-arc-import.js", "window.__vm.arcImport.plan(tree, seed)", tree=tree, seed=seed)
    return out["parentId"], [s["title"] for s in out["spaces"]]


def folder(id, title, children=(), **extra):
    return {"id": id, "title": title, "children": list(children), **extra}


def space(id, title):
    return folder(id, title, [folder(id + "p", "Pinned")])


def tree(bar=(), other=(), trash=()):
    return [folder("0", "", [folder("1", "Bookmarks Bar", bar), folder("2", "Other Bookmarks", other),
                             folder("9", "Trash", trash, trash=True)])]


# A fake chrome.bookmarks that records each create; a create of a url containing "refused" rejects.
RUN = """(async () => {
  const made = [], removed = [];
  let next = 100;
  globalThis.chrome = { bookmarks: {
    getTree: async () => tree,
    create: async (b) => { if ((b.url || "").includes("refused")) throw new Error("refused"); const id = String(next++); made.push([id, b.parentId, b.title, b.url || null]); return { id }; },
    removeTree: async (id) => { removed.push(id); },
  } };
  let rules = typeof existing === "undefined" ? [] : existing;
  window.__vm.store = { update: async (key, fn, fallback) => { if (key === "routes") rules = fn(rules ?? fallback); } };
  window.__vmArcImport = seed;
  const result = await window.__vm.arcImport.run();
  return { result, made, removed, rules };
})()"""


def run(tree, spaces, routes=(), existing=()):
    source = open(os.path.join(JS_DIR, "14-routes.js"), encoding="utf8").read()
    return run_js("13-arc-import.js", "(vm.runInThisContext(source), " + RUN + ")", _vm={"store": {}}, tree=tree, source=source,
                  existing=list(existing), seed={"version": 1, "spaces": spaces, "routes": list(routes)})


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Arc import's JavaScript")
class Run(unittest.TestCase):
    def test_creates_the_space_folder_with_pinned_last_and_nested_folders(self):
        home = {"title": "Home", "favorites": [{"title": "Mail", "url": "https://mail.example/"}],
                "pinned": [{"title": "Split: A + B", "children": [{"title": "A", "url": "https://a.example/"}]}],
                "unpinned": [{"title": "C", "url": "https://c.example/"}]}
        out = run(tree(bar=[space("10", "Vivaldi")]), [home])
        self.assertEqual(out["result"], {"spaces": 1, "failed": 0, "routes": 0})
        self.assertEqual(out["made"], [
            ["100", "1", "Arc - Home", None],
            ["101", "100", "Favorites", None], ["102", "101", "Mail", "https://mail.example/"],
            ["103", "100", "Unpinned (today)", None], ["104", "103", "C", "https://c.example/"],
            ["105", "100", "Pinned", None], ["106", "105", "Split: A + B", None], ["107", "106", "A", "https://a.example/"],
        ])

    def test_a_space_that_fails_halfway_is_removed_and_the_next_one_still_comes_in(self):
        bad = {"title": "Bad", "favorites": [], "pinned": [{"title": "X", "url": "https://refused.example/"}], "unpinned": []}
        good = {"title": "Good", "favorites": [], "pinned": [], "unpinned": []}
        out = run(tree(bar=[space("10", "Vivaldi")]), [bad, good])
        self.assertEqual(out["result"], {"spaces": 1, "failed": 1, "routes": 0})
        self.assertEqual(out["removed"], ["100"])
        self.assertIn(["104", "1", "Arc - Good", None], out["made"])


    def test_arc_link_rules_are_added_to_the_profile_rules_once(self):
        mine = {"contains": "github.com", "space": 7, "name": "Work"}
        routes = [{"contains": "GitHub.com", "space": "Home"}, {"contains": "figma.com", "space": "Design"}]
        out = run(tree(bar=[space("10", "Arc - Home")]), [{"title": "Home", "favorites": [], "pinned": [], "unpinned": []}],
                  routes=routes, existing=[mine])
        self.assertEqual(out["result"], {"spaces": 0, "failed": 0, "routes": 1})
        self.assertEqual(out["rules"], [mine, {"contains": "figma.com", "space": None, "name": "Design"}])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Arc import's JavaScript")
class Plan(unittest.TestCase):
    def test_a_space_not_imported_yet_goes_next_to_the_existing_spaces(self):
        self.assertEqual(plan(tree(bar=[space("10", "Vivaldi")]), ["Home"]), ("1", ["Home"]))

    def test_the_spaces_parent_is_the_one_of_the_last_space_folder(self):
        self.assertEqual(plan(tree(bar=[space("10", "Vivaldi")], other=[space("20", "Arc - Work")]), ["Home"]), ("2", ["Home"]))

    def test_with_no_space_folder_it_goes_into_the_bookmarks_bar(self):
        self.assertEqual(plan(tree(), ["Home"]), ("1", ["Home"]))

    def test_an_already_imported_space_is_skipped(self):
        self.assertEqual(plan(tree(bar=[space("10", "Vivaldi"), space("11", "Arc - Home")]), ["Home", "Work"]), ("1", ["Work"]))

    def test_an_arc_folder_without_pinned_still_counts_as_imported(self):
        self.assertEqual(plan(tree(other=[folder("20", "Imported", [folder("21", "Arc - Home")])]), ["Home"])[1], [])

    def test_an_arc_folder_in_the_trash_is_imported_again(self):
        self.assertEqual(plan(tree(bar=[space("10", "Vivaldi")], trash=[space("90", "Arc - Home")]), ["Home"]), ("1", ["Home"]))

    def test_a_pinned_list_inside_a_space_does_not_move_the_parent(self):
        nested = folder("11", "Arc - Home", [folder("11p", "Pinned", [folder("12", "Work", [folder("12p", "Pinned")])])])
        self.assertEqual(plan(tree(bar=[space("10", "Vivaldi"), nested]), ["Home", "Next"]), ("1", ["Next"]))

    def test_nothing_left_to_import(self):
        self.assertEqual(plan(tree(bar=[space("11", "Arc - Home")]), ["Home"])[1], [])

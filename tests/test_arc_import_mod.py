import shutil
import unittest

from jsrun import run_js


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

    def test_nothing_left_to_import(self):
        self.assertEqual(plan(tree(bar=[space("11", "Arc - Home")]), ["Home"])[1], [])

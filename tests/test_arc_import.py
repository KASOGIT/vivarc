import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import arc_import  # noqa: E402


def tab(item_id, url, title):
    return {"id": item_id, "title": title, "data": {"tab": {"savedURL": url, "savedTitle": title}}, "childrenIds": []}


SIDEBAR = {"sidebar": {"containers": [{}, {
    "items": [
        {"id": "pinned", "data": {"list": {}}, "childrenIds": ["f1", "t1"]},
        {"id": "unpinned", "data": {"list": {}}, "childrenIds": ["t3"]},
        {"id": "fav", "data": {"list": {}}, "childrenIds": ["t4"]},
        {"id": "f1", "title": "Work", "data": {"list": {}}, "childrenIds": ["t2"]},
        tab("t1", "https://a.example/x", "A & B"),
        tab("t2", "https://b.example/", "B"),
        tab("t3", "https://c.example/", "C"),
        tab("t4", "https://mail.example/", "Mail"),
    ],
    "spaces": [{"title": "Home", "profile": "p1", "newContainerIDs": ["pinned", "unpinned"]}],
    "topAppsContainerIDs": ["p1", "fav"],
}]}}


def link(title, url):
    return {"title": title, "url": url}


def space_of(sidebar, title):
    return next(s for s in arc_import.seed(sidebar)["spaces"] if s["title"] == title)


class ProfileMarkers(unittest.TestCase):
    def test_accepts_dict_profile_markers_like_arcs_default_profile(self):
        sidebar = {"sidebar": {"containers": [{"spaces": [{"title": "S", "profile": {"default": True},
                                                          "newContainerIDs": ["p", "u"]}],
                                               "items": [{"id": "p", "data": {"list": {}}, "childrenIds": []},
                                                         {"id": "u", "data": {"list": {}}, "childrenIds": []},
                                                         {"id": "f", "data": {"list": {}}, "childrenIds": ["t"]},
                                                         tab("t", "https://x.example/", "X")],
                                               "topAppsContainerIDs": [{"default": True}, "f"]}]}}
        self.assertEqual(space_of(sidebar, "S")["favorites"], [link("X", "https://x.example/")])


class ContainerMarkers(unittest.TestCase):
    """Arc tags each container id with the marker before it, and can list the unpinned one first."""
    def setUp(self):
        sidebar = {"sidebar": {"containers": [{}, {
            "items": [
                {"id": "U", "data": {"list": {}}, "childrenIds": ["today"]},
                {"id": "P", "data": {"list": {}}, "childrenIds": ["kept"]},
                tab("today", "https://today.example/", "Today"),
                tab("kept", "https://kept.example/", "Kept"),
            ],
            "spaces": [{"title": "S", "profile": "p1",
                        "newContainerIDs": [{"unpinned": {"_0": {"shared": {}}}}, "U", {"pinned": {}}, "P"]}],
            "topAppsContainerIDs": [],
        }]}}
        self.space = space_of(sidebar, "S")

    def test_the_pinned_marker_picks_the_pinned_folder_even_when_unpinned_comes_first(self):
        self.assertEqual(self.space["pinned"], [link("Kept", "https://kept.example/")])

    def test_the_unpinned_marker_picks_the_unpinned_folder(self):
        self.assertEqual(self.space["unpinned"], [link("Today", "https://today.example/")])

    def test_the_pinned_marker_first_is_read_the_same_way(self):
        ids = [{"pinned": {}}, "P", {"unpinned": {"_0": {"shared": {}}}}, "U"]
        self.assertEqual(arc_import.containers(ids), {"pinned": "P", "unpinned": "U"})

    def test_a_single_marker_gives_the_other_role_to_the_other_id(self):
        self.assertEqual(arc_import.containers([{"unpinned": {}}, "U", "P"]), {"pinned": "P", "unpinned": "U"})
        self.assertEqual(arc_import.containers(["U", {"pinned": {}}, "P"]), {"pinned": "P", "unpinned": "U"})


class Seed(unittest.TestCase):
    def test_a_space_has_its_favorites_pinned_tree_and_unpinned_links(self):
        self.assertEqual(arc_import.seed(SIDEBAR), {"version": 1, "routes": [], "spaces": [{
            "title": "Home",
            "favorites": [link("Mail", "https://mail.example/")],
            "pinned": [{"title": "Work", "children": [link("B", "https://b.example/")]}, link("A & B", "https://a.example/x")],
            "unpinned": [link("C", "https://c.example/")],
        }]})

    def test_a_split_view_becomes_one_subfolder_holding_its_links(self):
        sidebar = json.loads(json.dumps(SIDEBAR))
        items = sidebar["sidebar"]["containers"][1]["items"]
        items[0]["childrenIds"] = ["split"]
        items.append({"id": "split", "data": {"splitView": {"layoutOrientation": "horizontal"}}, "childrenIds": ["t1", "t2"]})
        self.assertEqual(space_of(sidebar, "Home")["pinned"], [
            {"title": "Split: A & B + B", "children": [link("A & B", "https://a.example/x"), link("B", "https://b.example/")]}])

    def test_two_spaces_with_one_name_stay_two_spaces(self):
        sidebar = json.loads(json.dumps(SIDEBAR))
        spaces = sidebar["sidebar"]["containers"][1]["spaces"]
        spaces.append(dict(spaces[0]))
        self.assertEqual([s["title"] for s in arc_import.seed(sidebar)["spaces"]], ["Home", "Home (2)"])

    def test_a_tab_without_a_saved_url_is_left_out(self):
        sidebar = json.loads(json.dumps(SIDEBAR))
        sidebar["sidebar"]["containers"][1]["items"][6]["data"]["tab"]["savedURL"] = ""
        self.assertEqual(space_of(sidebar, "Home")["unpinned"], [])

    def test_origin_strips_the_path(self):
        self.assertEqual(arc_import.origin("https://a.example/x?y=1"), "https://a.example")
        self.assertEqual(arc_import.origin("not a url"), "")


class Run(unittest.TestCase):
    def test_writes_the_seed_for_the_mod_and_the_icons_and_no_html(self):
        with tempfile.TemporaryDirectory() as arc, tempfile.TemporaryDirectory() as home:
            with open(os.path.join(arc, "StorableSidebar.json"), "w", encoding="utf8") as f:
                json.dump(SIDEBAR, f)
            arc_import.run(arc, home)
            with open(os.path.join(home, "arc-import.js"), encoding="utf8") as f:
                text = f.read()
            self.assertTrue(text.startswith("window.__vmArcImport = "))
            self.assertEqual(json.loads(text[len("window.__vmArcImport = "):].rstrip(";\n")), {"version": 1, "routes": [], "spaces": [{
                "title": "Home",
                "favorites": [link("Mail", "https://mail.example/")],
                "pinned": [{"title": "Work", "children": [link("B", "https://b.example/")]}, link("A & B", "https://a.example/x")],
                "unpinned": [link("C", "https://c.example/")],
            }]})
            self.assertTrue(os.path.exists(os.path.join(home, "icons.js")))
            self.assertFalse(os.path.exists(os.path.join(home, "import")))


def themed(color=None, noise=0):
    space = {"title": "Home", "profile": "p1", "newContainerIDs": ["pinned", "unpinned"]}
    if color:
        r, g, b = color
        space["customInfo"] = {"windowTheme": {"background": {"single": {"_0": {"style": {"color": {"_0": {
            "blendedSingleColor": {"_0": {"color": {"red": r, "green": g, "blue": b, "alpha": 1, "colorSpace": "extendedSRGB"},
                                          "modifiers": {"noiseFactor": noise, "intensityFactor": 0.5, "overlay": "grain"}}}}}}}}}}}
    sidebar = json.loads(json.dumps(SIDEBAR))
    sidebar["sidebar"]["containers"][1]["spaces"] = [space]
    return arc_import.seed(sidebar)["spaces"][0]


class Themes(unittest.TestCase):
    def test_the_space_colour_becomes_a_vivarc_theme(self):
        self.assertEqual(themed((0.2, 0.4, 0.6))["theme"], {"on": True, "hue": 210, "sat": 50, "light": 40, "grain": 0})

    def test_light_is_kept_inside_the_editor_range_and_grain_follows_the_noise(self):
        self.assertEqual(themed((1, 1, 1), noise=1)["theme"], {"on": True, "hue": 0, "sat": 0, "light": 90, "grain": 100})
        self.assertEqual(themed((0, 0, 0))["theme"]["light"], 10)

    def test_a_space_without_a_colour_has_no_theme(self):
        self.assertNotIn("theme", themed())

    def test_extended_srgb_values_outside_0_to_1_are_clamped(self):
        self.assertEqual(themed((1.2, -0.1, 0.0))["theme"], themed((1, 0, 0))["theme"])

    def test_a_hue_that_rounds_to_360_is_0(self):
        self.assertEqual(themed((1, 0, 0.001))["theme"]["hue"], 0)

    def test_a_malformed_colour_gives_no_theme_and_does_not_stop_the_import(self):
        space = themed((0.2, 0.4, 0.6))
        sidebar = json.loads(json.dumps(SIDEBAR))
        sidebar["sidebar"]["containers"][1]["spaces"] = [{"title": "Home", "profile": "p1", "newContainerIDs": ["pinned", "unpinned"],
            "customInfo": {"windowTheme": {"background": {"single": {"_0": {"style": {"color": {"_0": {
                "blendedSingleColor": {"_0": {"color": {"red": 0.2, "green": 0.4, "blue": 0.6}, "modifiers": None}}}}}}}}}}}]
        self.assertNotIn("theme", arc_import.seed(sidebar)["spaces"][0])
        self.assertEqual(space["theme"]["hue"], 210)


def routing(*rules, default="mostRecent"):
    return {"version": 1, "defaultDestination": {"space": {"_0": {default: {}}}}, "rules": list(rules)}


def rule(text, space=None, kind="contains"):
    destination = {"space": {"_0": {"space": {"_0": space}}}} if space else {"space": {"_0": {"mostRecent": {}}}}
    return {"id": "r", "destination": destination,
            "sourceComponents": [{"id": "c", "componentType": {"urlMatch": {"_0": {kind: {}}, "_1": text}}}]}


TWO_HOMES = {"sidebar": {"containers": [{}, {
    "spaces": ["A", {"id": "A", "title": "Home", "profile": "p1", "newContainerIDs": ["pinned", "unpinned"]},
               "B", {"id": "B", "title": "Home", "profile": "p1", "newContainerIDs": ["pinned", "unpinned"]}],
    "items": SIDEBAR["sidebar"]["containers"][1]["items"],
    "topAppsContainerIDs": [],
}]}}


class Routes(unittest.TestCase):
    def test_contains_rules_point_to_the_space_title_of_the_seed(self):
        out = arc_import.seed(TWO_HOMES, routing(rule("github.com/acme", "A"), rule("figma.com", "B")))
        self.assertEqual(out["routes"], [{"contains": "github.com/acme", "space": "Home"}, {"contains": "figma.com", "space": "Home (2)"}])

    def test_most_recent_unknown_spaces_other_kinds_and_empty_text_are_skipped(self):
        out = arc_import.seed(TWO_HOMES, routing(rule("a.com"), rule("b.com", "Z"), rule("c.com", "A", kind="exact"),
                                                 rule("", "A"), rule("d.com", "A")))
        self.assertEqual(out["routes"], [{"contains": "d.com", "space": "Home"}])

    def test_a_rule_with_a_second_condition_is_skipped_rather_than_widened(self):
        from_slack = rule("zoom.us", "A")
        from_slack["sourceComponents"].append({"id": "s", "componentType": {"sourceApp": {"_0": "com.tinyspeck.slackmacgap"}}})
        two_texts = rule("acme", "A")
        two_texts["sourceComponents"].append(rule("github.com", "A")["sourceComponents"][0])
        out = arc_import.seed(TWO_HOMES, routing(from_slack, two_texts, rule("d.com", "A")))
        self.assertEqual(out["routes"], [{"contains": "d.com", "space": "Home"}])

    def test_malformed_rules_are_skipped(self):
        no_components, junk_component = rule("a.com", "A"), rule("b.com", "A")
        no_components["sourceComponents"] = None
        junk_component["sourceComponents"] = ["x"]
        out = arc_import.seed(TWO_HOMES, {"rules": [no_components, junk_component, "y", rule("d.com", "A")]})
        self.assertEqual(out["routes"], [{"contains": "d.com", "space": "Home"}])
        self.assertEqual(arc_import.seed(TWO_HOMES, ["not", "a", "dict"])["routes"], [])

    def test_an_unreadable_routing_file_still_imports_the_spaces(self):
        with tempfile.TemporaryDirectory() as arc, tempfile.TemporaryDirectory() as home:
            with open(os.path.join(arc, "StorableSidebar.json"), "w", encoding="utf8") as f:
                json.dump(TWO_HOMES, f)
            with open(os.path.join(arc, "StorableLinkRouting.json"), "w", encoding="utf8") as f:
                f.write("{not json")
            arc_import.run(arc, home)
            with open(os.path.join(home, "arc-import.js"), encoding="utf8") as f:
                data = json.loads(f.read()[len("window.__vmArcImport = "):].rstrip(";\n"))
            self.assertEqual(([s["title"] for s in data["spaces"]], data["routes"]), (["Home", "Home (2)"], []))

    def test_no_routing_file_gives_no_routes(self):
        self.assertEqual(arc_import.seed(TWO_HOMES)["routes"], [])

    def test_run_reads_the_routing_file_next_to_the_sidebar(self):
        with tempfile.TemporaryDirectory() as arc, tempfile.TemporaryDirectory() as home:
            with open(os.path.join(arc, "StorableSidebar.json"), "w", encoding="utf8") as f:
                json.dump(TWO_HOMES, f)
            with open(os.path.join(arc, "StorableLinkRouting.json"), "w", encoding="utf8") as f:
                json.dump(routing(rule("github.com", "B")), f)
            arc_import.run(arc, home)
            with open(os.path.join(home, "arc-import.js"), encoding="utf8") as f:
                text = f.read()
            self.assertEqual(json.loads(text[len("window.__vmArcImport = "):].rstrip(";\n"))["routes"], [{"contains": "github.com", "space": "Home (2)"}])


if __name__ == "__main__":
    unittest.main()

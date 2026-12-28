import json
import shutil
import unittest

from jsrun import run_js


def looks(expr, **data):
    return run_js("09-looks.js", f"(({{ put, fromField, COLORS, ICONS }}) => {expr})(window.__vm.looks)", **data)


def put(saved, id, change):
    return looks("[...put(new Map(saved), id, change)]", saved=saved, id=id, change=change)


# The color and icon of a group, by the id of its folder or stack.
@unittest.skipUnless(shutil.which("node"), "node is needed to test the groups' JavaScript")
class Looks(unittest.TestCase):
    def test_a_color_then_an_icon_are_both_kept(self):
        saved = put([], "7", {"color": "color2"})
        self.assertEqual(saved, [["7", {"color": "color2"}]])
        self.assertEqual(put(saved, "7", {"icon": "star"}), [["7", {"color": "color2", "icon": "star"}]])

    def test_an_empty_value_takes_the_color_or_the_icon_away(self):
        saved = [["7", {"color": "color2", "icon": "star"}]]
        self.assertEqual(put(saved, "7", {"color": ""}), [["7", {"icon": "star"}]])
        self.assertEqual(put(saved, "7", {"icon": ""}), [["7", {"color": "color2"}]])

    def test_a_group_with_neither_is_forgotten(self):
        self.assertEqual(put([["7", {"color": "color2"}], ["8", {"icon": "star"}]], "7", {"color": ""}), [["8", {"icon": "star"}]])
        self.assertEqual(put([], "7", {}), [])

    def test_the_groups_changed_last_are_kept_up_to_five_hundred(self):
        full = [[str(n), {"color": "color1"}] for n in range(500)]
        after = put(full, "new", {"icon": "star"})
        self.assertEqual((len(after), after[0][0], after[-1][0]), (500, "1", "new"))
        again = put(full, "0", {"icon": "star"})
        self.assertEqual((len(again), again[0][0], again[-1]), (500, "1", ["0", {"color": "color1", "icon": "star"}]))

    def test_the_saved_map_is_not_changed(self):
        self.assertEqual(looks("{ const m = new Map(); put(m, '7', { color: 'color2' }); return m.size; }"), 0)

    # Vivaldi's keys, in the order and with the meaning of its own Color menu.
    def test_the_colors_are_the_nine_of_vivaldi_s_stacks(self):
        self.assertEqual(looks("COLORS"), [["color1", "Gray"], ["color2", "Blue"], ["color3", "Red"], ["color4", "Yellow"],
                                           ["color5", "Green"], ["color6", "Pink"], ["color7", "Purple"], ["color8", "Cyan"], ["color9", "Orange"]])

    def test_every_icon_is_a_drawing(self):
        icons = looks("ICONS")
        self.assertGreaterEqual(len(icons), 24)
        for name, svg in icons.items():
            self.assertRegex(name, r"^[a-z]+$")
            self.assertRegex(svg, r"^<svg .*</svg>$", name)

    def test_an_emoji_in_the_field_is_taken_at_once_other_text_waits_for_enter(self):
        for text, taken in (("🎯", "🎯"), (" 👩‍💻 ", "👩‍💻"), ("🇫🇷", "🇫🇷"), ("👍🏽", "👍🏽"), ("❤️", "❤️"), ("1️⃣", "1️⃣"), ("#️⃣", "#️⃣"), ("", ""), ("a", ""), ("1", ""), ("work 🎯", "")):
            with self.subTest(text=text):
                self.assertEqual(looks("fromField(text)", text=text), taken)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the stacks' JavaScript")
class StackColor(unittest.TestCase):
    def color(self, *exts):
        tabs = [{"id": n, "vivExtData": ext if isinstance(ext, str) else json.dumps(ext)} for n, ext in enumerate(exts)]
        return run_js("09-stacks.js", "window.__vm.stacks.colorOf(tabs)", tabs=tabs)

    def test_a_stack_has_the_color_vivaldi_keeps_on_its_tabs(self):
        self.assertEqual(self.color({"group": "g", "groupColor": "color3"}, {"group": "g", "groupColor": "color3"}), "color3")

    def test_a_tab_without_it_or_with_unreadable_data_is_passed_over(self):
        self.assertEqual(self.color({"group": "g"}, "{", {"group": "g", "groupColor": "color3"}), "color3")

    def test_no_color(self):
        self.assertEqual(self.color({"group": "g", "groupColor": ""}, {"group": "g"}), "")
        self.assertEqual(self.color(), "")


if __name__ == "__main__":
    unittest.main()

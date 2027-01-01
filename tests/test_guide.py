import os
import re
import unittest

ROOT = os.path.join(os.path.dirname(__file__), "..")
GUIDE = os.path.join(ROOT, "src", "start", "index.html")
COMMAND_BAR = os.path.join(ROOT, "src", "js", "20-command-bar.js")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def seed_keywords():
    source = read(COMMAND_BAR)
    block = re.search(r"const SEED = \[(.*?)\]\.map\(", source, re.S)
    assert block, "SEED array not found in 20-command-bar.js"
    return set(re.findall(r'\[\s*"([^"]+)"\s*,\s*"[^"]*"\s*,\s*"https?://', block.group(1)))


class SearchShortcuts(unittest.TestCase):
    def test_guide_lists_exactly_the_command_bar_search_keywords(self):
        expected = seed_keywords()
        self.assertTrue(expected, "no keyword parsed from SEED")
        shown = set(re.findall(r'data-keyword="([^"]+)"', read(GUIDE)))
        self.assertEqual(
            shown, expected,
            "guide search shortcuts drifted from SEED: missing from the guide %s, not in SEED %s"
            % (sorted(expected - shown), sorted(shown - expected)))


class EmbeddedFont(unittest.TestCase):
    def setUp(self):
        self.html = read(GUIDE)

    def test_font_face_embeds_bricolage_grotesque_as_woff2_data_url(self):
        rules = re.findall(r"@font-face\s*\{[^}]*\}", self.html)
        self.assertTrue(any(
            "Bricolage Grotesque" in rule and re.search(r"url\(\s*[\"']?data:font/woff2;base64,", rule)
            for rule in rules), "no @font-face rule embeds Bricolage Grotesque as a woff2 data URL")

    def test_page_carries_the_font_license_and_copyright(self):
        self.assertIn("SIL Open Font License", self.html)
        self.assertIn("Copyright 2022 The Bricolage Grotesque Project Authors", self.html)
        self.assertTrue(
            "PERMISSION & CONDITIONS" in self.html or "PERMISSION &amp; CONDITIONS" in self.html,
            "the OFL license body (PERMISSION & CONDITIONS) is missing")


REMOTE = re.compile(r"^\s*[\"']?\s*(?:https?:)?//", re.I)
ATTR_VALUE = r"""\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))"""


def remote_refs(html):
    refs = []
    for m in re.finditer(r"\bsrc" + ATTR_VALUE, html, re.I):
        refs.append(next(g for g in m.groups() if g is not None))
    for tag in re.findall(r"<link\b[^>]*>", html, re.I):
        for m in re.finditer(r"\bhref" + ATTR_VALUE, tag, re.I):
            refs.append(next(g for g in m.groups() if g is not None))
    refs += re.findall(r"url\(\s*([^)]*)\)", html, re.I)
    refs += re.findall(r"@import\s+(?:url\(\s*)?([^;)]*)", html, re.I)
    return [r for r in refs if REMOTE.match(r)]


class SelfContained(unittest.TestCase):
    def test_no_network_request_from_src_link_css_url_or_import(self):
        self.assertEqual(remote_refs(read(GUIDE)), [])


class Size(unittest.TestCase):
    def test_guide_stays_under_150_kib(self):
        self.assertLess(os.path.getsize(GUIDE), 150 * 1024)


def strip_scripts(html):
    return re.sub(r"<script\b.*?</script>", "", html, flags=re.S | re.I)


def scripts(html):
    return "".join(re.findall(r"<script\b.*?</script>", html, flags=re.S | re.I))


class WindowsRewrite(unittest.TestCase):
    def setUp(self):
        self.html = read(GUIDE)

    def test_page_keeps_data_win_chords(self):
        chords = re.findall(r'data-win="([^"]+)"', strip_scripts(self.html))
        self.assertTrue(chords, "no element outside <script> carries a non-empty data-win chord")

    def test_every_chord_that_linux_changes_carries_its_linux_keys(self):
        html = strip_scripts(self.html)
        for tag in re.findall(r'<span data-win="Ctrl Alt Shift"[^>]*>', html):  # the profile keys
            self.assertIn('data-linux="Alt Shift"', tag)
        row = re.search(r"<tr>(?:(?!</tr>).)*Previous or next space.*?</tr>", html, re.S).group(0)
        self.assertIn('data-linux="Alt Shift"', row)
        row = re.search(r"<tr>(?:(?!</tr>).)*Previous or next open profile.*?</tr>", html, re.S).group(0)
        self.assertRegex(row, r'data-linux="\u2191".*data-linux="\u2193"')

    def test_page_keeps_the_windows_import_arc_command(self):
        self.assertIn("<code>./vivarc.py import-arc</code>", strip_scripts(self.html),
                      "the macOS import-arc <code> element the Windows script swaps is missing")
        self.assertIn("python vivarc.py import-arc", scripts(self.html),
                      "the Windows script no longer swaps in python vivarc.py import-arc")


if __name__ == "__main__":
    unittest.main()

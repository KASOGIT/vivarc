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


class SelfContained(unittest.TestCase):
    def setUp(self):
        self.html = read(GUIDE)

    def test_no_network_request_from_src_link_or_css_url(self):
        remote = re.compile(r"^\s*[\"']?\s*https?://", re.I)
        found = []
        found += re.findall(r"""\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')""", self.html, re.I)
        for tag in re.findall(r"<link\b[^>]*>", self.html, re.I):
            found += re.findall(r"""\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')""", tag, re.I)
        found += [(u, "") for u in re.findall(r"url\(\s*([^)]*)\)", self.html, re.I)]
        urls = [a or b for a, b in found]
        self.assertEqual([u for u in urls if remote.match(u)], [])


class Size(unittest.TestCase):
    def test_guide_stays_under_150_kib(self):
        self.assertLess(os.path.getsize(GUIDE), 150 * 1024)


class WindowsRewrite(unittest.TestCase):
    def setUp(self):
        self.html = read(GUIDE)

    def test_page_keeps_data_win_chords(self):
        self.assertIn("data-win", self.html)

    def test_page_keeps_the_windows_import_arc_command(self):
        self.assertIn("python vivarc.py import-arc", self.html)


if __name__ == "__main__":
    unittest.main()

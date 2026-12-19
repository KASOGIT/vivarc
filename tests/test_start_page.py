import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

PAGE = Path(__file__).resolve().parent.parent / "src" / "start" / "index.html"
COMMUNITY_URL = "https://www.reddit.com/r/vivarc/"


class HeroLinks(HTMLParser):
    """Collects (href, visible text) of every <a> inside <section id="top">."""

    def __init__(self):
        super().__init__()
        self.depth = 0
        self.in_hero = False
        self.href = None
        self.text = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "section":
            if self.in_hero:
                self.depth += 1
            elif attrs.get("id") == "top" and "hero" in (attrs.get("class") or "").split():
                self.in_hero = True
                self.depth = 1
        elif tag == "a" and self.in_hero:
            self.href = attrs.get("href")
            self.text = []

    def handle_endtag(self, tag):
        if tag == "section" and self.in_hero:
            self.depth -= 1
            if self.depth == 0:
                self.in_hero = False
        elif tag == "a" and self.in_hero and self.href is not None:
            self.links.append((self.href, re.sub(r"\s+", " ", "".join(self.text)).strip()))
            self.href = None

    def handle_data(self, data):
        if self.href is not None:
            self.text.append(data)


class StartPageTest(unittest.TestCase):
    def hero_links(self):
        parser = HeroLinks()
        parser.feed(PAGE.read_text(encoding="utf-8"))
        return parser.links

    def test_hero_has_a_join_link_to_the_subreddit(self):
        self.assertIn((COMMUNITY_URL, "Join r/vivarc"), self.hero_links())


if __name__ == "__main__":
    unittest.main()

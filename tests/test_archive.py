import json
import os
import shutil
import subprocess
import unittest

from jsrun import JS_DIR, run_js

HOUR = 3600 * 1000
NOW = 1_000 * HOUR


def stale(tabs, hours=12):
    return [t["id"] for t in run_js("12-archive.js", "archive.stale(tabs, now, hours, (t) => !!t.keep)", tabs=tabs, now=NOW, hours=hours)]


def tab(id, idle_hours, **extra):
    return {"id": id, "lastAccessed": NOW - idle_hours * HOUR, **extra}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the tab archive's JavaScript")
class Stale(unittest.TestCase):
    def test_a_tab_idle_longer_than_the_limit_is_stale(self):
        self.assertEqual(stale([tab(1, 13), tab(2, 11), tab(3, 30)]), [1, 3])

    def test_the_limit_follows_the_setting(self):
        self.assertEqual(stale([tab(1, 3), tab(2, 1)], hours=2), [1])

    def test_a_tab_idle_for_exactly_the_limit_is_kept(self):
        self.assertEqual(stale([tab(1, 12)]), [])

    def test_the_active_tab_is_never_stale(self):
        self.assertEqual(stale([tab(1, 50, active=True), tab(2, 50)]), [2])

    def test_a_vivaldi_pinned_tab_is_kept(self):
        self.assertEqual(stale([tab(1, 50, pinned=True)]), [])

    def test_a_tab_playing_sound_is_kept(self):
        self.assertEqual(stale([tab(1, 50, audible=True)]), [])

    def test_a_tab_the_caller_wants_kept_is_kept(self):
        self.assertEqual(stale([tab(1, 50, keep=True), tab(2, 50)]), [2])

    def test_a_tab_without_a_last_access_time_is_kept(self):
        self.assertEqual(stale([{"id": 1}]), [])


DAY = 24 * HOUR


def entry(at, url="https://a.com/", space=0):
    return {"url": url, "title": "A", "space": space, "at": at}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the tab archive's JavaScript")
class ArchivedList(unittest.TestCase):
    def test_entries_record_url_title_space_and_time(self):
        tabs = [{"id": 1, "url": "https://a.com/", "title": "A", "space": 3}, {"id": 2, "url": "https://b.com/", "title": "B", "space": 0}]
        self.assertEqual(run_js("12-archive.js", "archive.entries(tabs, now, (t) => t.space)", tabs=tabs, now=NOW),
                         [entry(NOW, space=3), {"url": "https://b.com/", "title": "B", "space": 0, "at": NOW}])

    def test_entries_skip_private_blank_and_url_less_tabs(self):
        tabs = [{"id": 1, "url": "https://a.com/", "title": "A", "incognito": True}, {"id": 2, "url": "chrome://newtab/", "title": "N"},
                {"id": 3, "url": "vivaldi://vivaldi-webui/startpage", "title": "S"}, {"id": 4, "title": "no url"}]
        self.assertEqual(run_js("12-archive.js", "archive.entries(tabs, now, () => 0)", tabs=tabs, now=NOW), [])

    def test_trim_keeps_seven_days_exactly_and_drops_older(self):
        kept = run_js("12-archive.js", "archive.trim(list, now)", list=[entry(NOW - 7 * DAY), entry(NOW - 7 * DAY - 1, url="https://old.com/")], now=NOW)
        self.assertEqual(kept, [entry(NOW - 7 * DAY)])

    def test_trim_keeps_the_100_newest_newest_first(self):
        listed = [entry(NOW - i, url=f"https://{i}.com/") for i in range(100, -1, -1)]
        kept = run_js("12-archive.js", "archive.trim(list, now)", list=listed, now=NOW)
        self.assertEqual(len(kept), 100)
        self.assertEqual(kept[0]["at"], NOW)
        self.assertNotIn(NOW - 100, [e["at"] for e in kept])

    def test_add_puts_new_entries_first(self):
        added = run_js("12-archive.js", "archive.add(list, fresh, now)", list=[entry(NOW - HOUR, url="https://old.com/")], fresh=[entry(NOW)], now=NOW)
        self.assertEqual([e["url"] for e in added], ["https://a.com/", "https://old.com/"])

    def test_add_replaces_an_older_entry_for_the_same_page_and_space(self):
        listed = [entry(NOW - HOUR), entry(NOW - HOUR, space=4), entry(NOW - HOUR, url="https://b.com/")]
        added = run_js("12-archive.js", "archive.add(list, fresh, now)", list=listed, fresh=[entry(NOW)], now=NOW)
        self.assertEqual(added, [entry(NOW), entry(NOW - HOUR, space=4), entry(NOW - HOUR, url="https://b.com/")])

    def test_add_to_an_empty_list(self):
        self.assertEqual(run_js("12-archive.js", "archive.add([], fresh, now)", fresh=[entry(NOW)], now=NOW), [entry(NOW)])

    def test_remove_drops_one_matching_entry_only(self):
        listed = [entry(NOW), entry(NOW), entry(NOW, url="https://b.com/")]
        self.assertEqual(run_js("12-archive.js", "archive.remove(list, e)", list=listed, e=entry(NOW)), [entry(NOW), entry(NOW, url="https://b.com/")])

    def test_remove_of_a_missing_entry_changes_nothing(self):
        listed = [entry(NOW)]
        self.assertEqual(run_js("12-archive.js", "archive.remove(list, e)", list=listed, e=entry(NOW - 1)), listed)


ARCHIVE_TAB = r"""
const fs = require("fs"), vm = require("vm");
const [, file, listed, closed] = process.argv;
let list = JSON.parse(listed);
globalThis.window = { __vm: { settings: { get: () => false }, pins: { pinOf: () => undefined }, tilingOf: () => null,
  store: { get: async () => list, update: async (_key, change) => { list = change(list); } },
  workspaces: { of: (tab) => tab.space }, ready: Promise.resolve(false), closeTabs: async () => JSON.parse(closed) } };
vm.runInThisContext(fs.readFileSync(file, "utf8"));
window.__vm.archive.archiveTab({ id: 2, url: "https://a.com/", title: "A", space: 3 })
  .then((archived) => console.log(JSON.stringify({ archived, list })));
"""


@unittest.skipUnless(shutil.which("node"), "node is needed to test the tab archive's JavaScript")
class ArchiveTab(unittest.TestCase):
    def archive(self, closed, listed=()):
        done = subprocess.run(["node", "-e", ARCHIVE_TAB, os.path.join(JS_DIR, "12-archive.js"), json.dumps(list(listed)), json.dumps(closed)],
                              capture_output=True, encoding="utf8", check=True)
        return json.loads(done.stdout)

    def test_a_closed_tab_is_in_the_archive(self):
        done = self.archive(closed=True)
        self.assertEqual((done["archived"], [(e["url"], e["space"]) for e in done["list"]]), (True, [("https://a.com/", 3)]))

    # The page asks "Leave site?" and the user stays: the entry from an earlier visit keeps its place and its time.
    def test_a_tab_the_user_stayed_on_leaves_the_archive_as_it_was(self):
        earlier = [entry(NOW, url="https://b.com/", space=3), entry(NOW - HOUR, space=3)]
        self.assertEqual(self.archive(closed=False, listed=earlier), {"archived": False, "list": earlier})

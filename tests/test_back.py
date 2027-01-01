import json
import os
import shutil
import subprocess
import unittest

from jsrun import JS_DIR, run_js


def should_close(tab, source, no_history=True, kept=False):
    return run_js("13-back.js", "back.shouldClose({ tab, source, noHistory, kept })", tab=tab, source=source, noHistory=no_history, kept=kept)


OPENED = {"id": 2, "windowId": 1}
SOURCE = {"id": 1, "windowId": 1}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class ShouldClose(unittest.TestCase):
    def test_an_opened_tab_with_no_history_closes(self):
        self.assertTrue(should_close(OPENED, SOURCE))

    def test_a_tab_that_can_go_back_stays(self):
        self.assertFalse(should_close(OPENED, SOURCE, no_history=False))

    def test_an_unknown_history_state_keeps_the_tab(self):
        self.assertFalse(should_close(OPENED, SOURCE, no_history=None))

    def test_a_tab_whose_source_is_gone_stays(self):
        self.assertFalse(should_close(OPENED, None))

    def test_a_source_in_another_window_keeps_the_tab(self):
        self.assertFalse(should_close(OPENED, {"id": 1, "windowId": 7}))

    def test_pinned_and_kept_tabs_stay(self):
        self.assertFalse(should_close({**OPENED, "pinned": True}, SOURCE))
        self.assertFalse(should_close(OPENED, SOURCE, kept=True))


LIVE = r"""
const fs = require("fs"), vm = require("vm");
const log = [], on = {};
const event = (name) => ({ addListener: (fn) => { on[name] = fn; } });
const tabs = JSON.parse(process.argv[2]), stays = process.argv[3] === "stays";
globalThis.window = { vivaldiWindowId: 1, __vm: { store: {}, settings: { get: () => true }, pins: { pinOf: () => undefined }, tilingOf: () => null,
  platform: "mac", closeTabs: async (id) => { log.push(["closeTabs", id]); return !stays; } } };
globalThis.document = { activeElement: null, addEventListener() {}, querySelectorAll: () => [],
  querySelector: () => ({ canGoBack: () => false, executeScript: (_code, done) => done([false]) }) };
globalThis.vivaldi = { prefs: { get: async () => ({}) }, tabsPrivate: { onKeyboardShortcut: event("key"), onMouseGesture: event("gesture") } };
globalThis.chrome = { runtime: {}, windows: { getCurrent: (done) => done({ id: 1 }) }, webNavigation: { onCreatedNavigationTarget: event("opened") },
  tabs: { onRemoved: event("removed"), onReplaced: event("replaced"), get: (id, done) => done(tabs.find((t) => t.id === id)),
    query: (_what, done) => done(tabs.filter((t) => t.active)),
    update: async (id) => { await new Promise((done) => setTimeout(done, 2)); log.push(["activate", id]); },
    remove: (id, done) => { log.push(["remove", id]); if (!stays) done(); } } };
vm.runInThisContext(fs.readFileSync(process.argv[1], "utf8"));
on.opened({ sourceTabId: 1, tabId: 2 });
on.key(1, "Meta+Left", false, false);
if (stays) setTimeout(() => on.key(1, "Meta+Left", false, false), 20);
setTimeout(() => console.log(JSON.stringify(log)), 40);
"""


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class Leaving(unittest.TestCase):
    def back(self, answer="leaves", **source):
        tabs = [{**SOURCE, **source}, {**OPENED, "active": True}]
        done = subprocess.run(["node", "-e", LIVE, os.path.join(JS_DIR, "13-back.js"), json.dumps(tabs), answer], capture_output=True, encoding="utf8", check=True)
        return json.loads(done.stdout)

    def test_back_returns_to_the_tab_the_link_was_on(self):
        self.assertEqual(self.back(), [["activate", 1], ["closeTabs", 2]])

    def test_back_does_not_wake_the_tab_the_link_was_on(self):
        self.assertEqual(self.back(discarded=True), [["closeTabs", 2]])

    # The page asks "Leave site?": staying on it must not turn Back off for that tab.
    def test_back_closes_the_tab_when_pressed_again_after_staying_on_it(self):
        for source in ({}, {"discarded": True}):
            closes = [did for did in self.back("stays", **source) if did[0] != "activate"]
            self.assertEqual(len(closes), 2, source)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class Keys(unittest.TestCase):
    def test_vivaldi_shortcut_text_matches_the_binding(self):
        self.assertEqual(run_js("13-back.js", "[back.comboKey('Meta+ArrowLeft'), back.comboKey('Left+Alt'), back.comboKey('meta+[')]"),
                         ["left+meta", "alt+left", "[+meta"])

    def test_defaults_per_platform(self):
        self.assertEqual(run_js("13-back.js", "back.backKeys(null, 'mac')"), ["left+meta"])
        self.assertEqual(run_js("13-back.js", "back.backKeys(undefined, 'win')"), ["alt+left", "ctrl+left"])
        self.assertEqual(run_js("13-back.js", "back.backKeys(undefined, 'linux')"), ["alt+left", "ctrl+left"])

    def test_single_keys_are_left_out(self):
        self.assertEqual(run_js("13-back.js", "back.backKeys(['backspace', 'z', 'alt+left'], 'win')"), ["alt+left"])


# A tab that falls asleep gets a new id, and once awake Vivaldi says it cannot go back even when it can.
@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class FollowReplaced(unittest.TestCase):
    def follow(self, opened, added, removed):
        return run_js("13-back.js", "(() => { const m = new Map(opened); back.followReplaced(m, added, removed); return [...m]; })()",
                      opened=opened, added=added, removed=removed)

    def test_an_opened_tab_that_slept_is_no_longer_closed_by_back(self):
        self.assertEqual(self.follow([[2, 1], [3, 1]], 9, 2), [[3, 1]])

    def test_the_tab_the_link_was_on_is_followed_to_its_new_id(self):
        self.assertEqual(self.follow([[2, 1], [3, 1], [4, 5]], 9, 1), [[2, 9], [3, 9], [4, 5]])

    def test_a_tab_that_is_both_opened_and_a_source(self):
        self.assertEqual(self.follow([[2, 1], [3, 2]], 9, 2), [[3, 9]])

    def test_another_tab_changes_nothing(self):
        self.assertEqual(self.follow([[2, 1]], 9, 7), [[2, 1]])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class BackOr(unittest.TestCase):
    """A click on the greyed-out Back button. went: what the page's back() answers, None when it has no back()."""

    def press(self, went):
        return run_js("13-back.js", """(() => {
          const did = [];
          const webview = went === null ? null : { back: (done) => { did.push("back"); done(went); } };
          back.backOr(webview, () => did.push("no page"));
          return did;
        })()""", went=went)

    def test_a_woken_tab_goes_back_to_the_page_it_had(self):
        self.assertEqual(self.press(True), ["back"])

    def test_a_tab_with_no_page_to_go_back_to(self):
        self.assertEqual(self.press(False), ["back", "no page"])

    def test_a_tab_with_no_page_loaded(self):
        self.assertEqual(self.press(None), ["no page"])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the Back behaviour's JavaScript")
class DisabledBackAt(unittest.TestCase):
    """A disabled Back button at (10, 10), 30 by 30, in a toolbar."""

    def hit(self, target, x=20, y=20, disabled=True):
        return run_js("13-back.js", """(() => {
          const button = { matches: () => disabled, querySelector: () => null,
            getBoundingClientRect: () => ({ left: 10, top: 10, right: 40, bottom: 40, width: 30 }) };
          const targets = { toolbar: { contains: (el) => el === button }, elsewhere: { contains: () => false } };
          return back.disabledBackAt(targets[target], x, y, [button]) === button;
        })()""", target=target, x=x, y=y, disabled=disabled)

    def test_a_click_that_falls_through_to_the_toolbar_is_back(self):
        self.assertTrue(self.hit("toolbar"))

    def test_a_click_on_something_covering_the_button_is_not_back(self):
        self.assertFalse(self.hit("elsewhere"))  # a menu, its shield, the floating URL bar

    def test_a_click_beside_the_button_is_not_back(self):
        self.assertFalse(self.hit("toolbar", x=60))

    def test_an_enabled_back_button_is_left_to_vivaldi(self):
        self.assertFalse(self.hit("toolbar", disabled=False))

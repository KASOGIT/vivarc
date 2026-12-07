import json
import os
import shutil
import subprocess
import unittest

from jsrun import JS_DIR

HARNESS = """
const fs = require("fs"), vm = require("vm");
globalThis.window = {};
Object.defineProperty(globalThis, "navigator", { value: { platform: "MacIntel" } });
globalThis.indexedDB = { open: () => ({}) };
globalThis.vivaldi = { tabsPrivate: { onKeyboardShortcut: { addListener() {} } } };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
globalThis.setTimeout = () => 0;
globalThis.document = { documentElement: { classList: { add() {} } }, querySelector: () => null,
  addEventListener() {}, removeEventListener() {} };
const print = console.log;
console.log = () => {};
vm.runInThisContext(fs.readFileSync(process.argv[1], "utf8"));
print(JSON.stringify(JSON.parse(process.argv[2]).map((u) => window.__vm.cleanUrl(u))));
"""


def clean(*urls):
    result = subprocess.run(["node", "-e", HARNESS, os.path.join(JS_DIR, "00-core.js"), json.dumps(urls)],
                            capture_output=True, encoding="utf8", check=True)
    return json.loads(result.stdout)


@unittest.skipUnless(shutil.which("node"), "node is needed to test cleanUrl")
class CleanUrl(unittest.TestCase):
    def test_strips_trackers_and_keeps_other_params_and_hash(self):
        self.assertEqual(clean("https://a.com/p?utm_source=x&id=7&fbclid=y#h"), ["https://a.com/p?id=7#h"])

    def test_url_without_trackers_is_unchanged(self):
        self.assertEqual(clean("https://a.com/p?id=7", "https://a.com/p"), ["https://a.com/p?id=7", "https://a.com/p"])

    def test_no_dangling_question_mark_when_every_param_goes(self):
        self.assertEqual(clean("https://a.com/?gclid=1"), ["https://a.com/"])

    def test_every_listed_tracker_and_any_utm_param_is_stripped(self):
        url = ("https://a.com/?utm_medium=a&utm_campaign=b&utm_whatever=c&fbclid=1&gclid=2&dclid=3&msclkid=4"
               "&mc_cid=5&mc_eid=6&igshid=7&ref_src=8&keep=9")
        self.assertEqual(clean(url), ["https://a.com/?keep=9"])

    def test_param_that_only_resembles_a_tracker_stays(self):
        self.assertEqual(clean("https://a.com/?utm=1&xfbclid=2"), ["https://a.com/?utm=1&xfbclid=2"])

    def test_empty_pairs_leave_no_stray_separator(self):
        self.assertEqual(clean("https://a.com/?utm_source=x&", "https://a.com/?&utm_source=x", "https://a.com/?a=1&&utm_source=x"),
                         ["https://a.com/", "https://a.com/", "https://a.com/?a=1"])

    def test_tracker_names_match_in_any_case(self):
        self.assertEqual(clean("https://a.com/?UTM_Source=x&FBCLID=1&id=2"), ["https://a.com/?id=2"])

    def test_non_http_or_unparseable_value_is_unchanged(self):
        self.assertEqual(clean("vivaldi://settings?utm_source=x", "not a url", ""),
                         ["vivaldi://settings?utm_source=x", "not a url", ""])


if __name__ == "__main__":
    unittest.main()

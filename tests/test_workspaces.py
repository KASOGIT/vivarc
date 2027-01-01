import json
import shutil
import unittest

from jsrun import run_js


def js(expr, **data):
    return run_js("07-workspaces.js", expr, **data)


def tab(id, workspace=None, index=0, active=False, accessed=None):
    t = {"id": id, "index": index, "active": active, "vivExtData": json.dumps({"workspaceId": workspace} if workspace else {})}
    if accessed is not None:
        t["lastAccessed"] = accessed
    return t


WORK = {"id": 1792776132092, "name": "Work", "emoji": "📚", "icon": "<svg/>"}
SIDE = {"id": 1792856044277, "name": "Side", "emoji": "🎁", "icon": "<svg/>"}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class WhichSpace(unittest.TestCase):
    def test_closing_a_tab_that_handed_focus_to_another_space_brings_back_its_space(self):
        tabs = [tab(1, 5, accessed=10), tab(2, 5, accessed=30), tab(3, 7, active=True), tab(4, 5, accessed=40)]
        out = js("workspaces.stayIn(tabs, 5, new Set([4]))", tabs=tabs)
        self.assertEqual(out["tab"]["id"], 2)

    def test_closing_stays_put_when_vivaldi_kept_the_space(self):
        tabs = [tab(1, 5, active=True), tab(3, 7)]
        self.assertIsNone(js("workspaces.stayIn(tabs, 5, new Set())", tabs=tabs))

    def test_closing_the_last_tab_of_a_space_asks_for_the_empty_space(self):
        tabs = [tab(3, 7, active=True)]
        self.assertEqual(js("workspaces.stayIn(tabs, 5, new Set([9]))", tabs=tabs), {"empty": True})

    def test_closing_brings_back_a_page_of_the_space_before_its_blank_landing_tab(self):
        blank = {**tab(2, 5, accessed=50), "url": "vivaldi://vivaldi-webui/startpage"}
        tabs = [tab(1, 5, accessed=10), blank, tab(3, 7, active=True)]
        out = js("workspaces.stayIn(tabs, 5, new Set([9]))", tabs=tabs)
        self.assertEqual(out["tab"]["id"], 1)

    def test_closing_with_only_the_blank_landing_tab_left_brings_it_back(self):
        blank = {**tab(2, 5, accessed=50), "url": "vivaldi://vivaldi-webui/startpage"}
        tabs = [blank, tab(3, 7, active=True)]
        out = js("workspaces.stayIn(tabs, 5, new Set([9]))", tabs=tabs)
        self.assertEqual(out["tab"]["id"], 2)

    def test_closing_the_active_tab_first_hands_focus_to_the_most_recent_page_of_its_space(self):
        tabs = [tab(1, 5, accessed=10), tab(2, 5, accessed=30), tab(3, 5, active=True, accessed=40), tab(4, 7, accessed=50)]
        self.assertEqual(js("workspaces.successor(tabs, [3])", tabs=tabs)["id"], 2)

    def test_closing_several_tabs_hands_focus_to_a_page_that_stays_open(self):
        tabs = [tab(1, 5, accessed=10), tab(2, 5, accessed=30), tab(3, 5, active=True, accessed=40)]
        self.assertEqual(js("workspaces.successor(tabs, [2, 3])", tabs=tabs)["id"], 1)

    def test_closing_an_inactive_tab_leaves_focus_alone(self):
        tabs = [tab(1, 5, active=True), tab(2, 5)]
        self.assertIsNone(js("workspaces.successor(tabs, [2])", tabs=tabs))

    def test_closing_the_last_page_of_a_space_leaves_it_to_the_empty_space_path(self):
        blank = {**tab(2, 5, accessed=50), "url": "vivaldi://vivaldi-webui/startpage"}
        tabs = [blank, tab(3, 5, active=True), tab(4, 7, accessed=60)]
        self.assertIsNone(js("workspaces.successor(tabs, [3])", tabs=tabs))

    def test_closing_the_last_page_of_a_space_lands_on_its_blank_landing_tab_first(self):
        blank = {**tab(2, 5, accessed=50), "url": "vivaldi://vivaldi-webui/startpage"}
        tabs = [blank, tab(3, 5, active=True), tab(4, 7, accessed=60)]
        self.assertEqual(js("workspaces.landing(tabs, [3])", tabs=tabs)["tab"]["id"], 2)

    def test_closing_the_only_tab_of_a_space_asks_for_a_new_landing_tab_first(self):
        tabs = [tab(3, 5, active=True), tab(4, 7, accessed=60)]
        self.assertEqual(js("workspaces.landing(tabs, [3])", tabs=tabs), {"create": True})

    def test_closing_every_tab_of_a_space_asks_for_a_new_landing_tab_first(self):
        blank = {**tab(2, 5, accessed=50), "url": "vivaldi://vivaldi-webui/startpage"}
        tabs = [blank, tab(3, 5, active=True), tab(4, 7, accessed=60)]
        self.assertEqual(js("workspaces.landing(tabs, [2, 3])", tabs=tabs), {"create": True})

    def test_closing_the_only_tab_of_the_default_space_asks_for_a_new_landing_tab_first(self):
        tabs = [tab(3, active=True), tab(4, 7, accessed=60)]
        self.assertEqual(js("workspaces.landing(tabs, [3])", tabs=tabs), {"create": True})

    def test_closing_needs_no_landing_tab_while_a_page_of_the_space_stays_open(self):
        tabs = [tab(1, 5, accessed=10), tab(3, 5, active=True, accessed=40), tab(4, 7, accessed=50)]
        self.assertIsNone(js("workspaces.landing(tabs, [3])", tabs=tabs))

    def test_closing_an_inactive_tab_needs_no_landing_tab(self):
        tabs = [tab(1, 5, active=True), tab(2, 7)]
        self.assertIsNone(js("workspaces.landing(tabs, [2])", tabs=tabs))

    def test_closing_the_active_tab_passes_over_a_sleeping_tab_used_more_recently(self):
        asleep = {**tab(2, 5, accessed=30), "discarded": True}
        tabs = [tab(1, 5, accessed=10), asleep, tab(3, 5, active=True, accessed=40)]
        self.assertEqual(js("workspaces.successor(tabs, [3])", tabs=tabs)["id"], 1)
        self.assertIsNone(js("workspaces.landing(tabs, [3])", tabs=tabs))

    def test_closing_the_last_awake_page_wakes_none_and_asks_for_a_new_landing_tab(self):
        asleep = {**tab(2, 5, accessed=30), "discarded": True}
        tabs = [asleep, tab(3, 5, active=True, accessed=40), tab(4, 7, accessed=50)]
        self.assertIsNone(js("workspaces.successor(tabs, [3])", tabs=tabs))
        self.assertEqual(js("workspaces.landing(tabs, [3])", tabs=tabs), {"create": True})

    def test_closing_the_last_awake_page_lands_on_the_blank_tab_not_on_a_sleeping_page(self):
        blank = {**tab(1, 5, accessed=10), "url": "vivaldi://vivaldi-webui/startpage"}
        asleep = {**tab(2, 5, accessed=30), "discarded": True}
        tabs = [blank, asleep, tab(3, 5, active=True, accessed=40)]
        self.assertEqual(js("workspaces.landing(tabs, [3])?.tab?.id ?? null", tabs=tabs), 1)

    def test_a_tab_belongs_to_the_workspace_vivaldi_stored_in_its_data(self):
        self.assertEqual(js("workspaces.of(t)", t=tab(1, WORK["id"])), WORK["id"])

    def test_a_tab_without_a_workspace_is_in_the_default_space(self):
        self.assertEqual(js("workspaces.of(t)", t=tab(1)), 0)
        self.assertEqual(js("workspaces.of({ vivExtData: 'not json' })"), 0)
        self.assertEqual(js("workspaces.of({})"), 0)

    def test_the_active_tab_decides_the_active_space(self):
        tabs = [tab(1, active=True), tab(2, WORK["id"]), tab(3, SIDE["id"])]
        self.assertEqual(js("workspaces.activeId(tabs)", tabs=tabs), 0)
        tabs = [tab(1), tab(2, WORK["id"], active=True)]
        self.assertEqual(js("workspaces.activeId(tabs)", tabs=tabs), WORK["id"])

    def test_without_an_active_tab_the_default_space_is_active(self):
        self.assertEqual(js("workspaces.activeId(tabs)", tabs=[tab(1, WORK["id"])]), 0)

    def test_tabs_in_a_space_are_only_that_spaces_tabs(self):
        tabs = [tab(1), tab(2, WORK["id"]), tab(3, SIDE["id"]), tab(4, WORK["id"])]
        self.assertEqual([t["id"] for t in js("workspaces.tabsIn(tabs, id)", tabs=tabs, id=WORK["id"])], [2, 4])
        self.assertEqual([t["id"] for t in js("workspaces.tabsIn(tabs, 0)", tabs=tabs)], [1])


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Scope(unittest.TestCase):
    TABS = [tab(1, active=True), tab(2, WORK["id"]), tab(3, WORK["id"], index=1), tab(4, SIDE["id"])]

    def scope(self, tabs, workspaces):
        return js("workspaces.scope(tabs, list)", tabs=tabs, list=workspaces)

    def test_the_sidebar_shows_only_the_tabs_of_the_active_space(self):
        got = self.scope(self.TABS, [WORK, SIDE])
        self.assertEqual((got["active"], [t["id"] for t in got["tabs"]]), (0, [1]))
        tabs = [{**t, "active": t["id"] == 3} for t in self.TABS]
        got = self.scope(tabs, [WORK, SIDE])
        self.assertEqual((got["active"], [t["id"] for t in got["tabs"]]), (WORK["id"], [2, 3]))

    def test_when_the_workspace_list_is_unknown_every_tab_is_shown_so_nothing_looks_lost(self):
        got = self.scope(self.TABS, [])
        self.assertEqual((got["active"], [t["id"] for t in got["tabs"]]), (0, [1, 2, 3, 4]))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class SpaceList(unittest.TestCase):
    def items(self, workspaces):
        return js("workspaces.items(list, 'Home')", list=workspaces)

    def test_a_profile_without_workspaces_has_no_space_bar(self):
        self.assertEqual(self.items([]), [])
        self.assertEqual(js("workspaces.items(undefined, 'Home')"), [])

    def test_the_default_space_comes_first_followed_by_the_workspaces_in_vivaldis_order(self):
        items = self.items([WORK, SIDE])
        self.assertEqual([(i["id"], i["name"]) for i in items], [(0, "Home"), (WORK["id"], "Work"), (SIDE["id"], "Side")])

    def test_each_space_keeps_its_emoji_and_the_default_has_none(self):
        self.assertEqual([i["emoji"] for i in self.items([WORK])], ["", "📚"])

    def test_a_space_with_an_icon_picked_in_vivaldi_keeps_it_and_the_default_has_none(self):
        car = {"id": 9, "name": "Client", "emoji": "", "icon": '<svg viewBox="0 0 16 16"><path d="M0 0"/></svg>'}
        self.assertEqual([i["icon"] for i in self.items([car])], ["", car["icon"]])

    def targets(self, workspaces, moving):
        return js("workspaces.moveTargets(list, 'Home', moving).map((i) => i.id)", list=workspaces, moving=moving)

    def test_a_tab_can_move_to_every_space_but_its_own(self):
        self.assertEqual(self.targets([WORK, SIDE], tab(1, WORK["id"])), [0, SIDE["id"]])
        self.assertEqual(self.targets([WORK, SIDE], tab(2)), [WORK["id"], SIDE["id"]])

    def test_without_workspaces_there_is_nowhere_to_move_a_tab(self):
        self.assertEqual(self.targets([], tab(1)), [])

    def test_the_most_recently_used_tab_of_a_space_is_where_switching_goes(self):
        tabs = [tab(1, WORK["id"], accessed=100), tab(2, WORK["id"], accessed=300), tab(3, WORK["id"], accessed=200), tab(4, accessed=900)]
        self.assertEqual(js("workspaces.recentTab(tabs, id).id", tabs=tabs, id=WORK["id"]), 2)

    def test_without_access_times_the_last_tab_of_the_space_is_used(self):
        tabs = [tab(1, WORK["id"], index=0), tab(2, WORK["id"], index=5), tab(3, WORK["id"], index=2)]
        self.assertEqual(js("workspaces.recentTab(tabs, id).id", tabs=tabs, id=WORK["id"]), 2)

    def test_an_empty_space_has_no_tab_to_switch_to(self):
        self.assertIsNone(js("workspaces.recentTab(tabs, id)", tabs=[tab(1)], id=WORK["id"]))


def folder(id, title):
    return {"id": id, "title": title}


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Folders(unittest.TestCase):
    def assign(self, folders, workspaces):
        return js("workspaces.assign(folders, list)", folders=folders, list=workspaces)

    def test_a_workspace_gets_the_pinned_folder_with_its_name_even_with_arcs_prefix_and_other_case(self):
        folders = [folder("a", "Vivarc"), folder("b", "Arc - work")]
        got = self.assign(folders, [WORK])
        self.assertEqual(got["byId"][str(WORK["id"])]["id"], "b")
        self.assertEqual(got["default"]["id"], "a")

    def test_the_default_space_is_the_first_folder_no_workspace_claims(self):
        folders = [folder("a", "Arc - Work"), folder("b", "Arc - Home"), folder("c", "Arc - Side")]
        got = self.assign(folders, [WORK, SIDE])
        self.assertEqual(got["default"]["id"], "b")
        self.assertEqual({k: v["id"] for k, v in got["byId"].items()}, {str(WORK["id"]): "a", str(SIDE["id"]): "c"})

    def test_a_workspace_without_a_folder_has_none_yet(self):
        got = self.assign([folder("a", "Vivarc")], [WORK])
        self.assertEqual(got["byId"], {})

    def test_with_no_workspaces_the_first_folder_is_the_default_as_before(self):
        self.assertEqual(self.assign([folder("a", "Vivarc"), folder("b", "Arc - Work")], [])["default"]["id"], "a")

    def test_one_folder_that_a_workspace_claims_still_serves_as_the_default(self):
        got = self.assign([folder("a", "Work")], [WORK])
        self.assertEqual(got["default"]["id"], "a")

    def test_without_any_folder_there_is_no_default(self):
        self.assertIsNone(self.assign([], [WORK])["default"])

    def test_the_label_drops_arcs_prefix(self):
        self.assertEqual(js("workspaces.label({ title: 'Arc - Home' })"), "Home")
        self.assertEqual(js("workspaces.label({ title: 'Vivarc' })"), "Vivarc")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class NewTabs(unittest.TestCase):
    def stamped(self, t, active, window=1):
        out = js("workspaces.stamp(t, active, window)", t=t, active=active, window=window)
        return json.loads(out) if out else None

    def test_a_tab_opened_while_a_space_is_active_joins_that_space(self):
        self.assertEqual(self.stamped({**tab(1), "windowId": 1}, WORK["id"]), {"workspaceId": WORK["id"]})

    def test_a_tab_opened_in_another_window_is_left_to_that_window(self):
        t = {**tab(1), "windowId": 2}
        self.assertIsNone(self.stamped(t, WORK["id"], window=1))
        self.assertEqual(self.stamped({**tab(1), "windowId": 1}, WORK["id"], window=1), {"workspaceId": WORK["id"]})

    def test_the_tabs_other_data_is_kept(self):
        t = {"id": 1, "windowId": 1, "vivExtData": json.dumps({"tiling": {"id": "t"}})}
        self.assertEqual(self.stamped(t, WORK["id"]), {"tiling": {"id": "t"}, "workspaceId": WORK["id"]})

    def test_nothing_is_written_in_the_default_space(self):
        self.assertIsNone(self.stamped({**tab(1), "windowId": 1}, 0))

    def test_a_tab_that_already_has_a_workspace_is_left_alone(self):
        self.assertIsNone(self.stamped({**tab(1, SIDE["id"]), "windowId": 1}, WORK["id"]))
        self.assertIsNone(self.stamped({"id": 1, "windowId": 1, "vivExtData": json.dumps({"workspaceId": 0})}, WORK["id"]))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class VivaldisActiveSpace(unittest.TestCase):
    """Vivaldi opens new tabs in the workspace it last activated, which activating a tab of another space does not
    change: after such a switch, Vivaldi must be told the space of the active tab."""

    def follow(self, t, told, window=1):
        return js("workspaces.follow(t, told, window)", t=t, told=told, window=window)

    def test_activating_a_tab_of_another_space_tells_vivaldi_that_space(self):
        self.assertEqual(self.follow({**tab(1, SIDE["id"]), "windowId": 1}, WORK["id"]), SIDE["id"])

    def test_activating_a_tab_of_the_default_space_tells_vivaldi_the_default_space(self):
        self.assertEqual(self.follow({**tab(1), "windowId": 1}, WORK["id"]), 0)

    def test_a_tab_of_the_space_vivaldi_already_has_needs_nothing(self):
        self.assertIsNone(self.follow({**tab(1, WORK["id"]), "windowId": 1}, WORK["id"]))

    def test_the_first_activation_tells_vivaldi_since_nothing_is_known_yet(self):
        self.assertEqual(self.follow({**tab(1, WORK["id"]), "windowId": 1}, None), WORK["id"])

    def test_a_tab_activated_in_another_window_is_left_to_that_window(self):
        self.assertIsNone(self.follow({**tab(1, SIDE["id"]), "windowId": 2}, WORK["id"]))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class CreateSpace(unittest.TestCase):
    def test_the_hint_names_the_key_the_install_binds_to_create_workspace(self):
        import vivarc
        names = {"ctrl": "Ctrl", "meta": "Cmd", "alt": "Option", "shift": "Shift"}
        shown = "+".join(names.get(k, k.upper()) for k in vivarc.KEYS["mac"]["spaceNew"].split("+"))
        self.assertEqual(js("workspaces.CREATE_HINT"), f"Press {shown} to create a space")

    def test_on_windows_the_hint_follows_the_keys_the_installer_passed(self):
        import vivarc
        hint = run_js("07-workspaces.js", "workspaces.CREATE_HINT", _vm={"keys": vivarc.KEYS["win"], "platform": "win"})
        self.assertEqual(hint, "Press Ctrl+Alt+N to create a space")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class DeleteSpace(unittest.TestCase):
    FAKE = """
      const calls = [];
      const manager = new (class { removeWorkspace(windowId, id) { calls.push([windowId, id]); return "done"; } })();
      const modules = {
        1: function () { return "nothing to see"; },
        2: function () { return "workspaces.removeWorkspace(e,t)"; },
        3: function () { throw new Error("module 3 must not be loaded"); },
      };
      const exportsOf = { 2: Object.defineProperty({}, "Z", { enumerable: true, get: () => manager }) };
      const require = (id) => { if (!(id in exportsOf)) throw new Error("not loaded: " + id); return exportsOf[id]; };
      require.m = modules;
      const chunks = { push: ([ids, extra, run]) => run(require) };
    """

    def fake(self, body):
        return js("(() => {" + self.FAKE + body + "})()")

    def test_the_remover_is_found_in_vivaldis_own_modules_and_removes_the_workspace(self):
        out = self.fake("const remove = workspaces.findRemover(chunks); return [typeof remove, remove(7, 42), calls];")
        self.assertEqual(out, ["function", "done", [[7, 42]]])

    def test_modules_that_do_not_mention_the_remover_are_never_loaded(self):
        self.assertEqual(self.fake("workspaces.findRemover(chunks); return calls;"), [])

    def test_no_remover_when_vivaldi_has_no_such_module(self):
        self.assertIsNone(js("workspaces.findRemover({ push: ([a, b, run]) => run(Object.assign(() => ({}), { m: { 1: function () {} } })) })"))

    def test_no_remover_when_the_chunk_list_is_missing_or_broken(self):
        self.assertIsNone(js("workspaces.findRemover(undefined)"))
        self.assertIsNone(js("workspaces.findRemover({ push: () => { throw new Error('boom'); } })"))

    def test_the_switcher_is_found_in_vivaldis_own_modules_and_activates_the_workspace(self):
        out = js("""(() => {
          const calls = [];
          const actions = { setActiveWorkspace(windowId, id) { calls.push([windowId, id === undefined ? "default" : id]); return "switched"; } };
          const modules = { 1: function () { return "nothing"; }, 2: function () { return "x={setActiveWorkspace:Pe}"; } };
          const exportsOf = { 2: { ZP: actions } };
          const require = (id) => { if (!(id in exportsOf)) throw new Error("not loaded: " + id); return exportsOf[id]; };
          require.m = modules;
          const chunks = { push: ([ids, extra, run]) => run(require) };
          const activate = workspaces.findSwitcher(chunks);
          return [typeof activate, activate(7, 42), activate(7, 0), calls];
        })()""")
        self.assertEqual(out, ["function", "switched", "switched", [[7, 42], [7, "default"]]])

    def test_no_switcher_when_the_chunk_list_is_missing_or_broken(self):
        self.assertIsNone(js("workspaces.findSwitcher(undefined)"))
        self.assertIsNone(js("workspaces.findSwitcher({ push: () => { throw new Error('boom'); } })"))

    def closes(self, body):
        return js("""(async () => {
          const log = [];
          const actions = { setActiveWorkspace() {}, closePage(page, options) { log.push(["vivaldi", page.id, options]); return "vivaldi's promise"; } };
          const require = Object.assign(() => ({ ZP: actions }), { m: { 2: function () { return "x={setActiveWorkspace:Pe}"; } } });
          const chunks = { push: ([ids, extra, run]) => run(require) };
          const hook = (windowId, done = "done") => workspaces.onClose(chunks, windowId, async (id) => { log.push(["vivarc", windowId, id]); return done; });
          const close = (id, windowId, ...rest) => actions.closePage({ id, windowId, active: true, pinned: false }, ...rest);
          const own = actions.closePage;
          %s
        })()""" % body)

    def test_each_window_closes_its_own_tab_and_passes_the_others_on(self):
        out = self.closes("hook(1); hook(2); return [await close(10, 1), await close(20, 2), await close(30, 3), log];")
        self.assertEqual(out, ["done", "done", "vivaldi's promise", [["vivarc", 1, 10], ["vivarc", 2, 20], ["vivaldi", 30, None]]])

    def test_a_close_with_options_is_a_step_of_something_vivaldi_does_and_stays_its_own(self):
        out = self.closes("hook(1); return [await close(10, 1, { bypassConfirm: true }), log];")
        self.assertEqual(out, ["vivaldi's promise", [["vivaldi", 10, {"bypassConfirm": True}]]])

    def test_a_closed_window_takes_its_hook_away_whatever_the_order(self):
        for first, second in ((0, 1), (1, 0)):
            out = self.closes(f"""const off = [hook(1), hook(2)]; off[{first}]?.(); const left = {second} + 1;
              const kept = await close(10, left), gone = await close(20, {first} + 1); off[{second}]?.(); return [kept, gone, actions.closePage === own];""")
            self.assertEqual(out, ["done", "vivaldi's promise", True], (first, second))

    def test_a_window_that_closes_in_the_middle_of_a_close_does_not_keep_vivaldi_waiting(self):
        out = self.closes("""const off = hook(1, new Promise(() => {})); const pending = Promise.resolve(close(10, 1)).then(() => "settled");
          off?.(); return [await Promise.race([pending, new Promise((done) => setTimeout(done, 50, "waiting"))]), log];""")
        self.assertEqual(out, ["settled", [["vivarc", 1, 10]]])

    def test_no_hook_when_vivaldi_has_no_such_close(self):
        self.assertIsNone(js("workspaces.onClose(undefined, 1, () => {})"))
        self.assertIsNone(js("workspaces.onClose({ push: () => { throw new Error('boom'); } }, 1, () => {})"))
        self.assertIsNone(js("""workspaces.onClose({ push: ([a, b, run]) => run(Object.assign(() => ({ ZP: { setActiveWorkspace() {} } }),
          { m: { 2: function () { return "x={setActiveWorkspace:Pe}"; } } })) }, 1, () => {})"""))

    def test_the_delete_button_names_the_space_and_counts_its_tabs(self):
        self.assertEqual(js("workspaces.removalLabel('Work', 5)"), "Delete \u201cWork\u201d and close its 5 tabs")
        self.assertEqual(js("workspaces.removalLabel('Work', 1)"), "Delete \u201cWork\u201d and close its 1 tab")
        self.assertEqual(js("workspaces.removalLabel('Work', 0)"), "Delete \u201cWork\u201d")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class RenameSpace(unittest.TestCase):
    def plan(self, current, folder_title, text):
        return js("workspaces.renamePlan(current, folderTitle, text)", current=current, folderTitle=folder_title, text=text)

    def test_the_new_name_is_trimmed_and_the_folder_takes_the_same_name(self):
        self.assertEqual(self.plan("Work", "Work", "  Projects "), {"name": "Projects", "folderTitle": "Projects"})

    def test_a_folder_with_arcs_prefix_keeps_the_prefix(self):
        self.assertEqual(self.plan("Work", "Arc - Work", "Projects"), {"name": "Projects", "folderTitle": "Arc - Projects"})

    def test_a_space_without_a_folder_renames_only_the_workspace(self):
        self.assertEqual(self.plan("Work", None, "Projects"), {"name": "Projects", "folderTitle": None})

    def test_an_empty_name_changes_nothing(self):
        self.assertIsNone(self.plan("Work", "Work", "   "))
        self.assertIsNone(self.plan("Work", "Work", ""))

    def test_the_same_name_changes_nothing(self):
        self.assertIsNone(self.plan("Work", "Work", " Work "))

    def test_a_change_of_case_is_a_rename(self):
        self.assertEqual(self.plan("Work", "Work", "work"), {"name": "work", "folderTitle": "work"})

    def plan_among(self, current, folder_title, text, taken):
        return js("workspaces.renamePlan(current, folderTitle, text, taken)", current=current, folderTitle=folder_title, text=text, taken=taken)

    def test_a_name_used_by_another_space_is_refused_whatever_its_case(self):
        self.assertEqual(self.plan_among("Home", "Home", "personal", ["Personal", "Work"]), {"taken": True})

    def test_a_name_used_by_another_space_is_refused_ignoring_surrounding_spaces(self):
        self.assertEqual(self.plan_among("Home", "Home", " WORK ", ["Personal", "Work"]), {"taken": True})

    def test_a_name_used_by_no_other_space_is_a_plan(self):
        self.assertEqual(self.plan_among("Home", "Home", "Garden", ["Personal", "Work"]), {"name": "Garden", "folderTitle": "Garden"})

    def test_a_taken_name_is_refused_even_for_a_space_without_a_folder(self):
        self.assertEqual(self.plan_among("Home", None, "work", ["Work"]), {"taken": True})

    def test_a_leading_arc_prefix_typed_in_the_name_is_dropped(self):
        self.assertEqual(self.plan("Work", "Work", "Arc - Foo"), {"name": "Foo", "folderTitle": "Foo"})

    def test_a_dropped_arc_prefix_still_leaves_the_folder_its_own_prefix(self):
        self.assertEqual(self.plan("Work", "Arc - Work", "Arc - Foo"), {"name": "Foo", "folderTitle": "Arc - Foo"})

    def test_a_name_that_is_only_the_arc_prefix_changes_nothing(self):
        self.assertIsNone(self.plan("Work", "Work", "Arc - "))

    def test_the_same_name_after_dropping_the_arc_prefix_changes_nothing(self):
        self.assertIsNone(self.plan("Foo", "Foo", "Arc - Foo"))

    def test_the_arc_prefix_is_dropped_before_checking_taken_names(self):
        self.assertEqual(self.plan_among("Home", "Home", "Arc - Work", ["Work"]), {"taken": True})

    def test_spaces_before_a_typed_arc_prefix_do_not_keep_it(self):
        self.assertEqual(self.plan("Work", "Work", "  Arc - Foo"), {"name": "Foo", "folderTitle": "Foo"})

    def test_spaces_around_a_typed_arc_prefix_still_leave_the_folder_its_own_prefix(self):
        self.assertEqual(self.plan("Work", "Arc - Work", " Arc - Foo "), {"name": "Foo", "folderTitle": "Arc - Foo"})

    def test_the_same_name_after_trimming_and_dropping_the_arc_prefix_changes_nothing(self):
        self.assertIsNone(self.plan("Foo", "Foo", " Arc - Foo"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class SpaceEmoji(unittest.TestCase):
    def first(self, text):
        return js("workspaces.firstGrapheme(text)", text=text)

    def test_no_text_gives_no_emoji(self):
        self.assertEqual(self.first(""), "")
        self.assertEqual(self.first("   "), "")
        self.assertEqual(self.first(None), "")

    def test_the_first_character_is_kept(self):
        self.assertEqual(self.first("abc"), "a")
        self.assertEqual(self.first("\U0001F3A8x"), "\U0001F3A8")

    def test_a_family_emoji_joined_by_zero_width_joiners_stays_whole(self):
        self.assertEqual(self.first(" \U0001F468\u200d\U0001F469\u200d\U0001F467 hi"), "\U0001F468\u200d\U0001F469\u200d\U0001F467")

    def test_a_flag_stays_whole(self):
        self.assertEqual(self.first("\U0001F1EB\U0001F1F7"), "\U0001F1EB\U0001F1F7")

    def test_an_emoji_with_a_skin_tone_stays_whole(self):
        self.assertEqual(self.first("\U0001F44D\U0001F3FDok"), "\U0001F44D\U0001F3FD")


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class FindManager(unittest.TestCase):
    FAKE = DeleteSpace.FAKE

    def fake(self, body):
        return js("(() => {" + self.FAKE + body + "})()")

    def test_the_manager_is_the_export_that_has_removeWorkspace(self):
        out = self.fake("const found = workspaces.findManager(chunks); return [found === manager, typeof found?.removeWorkspace];")
        self.assertEqual(out, [True, "function"])

    def test_modules_that_do_not_mention_removeWorkspace_are_never_loaded(self):
        self.assertEqual(self.fake("workspaces.findManager(chunks); return calls;"), [])

    def test_no_manager_when_vivaldi_has_no_such_module(self):
        self.assertIsNone(js("workspaces.findManager({ push: ([a, b, run]) => run(Object.assign(() => ({}), { m: { 1: function () {} } })) })"))

    def test_no_manager_when_the_module_cannot_be_loaded(self):
        out = js("""workspaces.findManager({ push: ([a, b, run]) => run(Object.assign(() => { throw new Error('not ready'); },
          { m: { 1: function () { return "x.removeWorkspace(e,t)"; } } })) })""")
        self.assertIsNone(out)

    def test_no_manager_when_the_chunk_list_is_missing_or_broken(self):
        self.assertIsNone(js("workspaces.findManager(undefined)"))
        self.assertIsNone(js("workspaces.findManager(null)"))
        self.assertIsNone(js("workspaces.findManager({ push: () => { throw new Error('boom'); } })"))

    def test_the_remover_calls_the_managers_removeWorkspace(self):
        out = self.fake("const remove = workspaces.findRemover(chunks); remove(7, 42); return calls;")
        self.assertEqual(out, [[7, 42]])

    def test_no_remover_when_there_is_no_manager(self):
        self.assertIsNone(js("workspaces.findRemover(undefined)"))
        self.assertIsNone(js("workspaces.findRemover({ push: ([a, b, run]) => run(Object.assign(() => ({}), { m: { 1: function () {} } })) })"))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the workspaces' JavaScript")
class Resolve(unittest.TestCase):
    def test_the_default_space_always_exists(self):
        self.assertEqual(js("workspaces.resolve(0, [{ id: 5 }], 5)"), 0)

    def test_a_listed_space_is_kept(self):
        self.assertEqual(js("workspaces.resolve(5, [{ id: 5 }, { id: 6 }], 0)"), 5)

    def test_a_deleted_space_falls_back_to_the_active_one(self):
        self.assertEqual(js("workspaces.resolve(7, [{ id: 5 }], 5)"), 5)
        self.assertEqual(js("workspaces.resolve(7, null, 0)"), 0)

if __name__ == "__main__":
    unittest.main()

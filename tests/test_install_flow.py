import json
import os
import pathlib
import shutil
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import vivarc  # noqa: E402
from platforms import LINUX, WIN, fake_app, mac_only, windows_only  # noqa: E402

FAKE_DEFS = {"vivaldi": {"actions": {"default_mac": [{
    "COMMAND_NEW_TAB": {"shortcuts": ["meta+t"]},
    "COMMAND_SHOW_QUICK_COMMANDS": {"shortcuts": ["meta+t", "meta+e", "f2"]},
    "COMMAND_PAGE_COPY_URL": {"shortcuts": ["meta+c"]},
}], "default": [{
    "COMMAND_NEW_TAB": {"shortcuts": ["ctrl+t"]},
    "COMMAND_SHOW_QUICK_COMMANDS": {"shortcuts": ["ctrl+e", "f2"]},
    "COMMAND_COPY_SELECTION_TO_NOTE": {"shortcuts": ["ctrl+shift+c"]},
}]}}}
FAKE_DEFS["vivaldi"]["actions"]["default_linux"] = FAKE_DEFS["vivaldi"]["actions"]["default"]
NATIVE_DEFS = FAKE_DEFS["vivaldi"]["actions"]["default" if WIN else "default_linux" if LINUX else "default_mac"]
LAUNCHER = ".cmd" if WIN else ".command"


class InstallFlow(unittest.TestCase):
    """Runs install and uninstall against a fake Vivaldi app and data folder (a fresh-profile simulation)."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.app, res = fake_app(self.tmp)
        self.res = res
        with open(os.path.join(res, "prefs_definitions.json"), "w") as f:
            json.dump(FAKE_DEFS, f)
        with open(os.path.join(res, "window.html"), "w") as f:
            f.write("<html><body>\n</body></html>\n")
        self.data = os.path.join(self.tmp, "data")
        for name in ("Default", "Profile 1"):
            os.makedirs(os.path.join(self.data, name))
            with open(os.path.join(self.data, name, "Preferences"), "w") as f:
                json.dump({"vivaldi": {"toolbars": {"tabbar_before": ["TabButton", "Spacer"]}}}, f)
        with open(os.path.join(self.data, "Local State"), "w") as f:
            json.dump({"profile": {"info_cache": {"Default": {"name": "Me"}, "Profile 1": {"name": "Work"}}}}, f)
        self.home = os.path.join(self.tmp, "home")
        patches = [
            mock.patch.object(vivarc, "HOME_DIR", self.home),
            mock.patch.object(vivarc, "REMINDER_PLIST", os.path.join(self.tmp, "LaunchAgents", "reminder.plist")),
            mock.patch.object(vivarc, "launchctl"),
            mock.patch.object(vivarc, "UPDATE_COMMAND", os.path.join(self.tmp, "home", "Update Vivarc" + LAUNCHER)),
            mock.patch.object(vivarc, "LSREGISTER", "/usr/bin/true"),
            mock.patch.object(vivarc, "UPDATE_APP", os.path.join(self.tmp, "Applications", "Update Vivarc.app")),
            mock.patch.object(vivarc, "LEGACY_UPDATE_COMMAND", os.path.join(self.tmp, "Applications", "Update Vivarc.command")),
            mock.patch.object(vivarc, "UNINSTALL_COMMAND", os.path.join(self.tmp, "home", "Uninstall Vivarc" + LAUNCHER)),
            mock.patch.object(vivarc, "UNINSTALL_APP", os.path.join(self.tmp, "Applications", "Uninstall Vivarc.app")),
            # Windows: no real Start Menu shortcuts or scheduled tasks from the tests
            mock.patch.object(vivarc, "powershell", return_value=mock.Mock(returncode=0, stderr="")),
            mock.patch.object(vivarc, "schtasks", return_value=mock.Mock(returncode=0, stdout="", stderr="")),
            mock.patch.object(vivarc, "vivaldi_running", return_value=False),
            mock.patch.object(vivarc, "app_version", return_value="9.9.9"),
            mock.patch.object(vivarc, "ask", return_value=None),
            # never open the real System Settings pane from a test
            mock.patch.object(vivarc, "open_settings"),
            # Linux: no real systemd timer, desktop database or sudo prompt from the tests
            mock.patch.object(vivarc, "REMINDER_UNITS", os.path.join(self.tmp, "systemd")),
            mock.patch.object(vivarc, "systemctl", return_value=True),
            mock.patch.object(vivarc, "refresh_desktop_entries"),
            mock.patch.object(vivarc, "root_write", return_value=False),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def run_cli(self, *args):
        vivarc.main(["--app", self.app, "--data-dir", self.data, *args])

    def prefs(self, name):
        with open(os.path.join(self.data, name, "Preferences"), encoding="utf8") as f:
            return json.load(f)

    def read(self, path):
        with open(path, encoding="utf8") as f:
            return f.read()

    def test_install_configures_every_profile_and_injects_the_js(self):
        self.run_cli("install", "--no-peek")
        for name in ("Default", "Profile 1"):
            vivaldi = self.prefs(name)["vivaldi"]
            self.assertEqual(vivaldi["toolbars"]["tabbar_before"][-1], "AddressField")
            self.assertNotIn("Spacer", vivaldi["toolbars"]["tabbar_before"])
            self.assertNotIn("appearance", vivaldi)
            self.assertEqual(vivaldi["actions"][0]["COMMAND_NEW_TAB"]["shortcuts"], [])
        self.assertIn("vivarc.js", self.read(os.path.join(self.res, "window.html")))
        bundle = self.read(os.path.join(self.res, "vivarc.js"))
        self.assertIn("[vivarc] core started", bundle)
        self.assertIn(json.dumps(vivarc.KEYS[vivarc.PLATFORM]), bundle)  # the JS gets this platform's shortcuts
        self.assertFalse(os.path.exists(os.path.join(self.home, "css")))

    def test_running_install_twice_keeps_the_original_snapshot(self):
        self.run_cli("install", "--no-peek")
        self.run_cli("install", "--no-peek")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default")["vivaldi"]["toolbars"]["tabbar_before"], ["TabButton", "Spacer"])

    def test_uninstall_restores_prefs_flags_and_window_html(self):
        before = self.prefs("Default")
        self.run_cli("install", "--no-peek")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), before)
        self.assertNotIn("vivarc", self.read(os.path.join(self.res, "window.html")))
        self.assertFalse(os.path.exists(os.path.join(self.res, "vivarc.js")))

    def test_the_stylesheet_travels_inside_the_bundle(self):
        self.run_cli("install", "--no-peek")
        bundle = self.read(os.path.join(self.res, "vivarc.js"))
        self.assertIn(json.dumps(self.read(os.path.join(vivarc.HERE, "src", "css", "vivarc.css"))), bundle)

    def test_install_puts_the_guide_page_in_place_and_tells_the_js_its_url(self):
        self.run_cli("install", "--no-peek")
        page = os.path.join(self.home, "start", "index.html")
        self.assertTrue(os.path.exists(page))
        self.assertIn(json.dumps(pathlib.Path(page).as_uri()), self.read(os.path.join(self.res, "vivarc.js")))

    def test_uninstall_also_cleans_profiles_the_js_configured_on_its_own(self):
        self.run_cli("install", "--no-peek")
        # a profile created later and configured at runtime: Vivarc's keys, no snapshot
        os.makedirs(os.path.join(self.data, "Profile 2"))
        configured, _ = vivarc.patch_preferences({}, [NATIVE_DEFS[0]])
        with open(os.path.join(self.data, "Profile 2", "Preferences"), "w") as f:
            json.dump(configured, f)
        with open(os.path.join(self.data, "Local State"), "w") as f:
            json.dump({"profile": {"info_cache": {"Default": {}, "Profile 1": {}, "Profile 2": {}}}}, f)
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Profile 2"), {})

    def set_delays_at_runtime(self, name):
        """What the mod does while Vivaldi runs: it writes the auto-hide delays into the profile (11-autohide.js)."""
        prefs = self.prefs(name)
        prefs["vivaldi"]["biscuit"] = {"auto_hide_close_delay": 150, "auto_hide_closing_animation_speed": 150}
        with open(os.path.join(self.data, name, "Preferences"), "w") as f:
            json.dump(prefs, f)

    def test_uninstall_removes_the_auto_hide_delays_the_mod_set_while_vivaldi_ran(self):
        before = self.prefs("Default")
        self.run_cli("install", "--no-peek")
        self.set_delays_at_runtime("Default")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), before)

    def test_uninstall_puts_back_an_auto_hide_delay_the_user_had_set(self):
        mine = {"vivaldi": {"biscuit": {"auto_hide_close_delay": 400}}}
        with open(os.path.join(self.data, "Default", "Preferences"), "w") as f:
            json.dump(mine, f)
        self.run_cli("install", "--no-peek")
        self.set_delays_at_runtime("Default")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), mine)

    def forget_delays_in_snapshot(self):
        """An install from before Vivarc touched the delays: they are not in its snapshot."""
        state = vivarc.load_state()
        for snap in state["profiles"].values():
            for key in ("vivaldi.biscuit.auto_hide_close_delay", "vivaldi.biscuit.auto_hide_closing_animation_speed"):
                snap.pop(key, None)
        vivarc.save_state(state)

    def test_an_update_of_an_older_install_still_lets_uninstall_remove_the_delays(self):
        before = self.prefs("Default")
        self.run_cli("install", "--no-peek")
        self.forget_delays_in_snapshot()
        self.run_cli("install", "--no-peek")
        self.set_delays_at_runtime("Default")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), before)

    def test_apply_on_an_older_install_still_lets_uninstall_remove_the_delays(self):
        before = self.prefs("Default")
        self.run_cli("install", "--no-peek")
        self.forget_delays_in_snapshot()
        self.run_cli("apply")  # git pull, then apply: no install in between
        self.set_delays_at_runtime("Default")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), before)

    def test_apply_on_an_older_install_keeps_a_delay_the_user_had_set(self):
        self.run_cli("install", "--no-peek")
        self.forget_delays_in_snapshot()
        mine = self.prefs("Profile 1")
        mine["vivaldi"]["biscuit"] = {"auto_hide_close_delay": 400}
        with open(os.path.join(self.data, "Profile 1", "Preferences"), "w") as f:
            json.dump(mine, f)
        self.run_cli("apply")
        self.set_delays_at_runtime("Profile 1")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Profile 1")["vivaldi"]["biscuit"], {"auto_hide_close_delay": 400})

    def test_apply_does_not_replace_a_delay_already_in_the_snapshot(self):
        before = self.prefs("Default")
        self.run_cli("install", "--no-peek")
        self.set_delays_at_runtime("Default")  # the mod has run: the profile now holds its 150 ms
        self.run_cli("apply")
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Default"), before)

    def test_apply_skips_a_profile_whose_preferences_cannot_be_read(self):
        before = self.prefs("Profile 1")
        self.run_cli("install", "--no-peek")
        self.forget_delays_in_snapshot()
        with open(os.path.join(self.data, "Default", "Preferences"), "w") as f:
            f.write("{broken")
        with open(os.path.join(self.res, "window.html"), "w") as f:
            f.write("<html><body>\n</body></html>\n")  # a Vivaldi update removed the mod
        with mock.patch.object(vivarc, "warn") as warn:
            self.run_cli("apply")
        self.assertIn("Default", warn.call_args[0][0])
        with open(os.path.join(self.res, "window.html")) as f:
            self.assertIn("vivarc", f.read())
        self.set_delays_at_runtime("Profile 1")
        os.remove(os.path.join(self.data, "Default", "Preferences"))
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Profile 1"), before)

    def test_uninstall_removes_the_delays_from_a_profile_the_js_configured_on_its_own(self):
        self.run_cli("install", "--no-peek")
        os.makedirs(os.path.join(self.data, "Profile 2"))
        configured, _ = vivarc.patch_preferences({}, [NATIVE_DEFS[0]])
        configured["vivaldi"]["biscuit"] = {"auto_hide_close_delay": 150, "auto_hide_closing_animation_speed": 150}
        with open(os.path.join(self.data, "Profile 2", "Preferences"), "w") as f:
            json.dump(configured, f)
        with open(os.path.join(self.data, "Local State"), "w") as f:
            json.dump({"profile": {"info_cache": {"Default": {}, "Profile 1": {}, "Profile 2": {}}}}, f)
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Profile 2"), {})

    def test_uninstall_leaves_an_unconfigured_profile_alone(self):
        self.run_cli("install", "--no-peek")
        os.makedirs(os.path.join(self.data, "Profile 2"))
        plain = {"vivaldi": {"tabs": {"bar": {"position": 0}}}}
        with open(os.path.join(self.data, "Profile 2", "Preferences"), "w") as f:
            json.dump(plain, f)
        with open(os.path.join(self.data, "Local State"), "w") as f:
            json.dump({"profile": {"info_cache": {"Default": {}, "Profile 1": {}, "Profile 2": {}}}}, f)
        self.run_cli("uninstall")
        self.assertEqual(self.prefs("Profile 2"), plain)

    def test_apply_alone_also_puts_the_guide_page_in_place(self):
        self.run_cli("apply")
        self.assertTrue(os.path.exists(os.path.join(self.home, "start", "index.html")))

    def test_install_changes_nothing_when_the_system_refuses_write_access(self):
        before = self.prefs("Default")
        with mock.patch.object(vivarc, "can_write", return_value=False):
            with self.assertRaises(SystemExit):
                self.run_cli("install", "--no-peek")
        # Only macOS has a settings page to open: Windows gives an administrator hint, Linux asks for the sudo password.
        self.assertEqual(vivarc.open_settings.call_count, 0 if WIN or LINUX else 1)
        self.assertEqual(self.prefs("Default"), before)
        self.assertFalse(os.path.exists(os.path.join(self.home, "state.json")))
        self.assertFalse(os.path.exists(os.path.join(self.home, "peek")))

    def test_apply_works_while_vivaldi_is_open_and_says_to_restart(self):
        with mock.patch.object(vivarc, "vivaldi_running", return_value=True):
            self.run_cli("apply")
        res = self.res
        self.assertTrue(os.path.exists(os.path.join(res, "vivarc.js")))

    def test_apply_overwrites_a_read_only_bundle_left_by_an_earlier_run(self):
        self.run_cli("install", "--no-peek")
        bundle = os.path.join(self.res, "vivarc.js")
        os.chmod(bundle, 0o444)
        self.run_cli("apply")
        self.assertIn("[vivarc] core started", self.read(bundle))

    def test_install_leaves_a_double_clickable_update_script_and_uninstall_removes_it(self):
        self.run_cli("install", "--no-peek")
        self.assertTrue(os.path.exists(vivarc.UPDATE_COMMAND))
        self.run_cli("uninstall")
        self.assertFalse(os.path.exists(vivarc.UPDATE_COMMAND))

    @mac_only
    def test_install_leaves_a_dockable_app_and_uninstall_removes_it(self):
        self.run_cli("install", "--no-peek")
        self.assertTrue(os.path.exists(os.path.join(vivarc.UPDATE_APP, "Contents", "Info.plist")))
        self.run_cli("uninstall")
        self.assertFalse(os.path.exists(vivarc.UPDATE_APP))

    @mac_only
    def test_install_leaves_an_uninstall_app_that_runs_uninstall_and_uninstall_removes_it(self):
        self.run_cli("install", "--no-peek")
        self.assertTrue(os.path.exists(os.path.join(vivarc.UNINSTALL_APP, "Contents", "Info.plist")))
        with open(vivarc.UNINSTALL_COMMAND) as f:
            script = f.read()
        self.assertIn("vivarc.py", script)
        self.assertIn(" uninstall\n", script)
        self.assertTrue(os.access(vivarc.UNINSTALL_COMMAND, os.X_OK))
        self.run_cli("uninstall")
        self.assertFalse(os.path.exists(vivarc.UNINSTALL_APP))
        self.assertFalse(os.path.exists(vivarc.UNINSTALL_COMMAND))

    def test_install_removes_the_script_that_older_versions_left_in_the_applications_folder(self):
        vivarc.write_update_command(vivarc.LEGACY_UPDATE_COMMAND)
        self.run_cli("install", "--no-peek")
        self.assertFalse(os.path.exists(vivarc.LEGACY_UPDATE_COMMAND))

    @mac_only
    def test_install_only_turns_the_reminder_on_when_the_user_says_yes(self):
        self.run_cli("install", "--no-peek")
        self.assertFalse(os.path.exists(vivarc.REMINDER_PLIST))
        with mock.patch.object(vivarc, "ask", return_value="y"):
            self.run_cli("install", "--no-peek")
        self.assertTrue(os.path.exists(vivarc.REMINDER_PLIST))
        self.run_cli("uninstall")
        self.assertFalse(os.path.exists(vivarc.REMINDER_PLIST))

    @windows_only
    def test_windows_install_adds_start_menu_shortcuts_and_the_reapply_task_and_uninstall_removes_them(self):
        self.run_cli("install", "--no-peek")
        script = self.read(vivarc.UNINSTALL_COMMAND)
        self.assertTrue(script.startswith("@echo off"))
        self.assertIn(" uninstall", script)
        shortcuts = [c.args[1]["VIVARC_LNK"] for c in vivarc.powershell.call_args_list if "VIVARC_LNK" in c.args[1]]
        self.assertEqual(shortcuts, [vivarc.UPDATE_APP, vivarc.UNINSTALL_APP])
        created = [c.args for c in vivarc.schtasks.call_args_list if c.args[0] == "/Create"]
        self.assertEqual(len(created), 1)
        self.assertIn(vivarc.REMINDER_TASK, created[0])
        self.assertIn("remind", created[0][-1])
        self.run_cli("uninstall")
        self.assertIn(("/Delete", "/F", "/TN", vivarc.REMINDER_TASK), [c.args for c in vivarc.schtasks.call_args_list])
        self.assertFalse(os.path.exists(vivarc.UNINSTALL_COMMAND))

    def test_refuses_to_run_while_vivaldi_is_open(self):
        with mock.patch.object(vivarc, "vivaldi_running", return_value=True):
            with self.assertRaises(SystemExit):
                self.run_cli("install", "--no-peek")


if __name__ == "__main__":
    unittest.main()

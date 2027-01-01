"""Linux support. IS_LINUX is switched on, so it runs on macOS too; what needs POSIX users, modes or bash skips on Windows."""
import configparser
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import vivarc  # noqa: E402
from platforms import posix_only, use_keys  # noqa: E402

LINUX_DEFAULTS = {  # an excerpt of Vivaldi 8.3's "default_linux" actions
    "COMMAND_NEW_TAB": {"shortcuts": ["ctrl+t"]},
    "COMMAND_EXIT": {"shortcuts": ["ctrl+q"]},
    "COMMAND_SAVE_PAGE": {"shortcuts": ["ctrl+s"]},
    "COMMAND_COPY_SELECTION_TO_NOTE": {"shortcuts": ["ctrl+shift+c"]},
    "COMMAND_PAGE_COPY_URL": {"shortcuts": []},
    "COMMAND_PAGE_BACK": {"shortcuts": ["alt+left", "ctrl+left", "backspace", "z"]},
}
WINDOW_HTML = "<html><body>\n</body></html>\n"


def write(path, text, mode=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(text)
    if mode is not None:
        os.chmod(path, mode)
    return path


def read(path):
    with open(path, encoding="utf8") as f:
        return f.read()


class LinuxCase(unittest.TestCase):
    def setUp(self):
        self.tmp = os.path.realpath(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.patch("IS_WIN", False)
        self.patch("IS_LINUX", True)
        self.patch("PLATFORM", "linux")
        use_keys(self, "linux")
        # Never reach the real machine, even when a Linux branch is missing and the macOS code runs instead.
        self.patch("launchctl")
        self.patch("REMINDER_PLIST", os.path.join(self.tmp, "LaunchAgents", "reminder.plist"))
        self.patch("LSREGISTER", "/usr/bin/true")
        self.patch("REMINDER_UNITS", os.path.join(self.tmp, "no-units"))

    def patch(self, name, *args, **kwargs):
        p = mock.patch.object(vivarc, name, *args, **kwargs)
        self.addCleanup(p.stop)
        return p.start()

    def install_vivaldi(self, name="vivaldi"):
        app = os.path.join(self.tmp, "opt", name)
        write(os.path.join(app, "resources", "vivaldi", "window.html"), WINDOW_HTML)
        return app


class Paths(LinuxCase):
    def test_the_ui_is_in_resources_vivaldi(self):
        self.assertEqual(vivarc.resources_dir("/opt/vivaldi"), os.path.join("/opt/vivaldi", "resources", "vivaldi"))

    def test_stable_is_picked_first_then_snapshot_and_stable_when_neither_is_there(self):
        stable, snapshot = os.path.join(self.tmp, "opt", "vivaldi"), os.path.join(self.tmp, "opt", "vivaldi-snapshot")
        self.patch("LINUX_APPS", (stable, snapshot))
        self.assertEqual(vivarc.linux_app(), stable)
        self.install_vivaldi("vivaldi-snapshot")
        self.assertEqual(vivarc.linux_app(), snapshot)
        self.install_vivaldi("vivaldi")
        self.assertEqual(vivarc.linux_app(), stable)

    def test_each_channel_has_its_own_profile_folder(self):
        with mock.patch.dict(os.environ, {"XDG_CONFIG_HOME": "/cfg"}):
            os.environ.pop("VIVARC_DATA_DIR", None)
            self.assertEqual(vivarc.linux_data_dir("/opt/vivaldi"), os.path.join("/cfg", "vivaldi"))
            self.assertEqual(vivarc.linux_data_dir("/opt/vivaldi-snapshot"), os.path.join("/cfg", "vivaldi-snapshot"))
            os.environ["VIVARC_DATA_DIR"] = "/mine"
            self.assertEqual(vivarc.linux_data_dir("/opt/vivaldi"), "/mine")

    def test_without_xdg_config_home_profiles_are_under_dot_config(self):
        with mock.patch.dict(os.environ), mock.patch.object(vivarc, "HOME", "/home/me"):
            os.environ.pop("XDG_CONFIG_HOME", None)
            os.environ.pop("VIVARC_DATA_DIR", None)
            self.assertEqual(vivarc.linux_data_dir("/opt/vivaldi"), os.path.join("/home/me", ".config", "vivaldi"))

    @posix_only
    def test_the_app_can_be_given_as_the_command_on_the_path(self):
        app = self.install_vivaldi()
        launcher = write(os.path.join(app, "vivaldi"), "#!/bin/sh\n", 0o755)
        link = os.path.join(self.tmp, "vivaldi-stable")
        os.symlink(launcher, link)
        self.assertEqual(vivarc.linux_app_dir(link), app)
        self.assertEqual(vivarc.linux_app_dir(launcher), app)
        self.assertEqual(vivarc.linux_app_dir(app), app)

    @posix_only
    def test_the_version_comes_from_the_browser_binary(self):
        app = self.install_vivaldi()
        self.assertEqual(vivarc.app_version(app), "unknown")
        write(os.path.join(app, "vivaldi-bin"), "#!/bin/sh\necho 'Vivaldi 8.3.4191.69 '\n", 0o755)
        self.assertEqual(vivarc.app_version(app), "8.3.4191.69")


@posix_only
class Running(LinuxCase):
    def process(self, pid, comm, cmdline):
        write(os.path.join(self.tmp, "proc", str(pid), "comm"), comm + "\n")
        write(os.path.join(self.tmp, "proc", str(pid), "cmdline"), cmdline)

    def pids(self):
        return vivarc.linux_vivaldi_pids(os.path.join(self.tmp, "proc"))

    def test_only_the_browser_process_counts(self):
        self.process(1, "systemd", "/sbin/init\0")
        self.process(20, "vivaldi-bin", "/opt/vivaldi/vivaldi-bin\0--no-first-run\0")
        self.process(21, "vivaldi-bin", "/opt/vivaldi/vivaldi-bin\0--type=renderer\0")
        self.process(22, "vivaldi-bin", "/opt/vivaldi/vivaldi-bin --type=gpu-process --x")  # Chromium rewrites some titles
        self.process(23, "vivaldi-bin", "")  # already dead, waiting for its parent to read the exit code
        write(os.path.join(self.tmp, "proc", "uptime"), "1")
        self.assertEqual(self.pids(), [20])

    def test_nothing_running(self):
        self.process(1, "systemd", "/sbin/init\0")
        self.assertEqual(self.pids(), [])

    def test_another_users_vivaldi_is_left_alone(self):
        self.process(20, "vivaldi-bin", "/opt/vivaldi/vivaldi-bin\0")
        with mock.patch("os.getuid", return_value=os.getuid() + 1):
            self.assertEqual(self.pids(), [])

    def test_quitting_asks_the_browser_process_to_end(self):
        running = [[20], []]
        self.patch("linux_vivaldi_pids", side_effect=lambda *a: running.pop(0) if running else [])
        with mock.patch("os.kill") as kill, mock.patch("subprocess.run") as run:
            vivarc.quit_vivaldi()
        run.assert_not_called()
        kill.assert_called_once_with(20, 15)  # SIGTERM, which ends the session cleanly; never SIGKILL


class Keys(LinuxCase):
    def setUp(self):
        super().setUp()
        self.new, self.snap = vivarc.patch_preferences({}, [LINUX_DEFAULTS])
        self.actions = self.new["vivaldi"]["actions"][0]

    def shortcuts(self, name):
        return self.actions[name]["shortcuts"]

    def test_spaces_use_alt_shift_arrows_because_gnome_keeps_ctrl_alt_arrows(self):
        self.assertEqual(self.shortcuts("COMMAND_WORKSPACE_SWITCH_BACK_ORDER"), ["alt+shift+left"])
        self.assertEqual(self.shortcuts("COMMAND_WORKSPACE_SWITCH_FORWARD_ORDER"), ["alt+shift+right"])

    def test_profiles_use_alt_shift_up_down_and_numbers(self):
        keys = vivarc.KEYS["linux"]
        self.assertEqual((keys["profilePrev"], keys["profileNext"], keys["profileMods"]), ("alt+shift+up", "alt+shift+down", "alt+shift"))

    def test_the_other_keys_are_those_of_windows(self):
        for name in ("commandBar", "copyUrl", "toggleSidebar", "spaceNew", "tabNext", "tabPrev", "editAddress"):
            self.assertEqual(vivarc.KEYS["linux"][name], vivarc.KEYS["win"][name], name)
        self.assertEqual(self.shortcuts("COMMAND_NEW_TAB"), [])
        self.assertEqual(self.shortcuts("COMMAND_SAVE_PAGE"), [])
        self.assertEqual(self.shortcuts("COMMAND_PAGE_COPY_URL"), ["ctrl+shift+c"])

    def test_vivaldis_own_linux_keys_stay(self):
        self.assertEqual(self.shortcuts("COMMAND_EXIT"), ["ctrl+q"])
        self.assertEqual(self.shortcuts("COMMAND_PAGE_BACK"), ["alt+left", "ctrl+left", "backspace", "z"])

    def test_uninstall_gives_an_untouched_profile_back(self):
        self.assertEqual(vivarc.restore_preferences(self.new, self.snap), {})

    def test_the_defaults_read_are_those_for_linux(self):
        defs = {"vivaldi": {"actions": {"default": [{"W": 1}], "default_mac": [{"M": 1}], "default_linux": [{"L": 1}]}}}
        write(os.path.join(self.tmp, "res", "prefs_definitions.json"), json.dumps(defs))
        self.assertEqual(vivarc.default_actions(os.path.join(self.tmp, "res")), [{"L": 1}])


@posix_only
class Flow(LinuxCase):
    """install, apply and uninstall against a Vivaldi whose folder only 'root' can write: a fake sudo unlocks it for
    the one command it runs, and refuses when `deny` exists."""

    def setUp(self):
        super().setUp()
        self.app = self.install_vivaldi()
        self.res = os.path.join(self.app, "resources", "vivaldi")
        write(os.path.join(self.res, "prefs_definitions.json"),
              json.dumps({"vivaldi": {"actions": {"default": [{}], "default_mac": [{}], "default_linux": [LINUX_DEFAULTS]}}}))
        self.data = os.path.join(self.tmp, "config", "vivaldi")
        write(os.path.join(self.data, "Default", "Preferences"), '{"vivaldi":{"tabs":{"bar":{"width":200}}}}')  # compact, as Vivaldi writes it
        write(os.path.join(self.data, "Local State"), json.dumps({"profile": {"info_cache": {"Default": {"name": "Me"}}}}))
        self.home = os.path.join(self.tmp, "home", ".vivarc")
        self.entries = os.path.join(self.tmp, "home", "applications")
        self.units = os.path.join(self.tmp, "home", "systemd")
        self.sudo_log, self.deny = os.path.join(self.tmp, "sudo.log"), os.path.join(self.tmp, "deny")
        self.deny_next = os.path.join(self.tmp, "deny-next")  # lets one command through, then refuses
        sudo = write(os.path.join(self.tmp, "bin", "sudo"),
                     f"#!/bin/bash\necho \"$*\" >> '{self.sudo_log}'\n[ ! -e '{self.deny}' ] || exit 1\n"
                     f"[ ! -e '{self.deny_next}' ] || mv '{self.deny_next}' '{self.deny}'\n"
                     f"chmod 755 '{self.res}'\n\"$@\"\nstatus=$?\nchmod 555 '{self.res}'\nexit $status\n", 0o755)
        p = mock.patch.dict(os.environ, {"PATH": os.path.dirname(sudo) + os.pathsep + os.environ["PATH"]})
        p.start()
        self.addCleanup(p.stop)
        self.patch("HOME_DIR", self.home)
        self.patch("UPDATE_COMMAND", os.path.join(self.home, "update-vivarc.sh"))
        self.patch("UNINSTALL_COMMAND", os.path.join(self.home, "uninstall-vivarc.sh"))
        self.patch("LEGACY_UPDATE_COMMAND", os.path.join(self.home, "never.command"))
        self.patch("UPDATE_APP", os.path.join(self.entries, "vivarc-update.desktop"))
        self.patch("UNINSTALL_APP", os.path.join(self.entries, "vivarc-uninstall.desktop"))
        self.patch("REMINDER_UNITS", self.units)
        self.patch("check_not_root")
        self.patch("vivaldi_running", return_value=False)
        self.patch("open_settings")
        self.ask = self.patch("ask", return_value=None)
        self.systemctl = self.patch("systemctl", return_value=True)
        self.patch("refresh_desktop_entries")
        os.chmod(self.res, 0o555)
        self.addCleanup(lambda: os.path.exists(self.res) and os.chmod(self.res, 0o755))

    def cli(self, *args):
        return self.main("--app", self.app, "--data-dir", self.data, *args)

    def main(self, *args):
        out, err = io.StringIO(), io.StringIO()
        code = 0
        with redirect_stdout(out), redirect_stderr(err):
            try:
                vivarc.main(list(args))
            except SystemExit as stop:
                code = stop.code
        return code, out.getvalue() + err.getvalue()

    def snapshot(self):
        return {os.path.relpath(os.path.join(folder, name), self.tmp): read(os.path.join(folder, name))
                for top in (self.res, self.data) for folder, _, names in os.walk(top) for name in names}

    def test_install_writes_the_ui_through_sudo_and_everything_else_as_you(self):
        code, out = self.cli("install", "--no-peek")
        self.assertEqual(code, 0, out)
        self.assertIn('<script src="vivarc.js"></script>', read(os.path.join(self.res, "window.html")))
        bundle = os.path.join(self.res, "vivarc.js")
        self.assertIn('"platform": "linux"', read(bundle).split("\n", 1)[0])
        self.assertEqual(stat.S_IMODE(os.stat(bundle).st_mode), 0o644)  # every user's Vivaldi must be able to read it
        self.assertEqual(sorted(os.listdir(self.res)), ["prefs_definitions.json", "vivarc.js", "window.html"])
        prefs = json.loads(read(os.path.join(self.data, "Default", "Preferences")))
        self.assertEqual(prefs["vivaldi"]["actions"][0]["COMMAND_NEW_TAB"]["shortcuts"], [])
        self.assertNotIn(self.data, read(self.sudo_log))  # root never touches the profile

    def test_uninstall_puts_every_file_back(self):
        before = self.snapshot()
        self.cli("install", "--no-peek")
        code, out = self.cli("uninstall")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(os.listdir(self.entries), [])
        self.assertFalse(os.path.exists(vivarc.UPDATE_COMMAND))
        self.assertFalse(os.path.exists(vivarc.UNINSTALL_COMMAND))

    def test_a_refused_password_changes_nothing(self):
        before = self.snapshot()
        write(self.deny, "")
        code, out = self.cli("install", "--no-peek")
        self.assertEqual(code, 1)
        self.assertIn("nothing was changed", out.lower())
        self.assertEqual(self.snapshot(), before)
        self.assertFalse(os.path.exists(self.home))

    def test_a_refused_password_at_uninstall_keeps_vivarc_whole(self):
        self.cli("install", "--no-peek")
        installed = self.snapshot()
        self.assertIn(os.path.join("opt", "vivaldi", "resources", "vivaldi", "vivarc.js"), installed)
        write(self.deny, "")
        code, out = self.cli("uninstall")
        self.assertEqual(code, 1)
        self.assertEqual(self.snapshot(), installed)

    # sudo can be set to ask every time, so the second command can be refused after the first went through
    def test_a_second_password_refused_at_install_changes_nothing(self):
        before = self.snapshot()
        write(self.deny_next, "")
        code, _ = self.cli("install", "--no-peek")
        self.assertEqual(code, 1)
        self.assertEqual(self.snapshot(), before)

    def test_a_second_password_refused_at_uninstall_keeps_vivarc_whole(self):
        self.cli("install", "--no-peek")
        installed = self.snapshot()
        write(self.deny_next, "")
        code, _ = self.cli("uninstall")
        self.assertEqual(code, 1)
        self.assertEqual(self.snapshot(), installed)
        self.assertTrue(os.path.exists(vivarc.UNINSTALL_COMMAND))

    def test_uninstall_works_after_vivaldi_itself_was_removed(self):
        prefs = os.path.join(self.data, "Default", "Preferences")
        before = read(prefs)
        self.cli("install", "--no-peek")
        os.chmod(self.res, 0o755)
        shutil.rmtree(self.app)
        code, out = self.cli("uninstall", "--purge")
        self.assertEqual(code, 0, out)
        self.assertEqual(read(prefs), before)
        self.assertEqual(os.listdir(self.entries), [])
        self.assertFalse(os.path.exists(self.home))

    def second_vivaldi(self):
        """The snapshot channel next to the stable one: you own its folder, and its profile has another width."""
        app = self.install_vivaldi("vivaldi-snapshot")
        shutil.copy(os.path.join(self.res, "prefs_definitions.json"), os.path.join(app, "resources", "vivaldi"))
        data = os.path.join(self.tmp, "config", "vivaldi-snapshot")
        prefs = write(os.path.join(data, "Default", "Preferences"), '{"vivaldi":{"tabs":{"bar":{"width":400}}}}')
        shutil.copy(os.path.join(self.data, "Local State"), data)
        return app, data, prefs

    def test_vivarc_is_on_one_vivaldi_at_a_time(self):
        app, data, prefs = self.second_vivaldi()
        self.cli("install", "--no-peek")
        installed = self.snapshot()
        for command in (["install", "--no-peek"], ["apply"], ["uninstall"]):
            with self.subTest(command[0]):
                code, out = self.main("--app", app, "--data-dir", data, *command)
                self.assertEqual(code, 1)
                self.assertIn(self.app, out)  # where it is
                self.assertIn("uninstall", out)  # and how to move it
                self.assertEqual(read(prefs), '{"vivaldi":{"tabs":{"bar":{"width":400}}}}')
                self.assertEqual(self.snapshot(), installed)

    def test_moving_to_the_other_vivaldi_gives_each_its_own_settings_back(self):
        before = self.snapshot()
        app, data, prefs = self.second_vivaldi()
        self.cli("install", "--no-peek")
        self.cli("uninstall")
        code, out = self.main("--app", app, "--data-dir", data, "install", "--no-peek")
        self.assertEqual(code, 0, out)
        self.assertNotEqual(read(prefs), '{"vivaldi":{"tabs":{"bar":{"width":400}}}}')
        code, out = self.main("--app", app, "--data-dir", data, "uninstall")
        self.assertEqual(code, 0, out)
        self.assertEqual(read(prefs), '{"vivaldi":{"tabs":{"bar":{"width":400}}}}')
        self.assertEqual({k: v for k, v in self.snapshot().items() if k in before}, before)

    def test_without_app_it_acts_on_the_vivaldi_it_is_installed_on(self):
        app, data, prefs = self.second_vivaldi()
        self.patch("DEFAULT_APP", self.app)  # the stable one is found first
        before = self.snapshot()
        self.main("--app", app, "--data-dir", data, "install", "--no-peek")
        self.assertIn(app, read(vivarc.UPDATE_COMMAND))
        code, out = self.main("uninstall")
        self.assertEqual(code, 0, out)
        self.assertEqual(read(prefs), '{"vivaldi":{"tabs":{"bar":{"width":400}}}}')
        self.assertFalse(os.path.exists(os.path.join(app, "resources", "vivaldi", "vivarc.js")))
        self.assertEqual(self.snapshot(), before)

    def test_without_sudo_on_the_system_it_says_so_and_changes_nothing(self):
        before = self.snapshot()
        with mock.patch("shutil.which", return_value=None):
            code, out = self.cli("install", "--no-peek")
        self.assertEqual(code, 1)
        self.assertIn("sudo", out)
        self.assertIn("nothing was changed", out.lower())
        self.assertEqual(self.snapshot(), before)

    def test_a_vivaldi_folder_you_own_needs_no_sudo(self):
        os.chmod(self.res, 0o755)
        code, out = self.cli("install", "--no-peek")
        self.assertEqual(code, 0, out)
        self.assertTrue(os.path.exists(os.path.join(self.res, "vivarc.js")))
        self.assertFalse(os.path.exists(self.sudo_log))

    def test_apply_comes_back_after_a_vivaldi_update(self):
        self.cli("install", "--no-peek")
        os.chmod(self.res, 0o755)
        write(os.path.join(self.res, "window.html"), WINDOW_HTML)  # the package brought its own file back
        os.chmod(self.res, 0o555)
        self.assertTrue(vivarc.needs_reapply(self.res))
        code, out = self.cli("apply")
        self.assertEqual(code, 0, out)
        self.assertFalse(vivarc.needs_reapply(self.res))

    def test_the_end_of_the_install_points_to_the_app_menu(self):
        _, out = self.cli("install", "--no-peek")
        self.assertIn("app menu", out)
        for word in ("Finder", "Dock", "Start Menu", "macOS"):
            self.assertNotIn(word, out)

    def test_the_reminder_is_only_set_up_when_you_say_yes_and_uninstall_removes_it(self):
        self.cli("install", "--no-peek")
        self.assertFalse(os.path.exists(self.units))
        self.ask.return_value = "y"
        self.cli("install", "--no-peek")
        self.assertEqual(sorted(os.listdir(self.units)), ["vivarc-reminder.service", "vivarc-reminder.timer"])
        self.cli("uninstall")
        self.assertEqual(os.listdir(self.units), [])
        self.assertIn(mock.call("disable", "--now", "vivarc-reminder.timer"), self.systemctl.call_args_list)


class Sandboxed(LinuxCase):
    def setUp(self):
        super().setUp()
        self.patch("check_not_root")
        self.patch("vivaldi_running", return_value=False)
        self.flatpak, self.snap = os.path.join(self.tmp, "flatpak"), os.path.join(self.tmp, "snap", "vivaldi")
        self.patch("LINUX_SANDBOXES", {"Flatpak": (self.flatpak,), "Snap": (self.snap,)})

    def install(self, app):
        err = io.StringIO()
        with redirect_stderr(err), redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
            vivarc.main(["--app", app, "install", "--dry-run"])
        return err.getvalue()

    def test_a_flatpak_or_snap_vivaldi_is_named_with_what_to_install_instead(self):
        for name, folder in (("Flatpak", self.flatpak), ("Snap", self.snap)):
            os.makedirs(folder)
            message = self.install(os.path.join(self.tmp, "opt", "vivaldi"))
            self.assertIn(name, message)
            self.assertIn("read-only", message)
            self.assertIn("vivaldi.com", message)
            os.rmdir(folder)

    def test_pointing_at_the_snap_itself_is_refused_too(self):
        app = os.path.join(self.snap, "current", "opt", "vivaldi")
        os.makedirs(os.path.join(app, "resources", "vivaldi"))
        self.assertIn("Snap", self.install(app))

    def test_no_vivaldi_at_all_is_the_usual_message(self):
        message = self.install(os.path.join(self.tmp, "opt", "vivaldi"))
        self.assertIn("Vivaldi not found", message)
        self.assertNotIn("Flatpak", message)


@posix_only
class Launcher(LinuxCase):
    def setUp(self):
        super().setUp()
        self.app = os.path.join(self.tmp, "my apps", "vivaldi")
        self.log = os.path.join(self.tmp, "log")
        self.bin = os.path.join(self.tmp, "bin")
        here = os.path.join(self.tmp, "it's here")
        write(os.path.join(here, "vivarc.py"), f"import os, sys\nopen({self.log!r}, 'a').write('ran ' + '|'.join(sys.argv[1:]) + '\\n')\n"
                                               "sys.exit(int(os.environ.get('EXIT', 0)))\n")
        self.patch("HERE", here)
        self.command = os.path.join(self.tmp, "update-vivarc.sh")
        vivarc.write_update_command(self.command, self.app, "/data dir")

    def tool(self, name, script):
        write(os.path.join(self.bin, name), f"#!/bin/bash\n{script}\n", 0o755)

    def run_script(self, *args, **env):
        return subprocess.run(["/bin/bash", self.command, *args], stdin=subprocess.DEVNULL, capture_output=True, text=True,
                              env={"PATH": self.bin + ":/usr/bin:/bin", "HOME": self.tmp, **env}, timeout=30)

    def logged(self):
        return read(self.log).splitlines() if os.path.exists(self.log) else []

    def test_inside_a_terminal_it_updates_with_the_same_app_and_data_then_reopens_vivaldi(self):
        write(os.path.join(self.app, "vivaldi"), "#!/bin/bash\n", 0o755)
        self.tool("setsid", f"echo \"setsid $*\" >> '{self.log}'")
        result = self.run_script("--in-terminal")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.logged(), [f"ran --app|{self.app}|--data-dir|/data dir|update", f"setsid -f {self.app}/vivaldi"])

    def test_the_exit_code_is_kept(self):
        self.assertEqual(self.run_script("--in-terminal", EXIT="3").returncode, 3)

    def test_from_the_app_menu_it_opens_a_terminal_on_itself_once(self):
        self.tool("xdg-terminal-exec", f"echo \"term $*\" >> '{self.log}'")
        self.run_script("vivarc://update")
        self.assertEqual(self.logged(), [f"term {self.command} --in-terminal"])

    def test_without_any_terminal_it_tells_you_and_runs_nothing(self):
        self.tool("notify-send", f"echo \"note $*\" >> '{self.log}'")
        script = read(self.command)
        names = re.findall(r"^  '?([\w-]+)", script.split("TERMINALS=(")[1].split(")")[0], re.M)
        self.assertIn("gnome-terminal", names)
        self.assertIn("konsole", names)
        if any(shutil.which(n, path="/usr/bin:/bin") for n in names):
            self.skipTest("this machine has a terminal in /usr/bin")
        result = self.run_script()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(len(self.logged()), 1)
        self.assertIn("note", self.logged()[0])

    def test_the_script_is_ours_and_executable(self):
        self.assertIn(vivarc.UPDATE_MARK, read(self.command))
        self.assertTrue(os.access(self.command, os.X_OK))


class DesktopEntry(LinuxCase):
    def setUp(self):
        super().setUp()
        self.refresh = self.patch("refresh_desktop_entries")
        self.path = os.path.join(self.tmp, "applications", "vivarc-update.desktop")

    def entry(self):
        parser = configparser.ConfigParser(interpolation=None)
        parser.optionxform = str
        parser.read(self.path, encoding="utf8")
        return dict(parser["Desktop Entry"])

    def test_the_update_entry_answers_the_vivarc_link(self):
        vivarc.write_update_app(self.path, "/home/me/.vivarc/update-vivarc.sh", scheme="vivarc")
        entry = self.entry()
        self.assertEqual(entry["Type"], "Application")
        self.assertEqual(entry["Name"], "Update Vivarc")
        # no quotes: xdg-open without a desktop looks for a command of that name, quotes included
        self.assertEqual(entry["Exec"], "/home/me/.vivarc/update-vivarc.sh %u")
        self.assertEqual(entry["MimeType"], "x-scheme-handler/vivarc;")
        self.refresh.assert_called()

    def test_the_uninstall_entry_answers_no_link(self):
        self.path = self.path.replace("update", "uninstall")
        vivarc.write_update_app(self.path, "/home/me/.vivarc/uninstall-vivarc.sh")
        self.assertEqual(self.entry()["Name"], "Uninstall Vivarc")
        self.assertEqual(self.entry()["Exec"], "/home/me/.vivarc/uninstall-vivarc.sh")
        self.assertNotIn("MimeType", self.entry())

    def test_special_characters_in_the_home_folder_are_escaped(self):
        vivarc.write_update_app(self.path, '/home/a b/100%/$x`"/u.sh')
        self.assertEqual(self.entry()["Exec"], '"/home/a b/100%%/\\\\$x\\\\`\\\\"/u.sh"')

    def test_removal_only_touches_an_entry_made_by_vivarc(self):
        vivarc.write_update_app(self.path, "/x.sh", scheme="vivarc")
        vivarc.remove_update_app(self.path, scheme="vivarc")
        self.assertFalse(os.path.exists(self.path))
        write(self.path, "[Desktop Entry]\nName=Mine\n")
        vivarc.remove_update_app(self.path, scheme="vivarc")
        self.assertTrue(os.path.exists(self.path))
        vivarc.remove_update_app(os.path.join(self.tmp, "missing.desktop"))


@posix_only
class Reminder(LinuxCase):
    NEWER = "v99.0.0"

    def setUp(self):
        super().setUp()
        self.app = self.install_vivaldi()
        self.res = os.path.join(self.app, "resources", "vivaldi")
        self.home, self.units = os.path.join(self.tmp, "home"), os.path.join(self.tmp, "units")
        self.patch("HOME_DIR", self.home)
        self.patch("REMINDER_UNITS", self.units)
        self.patch("HERE", "/home/a b/100%/app")
        self.systemctl = self.patch("systemctl", return_value=True)
        self.notes = []
        self.notify = self.patch("notify_send", side_effect=lambda m: self.notes.append(m) or True)
        self.patch("latest_release_tag", return_value=None)
        self.patch("prompt_update", side_effect=AssertionError("Linux has no dialog to answer"))
        self.args = mock.Mock(app=self.app, data_dir="/data")

    def turn(self, state):
        self.args.state = state
        with redirect_stdout(io.StringIO()) as out:
            vivarc.cmd_reminder(self.args)
        return out.getvalue()

    def remind(self):
        with mock.patch.object(vivarc, "open_in_terminal") as terminal, redirect_stdout(io.StringIO()):
            vivarc.cmd_remind(self.args)
        terminal.assert_not_called()

    def test_on_runs_remind_every_hour_through_a_user_timer(self):
        self.assertIn("Reminder on", self.turn("on"))
        service = read(os.path.join(self.units, "vivarc-reminder.service"))
        self.assertIn(f'ExecStart=/usr/bin/python3 "{os.path.join("/home/a b/100%%/app", "vivarc.py")}" --app "{self.app}" remind\n', service)
        self.assertIn("Type=oneshot\n", service)
        timer = read(os.path.join(self.units, "vivarc-reminder.timer"))
        self.assertIn("OnUnitActiveSec=1h\n", timer)
        self.assertIn("WantedBy=timers.target\n", timer)
        self.assertEqual(self.systemctl.call_args_list, [mock.call("daemon-reload"), mock.call("enable", "--now", "vivarc-reminder.timer")])
        self.assertTrue(vivarc.reminder_enabled())

    def test_without_systemd_it_says_so_and_leaves_nothing(self):
        self.systemctl.return_value = False
        out = self.turn("on")
        self.assertIn("systemd", out)
        self.assertNotIn("Reminder on", out)
        self.assertFalse(vivarc.reminder_enabled())
        self.assertEqual(os.listdir(self.units), [])

    def test_systemd_not_answering_keeps_a_reminder_that_was_on(self):
        self.turn("on")
        self.systemctl.return_value = False  # an update run from a shell without a user session
        self.turn("on")
        self.assertEqual(sorted(os.listdir(self.units)), ["vivarc-reminder.service", "vivarc-reminder.timer"])

    def test_off_removes_the_timer(self):
        self.turn("on")
        self.systemctl.reset_mock()
        self.assertIn("Reminder off", self.turn("off"))
        self.assertFalse(vivarc.reminder_enabled())
        self.assertEqual(os.listdir(self.units), [])
        self.assertEqual(self.systemctl.call_args_list, [mock.call("disable", "--now", "vivarc-reminder.timer"), mock.call("daemon-reload")])

    def test_off_when_it_was_never_on_does_not_call_systemd(self):
        self.turn("off")
        self.systemctl.assert_not_called()

    def test_a_vivaldi_update_gives_one_notification_every_twelve_hours(self):
        self.remind()
        self.remind()
        self.assertEqual(len(self.notes), 1)
        self.assertIn("Vivaldi was updated", self.notes[0])
        self.assertIn("Update Vivarc", self.notes[0])
        self.assertNotIn("?", self.notes[0])  # a notification cannot take an answer
        write(os.path.join(self.home, "reminded"), str(vivarc.time.time() - 12 * 3600 - 1))
        self.remind()
        self.assertEqual(len(self.notes), 2)

    def test_a_notification_that_could_not_be_shown_is_tried_again(self):
        self.notify.side_effect = lambda m: self.notes.append(m) and False
        self.remind()
        self.remind()
        self.assertEqual(len(self.notes), 2)

    def test_a_new_release_is_announced_once(self):
        write(os.path.join(self.res, "window.html"), vivarc.inject_window_html(WINDOW_HTML))
        write(os.path.join(self.res, "vivarc.js"), "//")
        with mock.patch.object(vivarc, "latest_release_tag", return_value=self.NEWER):
            self.remind()
            self.remind()
        self.assertEqual(len(self.notes), 1)
        self.assertIn("99.0.0", self.notes[0])


@posix_only
class Messages(LinuxCase):
    def test_running_as_root_is_refused_without_naming_macos(self):
        with mock.patch("os.geteuid", return_value=0), redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
            vivarc.check_not_root()
        self.assertIn("sudo", err.getvalue())
        self.assertNotIn("macOS", err.getvalue())

    def test_a_folder_it_cannot_write_is_explained_without_naming_macos(self):
        with redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
            vivarc.permission_hint(PermissionError("denied"))
        self.assertIn("denied", err.getvalue())
        self.assertNotIn("macOS", err.getvalue())


@posix_only
class OneLineInstall(unittest.TestCase):
    """install.sh with a fake `uname` and a local tarball, so nothing is downloaded."""

    def setUp(self):
        self.tmp = os.path.realpath(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        source = os.path.join(self.tmp, "vivarc-1")
        write(os.path.join(source, "vivarc.py"), "import sys\nprint('installer ran with', sys.argv[1:])\n")
        self.tarball = os.path.join(self.tmp, "v.tar.gz")
        subprocess.run(["tar", "-czf", self.tarball, "-C", self.tmp, "vivarc-1"], check=True)

    def run_on(self, system):
        write(os.path.join(self.tmp, "bin", "uname"), f"#!/bin/bash\necho {system}\n", 0o755)
        write(os.path.join(self.tmp, "bin", "xcode-select"), "#!/bin/bash\nexit 1\n", 0o755)
        return subprocess.run(["/bin/bash", os.path.join(vivarc.HERE, "install.sh"), "--no-peek"], capture_output=True, text=True, timeout=30,
                              env={"PATH": os.path.join(self.tmp, "bin") + ":/usr/bin:/bin", "HOME": self.tmp,
                                   "VIVARC_TARBALL_URL": "file://" + self.tarball})

    def test_linux_downloads_and_runs_the_installer_without_apples_tools(self):
        result = self.run_on("Linux")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("installer ran with ['install', '--no-peek']", result.stdout)
        self.assertTrue(os.path.exists(os.path.join(self.tmp, ".vivarc", "app", "vivarc.py")))

    def test_another_system_is_refused(self):
        result = self.run_on("FreeBSD")
        self.assertEqual(result.returncode, 1)
        self.assertIn("macOS and Linux", result.stderr)
        self.assertFalse(os.path.exists(os.path.join(self.tmp, ".vivarc")))


if __name__ == "__main__":
    unittest.main()

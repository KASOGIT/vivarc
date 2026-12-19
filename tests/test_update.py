import io
import json
import os
import plistlib
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import vivarc  # noqa: E402
from platforms import WIN, fake_app, mac_only  # noqa: E402
from test_install_flow import FAKE_DEFS, LAUNCHER  # noqa: E402


class IsNewer(unittest.TestCase):
    def test_compares_release_tags_numerically(self):
        self.assertTrue(vivarc.is_newer("v0.1.10", "0.1.9"))
        self.assertTrue(vivarc.is_newer("v0.2.0", "0.1.9"))
        self.assertFalse(vivarc.is_newer("v0.1.2", "0.1.2"))
        self.assertFalse(vivarc.is_newer("v0.1.1", "0.1.2"))

    def test_an_unreadable_tag_is_never_newer(self):
        self.assertFalse(vivarc.is_newer(None, "0.1.2"))
        self.assertFalse(vivarc.is_newer("latest", "0.1.2"))


@mac_only
class UpdateCommandFile(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.path = os.path.join(self.tmp, "Applications", "Update Vivarc.command")

    def test_is_a_double_clickable_script_that_runs_update_from_this_copy(self):
        vivarc.write_update_command(self.path)
        self.assertTrue(os.stat(self.path).st_mode & stat.S_IXUSR)
        with open(self.path) as f:
            script = f.read()
        self.assertTrue(script.startswith("#!/bin/bash"))
        self.assertIn(os.path.join(vivarc.HERE, "vivarc.py"), script)
        self.assertIn("update", script)
        self.assertIn("open -a Vivaldi", script)

    def test_quotes_a_path_with_spaces(self):
        with mock.patch.object(vivarc, "HERE", "/Users/some one/vivarc"):
            vivarc.write_update_command(self.path)
        with open(self.path) as f:
            self.assertIn("'/Users/some one/vivarc/vivarc.py'", f.read())

    def test_reopens_vivaldi_and_keeps_the_exit_code_even_when_the_update_fails(self):
        fake = os.path.join(self.tmp, "app")
        os.makedirs(fake)
        with open(os.path.join(fake, "vivarc.py"), "w") as f:
            f.write("import sys; sys.exit(3)\n")
        bin_dir = os.path.join(self.tmp, "bin")
        os.makedirs(bin_dir)
        log = os.path.join(self.tmp, "open.log")
        with open(os.path.join(bin_dir, "open"), "w") as f:
            f.write(f'#!/bin/sh\necho "$@" >> "{log}"\n')
        os.chmod(os.path.join(bin_dir, "open"), 0o755)
        with mock.patch.object(vivarc, "HERE", fake):
            vivarc.write_update_command(self.path)
        result = subprocess.run(["/bin/bash", self.path], env={**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"})
        self.assertEqual(result.returncode, 3)
        with open(log) as f:
            self.assertEqual(f.read().strip(), "-a Vivaldi")

    def run_script(self, update_code, tty_ok=True, term_program="Apple_Terminal", write=None):
        """Runs the generated script with stub binaries on PATH. Returns (result, seconds, osascript log path)."""
        fake = os.path.join(self.tmp, "app")
        os.makedirs(fake)
        with open(os.path.join(fake, "vivarc.py"), "w") as f:
            f.write(f"import sys; sys.exit({update_code})\n")
        bin_dir = os.path.join(self.tmp, "bin")
        os.makedirs(bin_dir)
        osa_log = os.path.join(self.tmp, "osascript.log")
        tty_body = "echo /dev/ttys099" if tty_ok else "echo 'not a tty'; exit 1"
        stubs = {
            "open": f'echo "$@" >> "{os.path.join(self.tmp, "open.log")}"',
            # logs at once, then stays alive 2 s like the real "delay 2", so a script that waits for it is caught
            "osascript": f'for a in "$@"; do echo "$a"; done >> "{osa_log}"\nsleep 2',
            "tty": tty_body,
        }
        for name, body in stubs.items():
            with open(os.path.join(bin_dir, name), "w") as f:
                f.write(f"#!/bin/sh\n{body}\n")
            os.chmod(os.path.join(bin_dir, name), 0o755)
        with mock.patch.object(vivarc, "HERE", fake):
            (write or vivarc.write_update_command)(self.path)
        env = {k: v for k, v in os.environ.items() if k != "TERM_PROGRAM"}
        env["PATH"] = f"{bin_dir}:{os.environ['PATH']}"
        if term_program is not None:
            env["TERM_PROGRAM"] = term_program
        start = time.monotonic()
        result = subprocess.run(["/bin/bash", self.path], env=env)
        return result, time.monotonic() - start, osa_log

    def wait_for_log(self, log, seconds):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline and not os.path.exists(log):
            time.sleep(0.05)
        if not os.path.exists(log):
            return None
        time.sleep(0.2)
        with open(log) as f:
            return f.read()

    def test_closes_its_own_terminal_window_after_a_successful_update(self):
        result, seconds, osa_log = self.run_script(0)
        self.assertEqual(result.returncode, 0)
        called_with = self.wait_for_log(osa_log, 2)
        self.assertIsNotNone(called_with, "osascript was not called after a successful update")
        for expected in ("Terminal", "close", "/dev/ttys099", "delay 2"):
            self.assertIn(expected, called_with)

    def test_only_closes_a_window_that_has_a_single_tab(self):
        result, seconds, osa_log = self.run_script(0)
        called_with = self.wait_for_log(osa_log, 2)
        self.assertIsNotNone(called_with, "osascript was not called after a successful update")
        self.assertRegex(called_with, r"(?i)count of tabs|number of tabs")

    def test_does_not_wait_for_the_delay_before_exiting(self):
        result, seconds, osa_log = self.run_script(0)
        self.assertEqual(result.returncode, 0)
        self.assertLess(seconds, 2)
        self.assertIsNotNone(self.wait_for_log(osa_log, 2), "osascript was not called after a successful update")

    def test_leaves_the_window_open_when_the_update_fails(self):
        result, seconds, osa_log = self.run_script(3)
        self.assertEqual(result.returncode, 3)
        self.assertIsNone(self.wait_for_log(osa_log, 1))
        with open(os.path.join(self.tmp, "open.log")) as f:
            self.assertEqual(f.read().strip(), "-a Vivaldi")

    def test_leaves_the_window_alone_and_exits_0_when_there_is_no_terminal(self):
        result, seconds, osa_log = self.run_script(0, tty_ok=False)
        self.assertEqual(result.returncode, 0)
        self.assertIsNone(self.wait_for_log(osa_log, 1))

    def test_waits_2_seconds_before_closing_not_3(self):
        result, seconds, osa_log = self.run_script(0)
        called_with = self.wait_for_log(osa_log, 2)
        self.assertIsNotNone(called_with, "osascript was not called after a successful update")
        self.assertIn("delay 2", called_with)
        self.assertNotIn("delay 3", called_with)

    def test_only_closes_the_window_inside_apple_terminal(self):
        for term_program in ("iTerm.app", "Apple_Terminal2", "", None):
            with self.subTest(term_program=term_program):
                shutil.rmtree(os.path.join(self.tmp, "app"), True)
                shutil.rmtree(os.path.join(self.tmp, "bin"), True)
                for leftover in ("osascript.log", "open.log"):
                    if os.path.exists(os.path.join(self.tmp, leftover)):
                        os.remove(os.path.join(self.tmp, leftover))
                result, seconds, osa_log = self.run_script(0, term_program=term_program)
                self.assertEqual(result.returncode, 0)
                self.assertIsNone(self.wait_for_log(osa_log, 1), f"osascript was called with TERM_PROGRAM={term_program!r}")

    def test_leaves_the_window_open_when_the_update_fell_back_with_a_warning(self):
        result, seconds, osa_log = self.run_script(3, term_program="Apple_Terminal")
        self.assertEqual(result.returncode, 3)
        self.assertIsNone(self.wait_for_log(osa_log, 1))
        with open(os.path.join(self.tmp, "open.log")) as f:
            self.assertEqual(f.read().strip(), "-a Vivaldi")

    def test_the_uninstall_script_never_closes_its_window(self):
        result, seconds, osa_log = self.run_script(0, term_program="Apple_Terminal", write=vivarc.write_uninstall_command)
        self.assertEqual(result.returncode, 0)
        self.assertIsNone(self.wait_for_log(osa_log, 1))

    def test_the_close_script_compiles(self):
        out = os.path.join(self.tmp, "check.scpt")
        cmd = ["osacompile", "-o", out]
        for line in vivarc.CLOSE_TERMINAL_WINDOW:
            cmd += ["-e", line]
        result = subprocess.run(cmd, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_removal_only_touches_a_file_made_by_vivarc(self):
        vivarc.write_update_command(self.path)
        vivarc.remove_update_command(self.path)
        self.assertFalse(os.path.exists(self.path))
        with open(self.path, "w") as f:
            f.write("#!/bin/bash\necho mine\n")
        vivarc.remove_update_command(self.path)
        self.assertTrue(os.path.exists(self.path))
        vivarc.remove_update_command(os.path.join(self.tmp, "missing"))


class Replaced(Exception):
    """run_instead never returns (os.execve, or sys.exit on Windows); the fake stops the run the same way."""


class RunInstead(unittest.TestCase):
    def test_windows_waits_for_the_program_and_exits_with_its_code(self):
        with mock.patch.object(vivarc, "IS_WIN", True), \
                mock.patch("subprocess.run", return_value=mock.Mock(returncode=4)) as run:
            with self.assertRaises(SystemExit) as stop:
                vivarc.run_instead("powershell", ["powershell", "-File", "x.ps1"], {"A": "1"})
        self.assertEqual(stop.exception.code, 4)
        run.assert_called_once_with(["powershell", "-File", "x.ps1"], env={"A": "1"})

    def test_macos_replaces_the_process(self):
        with mock.patch.object(vivarc, "IS_WIN", False), mock.patch("os.execve") as execve:
            vivarc.run_instead("/bin/bash", ["/bin/bash", "install.sh"], {})
        execve.assert_called_once_with("/bin/bash", ["/bin/bash", "install.sh"], {})


@mac_only
class UpdateApp(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.app = os.path.join(self.tmp, "Applications", "Update Vivarc.app")
        p = mock.patch.object(vivarc, "LSREGISTER", "/usr/bin/true")  # a test app must not become the Mac's handler for vivarc://
        p.start()
        self.addCleanup(p.stop)

    def test_is_a_real_app_that_opens_the_update_script_in_terminal(self):
        vivarc.write_update_app(self.app, "/x/Update Vivarc.command")
        self.assertTrue(os.path.exists(os.path.join(self.app, "Contents", "Info.plist")))
        source = subprocess.run(["osadecompile", os.path.join(self.app, "Contents", "Resources", "Scripts", "main.scpt")],
                                capture_output=True, text=True).stdout
        self.assertIn("open -a Terminal", source)
        self.assertIn("/x/Update Vivarc.command", source)

    def test_the_update_app_answers_the_vivarc_update_link(self):
        vivarc.write_update_app(self.app, "/x/Update Vivarc.command", scheme="vivarc")
        with open(os.path.join(self.app, "Contents", "Info.plist"), "rb") as f:
            schemes = [s for t in plistlib.load(f)["CFBundleURLTypes"] for s in t["CFBundleURLSchemes"]]
        self.assertEqual(schemes, ["vivarc"])
        source = subprocess.run(["osadecompile", os.path.join(self.app, "Contents", "Resources", "Scripts", "main.scpt")],
                                capture_output=True, text=True).stdout
        self.assertIn("open location", source)
        self.assertIn("vivarc://update", source)
        self.assertIn("open -a Terminal", source)

    def test_editing_the_plist_leaves_a_valid_signature(self):
        vivarc.write_update_app(self.app, "/x/Update Vivarc.command", scheme="vivarc")
        self.assertEqual(subprocess.run(["codesign", "--verify", "--deep", self.app], capture_output=True).returncode, 0)

    def test_an_app_without_a_scheme_answers_no_link(self):
        vivarc.write_update_app(self.app, "/x/Uninstall Vivarc.command")
        with open(os.path.join(self.app, "Contents", "Info.plist"), "rb") as f:
            self.assertNotIn("CFBundleURLTypes", plistlib.load(f))

    def test_regenerating_replaces_the_old_app(self):
        vivarc.write_update_app(self.app, "/old.command")
        vivarc.write_update_app(self.app, "/new.command")
        source = subprocess.run(["osadecompile", os.path.join(self.app, "Contents", "Resources", "Scripts", "main.scpt")],
                                capture_output=True, text=True).stdout
        self.assertIn("/new.command", source)
        self.assertNotIn("/old.command", source)

    def test_removal_only_touches_an_app_made_by_vivarc(self):
        vivarc.write_update_app(self.app, "/x.command")
        vivarc.remove_update_app(self.app)
        self.assertFalse(os.path.exists(self.app))
        os.makedirs(self.app)
        vivarc.remove_update_app(self.app)
        self.assertTrue(os.path.exists(self.app))
        vivarc.remove_update_app(os.path.join(self.tmp, "missing.app"))


class Update(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.copy = os.path.join(self.tmp, ".vivarc", "app")
        os.makedirs(self.copy)
        self.args = mock.Mock(app="/Apps/Vivaldi.app", data_dir="/data", no_peek=False, dry_run=False)
        env = mock.patch.dict(os.environ)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("VIVARC_UPDATING", None)

    def run_update(self, here, latest, git_ok=True, running=False):
        out = io.StringIO()
        calls = {"install": [], "execve": [], "git": [], "quit": []}
        state = {"open": running}

        def fake_quit():
            calls["quit"].append(len(calls["install"]) + len(calls["execve"]))
            state["open"] = False

        def fake_execve(*a):
            calls["execve"].append(a)
            raise Replaced

        def fake_git(cmd, **kwargs):
            calls["git"].append(cmd)
            if git_ok == "missing":
                raise FileNotFoundError(2, "No such file or directory", "git")
            return mock.Mock(returncode=0 if git_ok else 1, stdout="", stderr="not a fast-forward")

        with mock.patch.object(vivarc, "HERE", here), \
                mock.patch.object(vivarc, "HOME_DIR", os.path.join(self.tmp, ".vivarc")), \
                mock.patch.object(vivarc, "vivaldi_running", side_effect=lambda: state["open"]), \
                mock.patch.object(vivarc, "quit_vivaldi", side_effect=fake_quit), \
                mock.patch.object(vivarc, "latest_release_tag", return_value=latest), \
                mock.patch.object(vivarc, "cmd_install", side_effect=lambda a: calls["install"].append(a)), \
                mock.patch.object(vivarc, "run_instead", side_effect=fake_execve), \
                mock.patch("subprocess.run", side_effect=fake_git), \
                redirect_stdout(out), redirect_stderr(io.StringIO()):
            try:
                vivarc.cmd_update(self.args)
            except Replaced:
                pass
        return calls, out.getvalue()

    def test_a_newer_release_hands_over_to_the_installer_script_with_the_same_app_and_data(self):
        calls, out = self.run_update(self.copy, "v9.0.0")
        self.assertEqual(calls["install"], [])
        (program, argv, env), = calls["execve"]
        if WIN:
            self.assertEqual(program, "powershell")
            self.assertIn(os.path.join(self.copy, "install.ps1"), argv)
        else:
            self.assertEqual(program, "/bin/bash")
            self.assertEqual(argv[1], os.path.join(self.copy, "install.sh"))
        self.assertEqual(env["VIVARC_APP"], "/Apps/Vivaldi.app")
        self.assertEqual(env["VIVARC_DATA_DIR"], "/data")
        self.assertIn("9.0.0", out)

    def test_closes_a_running_vivaldi_by_itself_before_changing_anything(self):
        calls, out = self.run_update(self.copy, "v" + vivarc.VERSION, running=True)
        self.assertEqual(calls["quit"], [0])
        self.assertEqual(calls["install"], [self.args])
        self.assertIn("Closing Vivaldi", out)

    def test_does_not_touch_vivaldi_when_it_is_not_running(self):
        calls, _ = self.run_update(self.copy, "v" + vivarc.VERSION)
        self.assertEqual(calls["quit"], [])

    def test_stops_if_vivaldi_will_not_close(self):
        with mock.patch.object(vivarc, "vivaldi_running", return_value=True), \
                mock.patch.object(vivarc, "quit_vivaldi"), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit):
                vivarc.cmd_update(self.args)

    def test_no_peek_is_passed_on_to_the_installer(self):
        self.args.no_peek = True
        calls, _ = self.run_update(self.copy, "v9.0.0")
        self.assertIn("--no-peek", calls["execve"][0][1])

    def test_when_already_up_to_date_it_reapplies_in_place(self):
        calls, out = self.run_update(self.copy, "v" + vivarc.VERSION)
        self.assertEqual(calls["install"], [self.args])
        self.assertEqual(calls["execve"], [])
        self.assertIn("up to date", out.lower())

    def test_when_offline_it_reapplies_what_it_has(self):
        calls, out = self.run_update(self.copy, None)
        self.assertEqual(calls["install"], [self.args])
        self.assertEqual(calls["execve"], [])
        self.assertIn("could not check", out.lower())

    def test_a_git_checkout_pulls_then_reruns_itself_to_load_the_new_code(self):
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        calls, _ = self.run_update(checkout, "v9.0.0")
        self.assertEqual(calls["git"], [["git", "-C", checkout, "pull", "--ff-only"]])
        (program, argv, env), = calls["execve"]
        self.assertEqual(program, sys.executable)
        self.assertEqual(argv[1:], [os.path.join(checkout, "vivarc.py"), "--app", "/Apps/Vivaldi.app",
                                    "--data-dir", "/data", "install"])
        self.assertEqual(calls["install"], [])

    def test_the_installer_it_hands_over_to_knows_it_came_from_an_update(self):
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        calls, _ = self.run_update(checkout, "v9.0.0")
        (program, argv, env), = calls["execve"]
        self.assertEqual(env.get("VIVARC_UPDATING"), "1")

    def test_the_release_installer_it_hands_over_to_knows_it_came_from_an_update(self):
        calls, _ = self.run_update(self.copy, "v9.0.0")
        (program, argv, env), = calls["execve"]
        self.assertEqual(env.get("VIVARC_UPDATING"), "1")

    def test_a_git_checkout_that_cannot_fast_forward_still_reapplies(self):
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        calls, out = self.run_update(checkout, "v9.0.0", git_ok=False)
        self.assertEqual(calls["execve"], [])
        self.assertEqual(calls["install"], [self.args])
        self.assertIn("git pull", out)

    def test_a_git_checkout_without_git_installed_updates_from_the_latest_release(self):
        # Common on Windows: the checkout came from a GUI client and git is not on PATH. Re-applying the same code
        # would leave the user on that version forever.
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        calls, out = self.run_update(checkout, "v9.0.0", git_ok="missing")
        self.assertEqual(calls["install"], [])
        (program, argv, env), = calls["execve"]
        self.assertEqual(program, "powershell" if WIN else "/bin/bash")
        self.assertIn(os.path.join(checkout, "install.ps1" if WIN else "install.sh"), argv)
        self.assertIn("9.0.0", out)

    def test_a_git_checkout_without_git_that_is_up_to_date_reapplies_in_place(self):
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        calls, out = self.run_update(checkout, "v" + vivarc.VERSION, git_ok="missing")
        self.assertEqual(calls["execve"], [])
        self.assertEqual(calls["install"], [self.args])
        self.assertIn("up to date", out.lower())


class UpdateExitCode(unittest.TestCase):
    """The CLI exits 3 when an update finished with a warning, so the Terminal window stays open for the user to read."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.copy = os.path.join(self.tmp, ".vivarc", "app")
        os.makedirs(self.copy)
        env = mock.patch.dict(os.environ)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("VIVARC_UPDATING", None)

    def update_exit_code(self, here, latest, git_ok=True):
        def fake_run(cmd, **kwargs):
            return mock.Mock(returncode=0 if git_ok else 1, stdout="", stderr="not a fast-forward")

        with mock.patch.object(vivarc, "HERE", here), \
                mock.patch.object(vivarc, "HOME_DIR", os.path.join(self.tmp, ".vivarc")), \
                mock.patch.object(vivarc, "vivaldi_running", return_value=False), \
                mock.patch.object(vivarc, "check_not_root"), \
                mock.patch.object(vivarc, "win_app_dir", side_effect=lambda p: p), \
                mock.patch.object(vivarc, "latest_release_tag", return_value=latest), \
                mock.patch.object(vivarc, "cmd_install"), \
                mock.patch.object(vivarc, "run_instead", side_effect=Replaced), \
                mock.patch("subprocess.run", side_effect=fake_run), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            try:
                vivarc.main(["--app", "/Apps/Vivaldi.app", "--data-dir", "/data", "update"])
            except SystemExit as stop:
                return 0 if stop.code is None else stop.code
            except Replaced:
                return "handed over"
        return 0

    def test_exits_3_when_offline_and_it_reapplied_what_it_had(self):
        self.assertEqual(self.update_exit_code(self.copy, None), 3)

    def test_exits_3_when_git_pull_failed_and_it_reapplied_what_it_had(self):
        checkout = os.path.join(self.tmp, "checkout")
        os.makedirs(os.path.join(checkout, ".git"))
        self.assertEqual(self.update_exit_code(checkout, "v9.0.0", git_ok=False), 3)

    def test_exits_0_when_already_up_to_date(self):
        self.assertEqual(self.update_exit_code(self.copy, "v" + vivarc.VERSION), 0)


class InstallExitCode(unittest.TestCase):
    """A full install on a fake Vivaldi. Peek is optional: its failure is a warning only for an install started by an update."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.app, res = fake_app(self.tmp)
        with open(os.path.join(res, "prefs_definitions.json"), "w") as f:
            json.dump(FAKE_DEFS, f)
        with open(os.path.join(res, "window.html"), "w") as f:
            f.write("<html><body>\n</body></html>\n")
        self.data = os.path.join(self.tmp, "data")
        os.makedirs(os.path.join(self.data, "Default"))
        with open(os.path.join(self.data, "Default", "Preferences"), "w") as f:
            json.dump({"vivaldi": {"toolbars": {"tabbar_before": ["TabButton", "Spacer"]}}}, f)
        with open(os.path.join(self.data, "Local State"), "w") as f:
            json.dump({"profile": {"info_cache": {"Default": {"name": "Me"}}}}, f)
        home = os.path.join(self.tmp, "home")
        patches = [
            mock.patch.object(vivarc, "HOME_DIR", home),
            mock.patch.object(vivarc, "REMINDER_PLIST", os.path.join(self.tmp, "LaunchAgents", "reminder.plist")),
            mock.patch.object(vivarc, "launchctl"),
            mock.patch.object(vivarc, "UPDATE_COMMAND", os.path.join(home, "Update Vivarc" + LAUNCHER)),
            mock.patch.object(vivarc, "LSREGISTER", "/usr/bin/true"),
            mock.patch.object(vivarc, "UPDATE_APP", os.path.join(self.tmp, "Applications", "Update Vivarc.app")),
            mock.patch.object(vivarc, "LEGACY_UPDATE_COMMAND", os.path.join(self.tmp, "Applications", "Update Vivarc.command")),
            mock.patch.object(vivarc, "UNINSTALL_COMMAND", os.path.join(home, "Uninstall Vivarc" + LAUNCHER)),
            mock.patch.object(vivarc, "UNINSTALL_APP", os.path.join(self.tmp, "Applications", "Uninstall Vivarc.app")),
            mock.patch.object(vivarc, "powershell", return_value=mock.Mock(returncode=0, stderr="")),
            mock.patch.object(vivarc, "schtasks", return_value=mock.Mock(returncode=0, stdout="", stderr="")),
            mock.patch.object(vivarc, "vivaldi_running", return_value=False),
            mock.patch.object(vivarc, "app_version", return_value="9.9.9"),
            mock.patch.object(vivarc, "ask", return_value=None),
            mock.patch.object(vivarc, "open_settings"),
            mock.patch.object(vivarc, "check_not_root"),
            mock.patch.dict(os.environ),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        os.environ.pop("VIVARC_UPDATING", None)

    def install_exit_code(self, peek_fails, updating):
        if updating:
            os.environ["VIVARC_UPDATING"] = "1"
        failure = OSError("offline") if peek_fails else None
        with mock.patch.object(vivarc, "fetch_peek", side_effect=failure, return_value=os.path.join(self.tmp, "home", "peek")), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            try:
                vivarc.main(["--app", self.app, "--data-dir", self.data, "install"])
            except SystemExit as stop:
                return 0 if stop.code is None else stop.code
        return 0

    def test_exits_3_when_peek_failed_during_an_update(self):
        self.assertEqual(self.install_exit_code(peek_fails=True, updating=True), 3)

    def test_a_plain_install_still_exits_0_when_peek_failed(self):
        self.assertEqual(self.install_exit_code(peek_fails=True, updating=False), 0)

    def test_exits_0_when_peek_worked_during_an_update(self):
        self.assertEqual(self.install_exit_code(peek_fails=False, updating=True), 0)


if __name__ == "__main__":
    unittest.main()

<p align="center">
  <img src="docs/brand/vivarc-logo.svg" alt="Vivarc logo" width="96">
</p>

<h1 align="center">Vivarc</h1>

<p align="center">
  <b>Arc lives on in Vivaldi.</b><br>
  Favorites, pinned folders and open tabs in one panel. A Cmd+T (Ctrl+T on Windows and Linux) command bar with quick actions. A theme editor. One command to install, one to remove.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="macOS, Windows and Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey">
  <img alt="Vivaldi 8" src="https://img.shields.io/badge/Vivaldi-8.x-ef3939">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-brightgreen">
  <a href="https://www.reddit.com/r/vivarc/"><img alt="r/vivarc on Reddit" src="https://img.shields.io/badge/reddit-r%2Fvivarc-ff4500"></a>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="Vivarc demo in Vivaldi: add a tab to Favorites, give the space a colour in the theme editor, drag a tab onto the page to split it, turn on Liquid glass in Vivarc Settings and slide its opacity, switch density to Compact and corners to Round, switch spaces (each keeps its own tint), pin the tab into a folder from the command bar, hide the sidebar and bring it back from the left edge" width="860">
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#features">Features</a> · <a href="#shortcuts">Shortcuts</a> · <a href="#coming-from-arc-or-chrome">Coming from Arc</a> · <a href="#community-and-contributing">Community</a>
</p>

> **Arc is being discontinued on December 22, 2026**, according to the announcement email The Browser Company sent. If you want to keep the sidebar and command bar workflow somewhere else, Vivarc gives you most of it in Vivaldi, free and open source.

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/sidebar.png" alt="Vivarc sidebar with Liquid glass over a web page: favorites grid, pinned folders, open tabs" width="100%"><br>
      <b>One sidebar</b><br>
      Favorites, pinned folders and open tabs in one panel, with drag and drop between all of them.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/command-bar.png" alt="Glass command bar with the query sp, showing Split View quick actions with the matched letters highlighted" width="100%"><br>
      <b>Command bar</b><br>
      Cmd+T jumps to a tab, bookmark or history entry, searches, and runs quick actions.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/split-drag.gif" alt="Dragging a tab onto the right half of the page opens split view" width="100%"><br>
      <b>Drag to split</b><br>
      Drop a tab on the left or right half of the page to open it beside the active tab.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/liquid-glass.gif" alt="Liquid glass switched on, with the opacity slider moving from clear to frosted" width="100%"><br>
      <b>Liquid glass</b><br>
      A translucent sidebar, menus and command bar, with an opacity slider from clear to frosted.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/spaces.gif" alt="Switching spaces cross-fades each space's tint" width="100%"><br>
      <b>Spaces with their own colour</b><br>
      Each space keeps its own theme, and the tint cross-fades when you switch.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/settings.png" alt="Vivarc Settings window, Appearance pane, with Liquid glass on" width="100%"><br>
      <b>Vivarc Settings</b><br>
      Switch features on and off live, per profile, and tune the look.
    </td>
  </tr>
</table>

## Install

No developer experience needed. It takes about two minutes.

### macOS

1. Open **Terminal** (press Cmd+Space, type `Terminal`, press Enter).
2. Paste this line and press Enter:

   ```sh
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/KASOGIT/vivarc/main/install.sh)"
   ```

3. Follow what it says. It offers to close Vivaldi for you, and if macOS asks for a permission (**App Management**) it opens the right settings page and waits while you switch it on for Terminal.
4. Open Vivaldi.

Every profile gets the sidebar, and profiles you create later set themselves up the first time they open (the sidebar needs no restart, but Vivaldi reads keyboard shortcuts at launch, so the space and profile shortcuts work after the profile's next restart). Each profile starts with a few example favorites and pins so you can see how it works, and a new profile opens a short guide page (reopen it any time from Vivarc Settings, the sidebar's right-click menu or the command bar: type `guide`). The same places open **Vivarc on Reddit**, the [r/vivarc](https://www.reddit.com/r/vivarc/) community.

Requires macOS and Vivaldi 8.x. If your Mac has never had developer tools, macOS shows an "Install" window the first time (it is Apple's free command line tools, which include Python); click Install, wait, then paste the line again.

### Windows

1. Vivarc needs Python 3. If you do not have it, open **PowerShell** (press Start, type `PowerShell`, press Enter) and run `winget install Python.Python.3.13`, then close and reopen PowerShell.
2. Paste this line in PowerShell and press Enter:

   ```powershell
   irm https://raw.githubusercontent.com/KASOGIT/vivarc/main/install.ps1 | iex
   ```

3. Follow what it says. It offers to close Vivaldi for you.
4. Open Vivaldi.

Requires Windows 10 or 11 and Vivaldi 8.x installed the default way (for your user). Use a normal PowerShell window, not "Run as administrator". On Windows the shortcuts use **Ctrl** where macOS uses Cmd (see [Shortcuts](#shortcuts)).

Every Vivaldi update on Windows installs into a new folder, which leaves Vivarc behind. The installer adds a small scheduled task (`Vivarc\Reapply`, every 30 minutes while you are logged in) that puts Vivarc back by itself and tells you to restart Vivaldi. Turn it off with `python ~\.vivarc\app\vivarc.py reminder off`.

### Linux

1. Open a terminal, paste this line and press Enter:

   ```sh
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/KASOGIT/vivarc/main/install.sh)"
   ```

2. Follow what it says. It offers to close Vivaldi for you, and asks for your password: Vivaldi's folder belongs to root, so `sudo` writes the two files Vivarc puts there (`window.html` and `vivarc.js`). Everything else runs as you. Do not run the line itself with `sudo`.
3. Open Vivaldi.

Requires Python 3.9 or later, `curl`, `sudo` and Vivaldi 8.x from its own package (`.deb`, `.rpm` or your distribution's, stable or snapshot). The Flatpak and Snap versions are read-only, so Vivarc cannot be added to them. With both stable and snapshot, Vivarc works with one at a time: uninstall it to move it to the other. On Linux the shortcuts use **Ctrl** where macOS uses Cmd (see [Shortcuts](#shortcuts)).

A Vivaldi update removes Vivarc. Open **Update Vivarc** from the app menu to bring it back; the installer offers a reminder that tells you when.

### Troubleshooting

<details>
<summary><b>Troubleshooting</b></summary>

- **"Operation not permitted" or "macOS blocked writing into Vivaldi.app":** switch on Terminal under System Settings > Privacy & Security > App Management, then paste the line again. **Do not use `sudo`** on macOS: it does not help and can leave files only root can change.
- **Already used `sudo`?** Run `sudo chown -R "$(whoami)" ~/.vivarc` once, then paste the install line again (without `sudo`).
- **"Vivaldi not found":** Vivarc looks in `/Applications/Vivaldi.app` (Windows: `%LOCALAPPDATA%\Vivaldi\Application`, then `Program Files`; Linux: `/opt/vivaldi`, then `/opt/vivaldi-snapshot`). If yours is elsewhere, use the developer install below with `--app` (on Windows, the folder that contains `vivaldi.exe`, or `vivaldi.exe` itself; a portable copy without version folders works too). The Update and Uninstall launchers remember the `--app` and `--data-dir` you installed with.
- **Windows: "Cannot write into ... Vivaldi" or "Python was not found":** Vivaldi installed for all users lives under Program Files, which needs an administrator terminal; reinstalling Vivaldi for your user only avoids that. "Python was not found" means only the Microsoft Store shortcut is there: install Python as in step 1.
- **Linux: Alt+Shift+arrows do nothing in Vivaldi:** your window manager uses them. Openbox (LXDE, LXQt) sends windows to another desktop with them: remove the `S-A-Left`, `S-A-Right`, `S-A-Up` and `S-A-Down` bindings from its `rc.xml`. A keyboard layout switch on Alt+Shift can get in the way too.
- **Linux: space icons show as empty boxes:** no emoji font is installed. Install Noto Color Emoji (`fonts-noto-color-emoji` on Debian and Ubuntu) and restart Vivaldi.
- **Claude in Chrome does not work in Vivaldi:** it keeps its tabs in a tab group, and Vivaldi 8.3 takes them out of the group as soon as the extension makes it, so every command after the first is refused. This happens without Vivarc too. Use it in Chrome until Vivaldi fixes this.
- **A browser agent makes tabs vanish or switches your space:** its tabs belong to the space they open in, so they leave the sidebar when you switch space, and each time the agent brings one to the front, Vivarc follows it back to that space. Give the agent its own Vivaldi window (Cmd+N, Ctrl+N on Windows and Linux) and start it there: spaces are per window, so its tabs never move yours.

</details>

### For developers

<details>
<summary><b>For developers</b></summary>

```sh
git clone https://github.com/KASOGIT/vivarc.git && cd vivarc
./vivarc.py install       # also: apply, status, uninstall, import-arc
# Windows: python vivarc.py install
```

</details>

## Update, uninstall or start fresh

Both tools are small apps that the installer leaves in the `Applications` folder inside your home folder. To find them: in Finder press Cmd+Shift+H, then open `Applications` (not the one in the sidebar). Drag them to your Dock to keep them close. They open Terminal, so Terminal needs the **App Management** permission, the same one as at install (macOS asks, and the installer's steps apply again).

**Update, or bring Vivarc back after a Vivaldi update.** Vivaldi updates replace the app and remove Vivarc.
1. Double-click **Update Vivarc**.
2. It quits Vivaldi, fetches the latest Vivarc, puts it back and reopens Vivaldi.

**Uninstall.**
1. Double-click **Uninstall Vivarc**.
2. It quits Vivaldi, restores your settings, removes Vivarc and reopens Vivaldi. Your bookmarks, including the `Vivarc` folder, are never deleted, and you do not need to reinstall Vivaldi.

**Start fresh.** Run **Uninstall Vivarc**, then paste the install line from [Install](#install) again.

<details>
<summary><b>From Terminal instead</b></summary>

```sh
python3 ~/.vivarc/app/vivarc.py update      # same as Update Vivarc
python3 ~/.vivarc/app/vivarc.py uninstall   # same as Uninstall Vivarc (add --purge to also delete ~/.vivarc)
python3 ~/.vivarc/app/vivarc.py status      # what is installed
```

</details>

**Update button.** When a new Vivarc release is out, a small **Update Vivarc** button appears above the space bar. Click it to update: Vivarc runs the same update as **Update Vivarc** (the first time, Vivaldi asks to open it: allow it). Right-click it for **Copy Update Command**, **What's New** (the release notes) or **Later** (hides it until a newer release). Each Vivaldi profile asks GitHub at most once an hour; switch **Check for updates** off in Vivarc Settings to stop that and hide the button. After an update, the list of releases opens in a new tab the first time Vivaldi starts, so you can scroll back through every release you skipped (switch **Show release notes after an update** off to skip it). The version shown in Vivarc Settings opens that version's release notes.

<details>
<summary><b>Update reminder (optional)</b></summary>

The installer offers it. When a Vivaldi update removes Vivarc, a small dialog asks whether to bring it back. When a new Vivarc release is out you get a quiet notification, never a dialog. Switch it on or off with `python3 ~/.vivarc/app/vivarc.py reminder on` (or `off`).

</details>

**On Windows**, **Update Vivarc** and **Uninstall Vivarc** are in the Start Menu (type their name). They work as above. From PowerShell: `python ~\.vivarc\app\vivarc.py update` (or `uninstall`, `status`). After a Vivaldi update you normally do nothing: the scheduled task re-applies Vivarc and asks you to restart Vivaldi. When a new Vivarc release is out, an **Update Vivarc** button shows in the sidebar (see above).

**On Linux**, **Update Vivarc** and **Uninstall Vivarc** are in the app menu. They open a terminal, where `sudo` may ask for your password. The commands under **From Terminal instead** work too. The optional reminder is a notification, and needs systemd and `notify-send`.

<a id="what-you-get"></a>

## Features

### Sidebar

A favorites grid on top, your pinned folders below, a divider with two icons, *Tidy* (stacks the open tabs whose titles share a word, or that are on the same site) and *Clear* (point at one to read its name), then your open tabs. Drag and drop between all of them (the rows slide apart to show where it lands, Escape cancels), nest folders, rename in place, right-click for everything. Double-click a favorite to bring its tab back to the saved page. A folder folds like a tab stack: drag a stack above the line to pin it as a folder, drag a folder below it to get a stack back. Removed items go to Vivaldi's bookmark trash.

- **Pins behave like Arc's.** A pinned tab stays on its pin when you navigate inside it: the row shows a `/` and the title of the page you are on, and its icon turns into an arrow back to the pinned page under the pointer, and `–` closes the tab and keeps the pin. *Separate From Pinned Tab* in the right-click menu moves the page you are on into its own tab.
- **Mute one tab.** A tab playing sound shows a speaker on its row or favorite tile: click it to mute just that tab.
- **Sleep tabs.** Right-click a tab, a stack or a selection to put tabs to sleep: they free their memory, stay in the list dimmed, and load again on click. On a pin or favorite it is **Unload**. Tabs on screen or playing sound stay awake.
- **Colors and icons.** Right-click a tab stack or a pinned folder, then **Customize**: pick one of nine colors, and a drawn icon or any emoji.
- **Tab stacks.** Vivaldi's tab stacks show as a group you can fold: the tab you are on stays in sight. Rest the pointer on the title of a folded stack to list and search all its tabs beside the sidebar. Right-click its title to add a tab, rename it or copy all its links. Cmd+click (Ctrl+click on Windows) picks several tabs and Shift+click a range; right-click them for **Stack N Tabs** or **Close N Tabs**.
- **The tab you are on, always one click away.** Scrolled out of view, it shows as a small pill at the top or bottom of the list. Click it to scroll back to the tab.
- **A fuller tab menu.** Right-click a tab for Reload Tab, Split View, Move to New Window, Move to Window and **Move to Space**, and **Close Duplicate Tabs** when an address is open more than once in the space.

### Command bar

Cmd+T opens it over the page you are on. Type to jump to an open tab, a bookmark or a history entry, paste a URL, or search. Matched letters are marked in each result, and a footer shows the keys (Enter, arrows, Esc).

- **Search shortcuts.** Type `yt` then Tab to search YouTube. 18 are built in (`g`, `gm` Gmail, `gd` Drive, `gc` Calendar, `gh`, `so`, `npm`, `mdn`, `li`, `x`, `w`, `r`, `m`, `az`, `tr`, `d`, `b`). The search engine keywords you already set in Vivaldi work too.
- **Tab completes.** In the command bar, Tab accepts the address completed inline (type `cl`, Tab keeps `claude.ai`), or fills in the suggestion, tab, bookmark or history row picked with the arrow keys so you can keep typing. A search shortcut still wins: `yt` then Tab searches YouTube.
- **Quick actions.** Type `history`, `downloads`, `pin`, `theme`, `private`, `guide`, `reddit`... and run it: View History, View Downloads, Pin This Tab, Add to Favorites, **Pin to {folder}** (pins the page into one of the space's pinned folders; type `pin to`), **Open Profile: {name}** (type `profile`), Collapse / Expand All Folders, **Tidy Tabs** (stacks the space's loose tabs that share a word in their title or a site, names each stack after it and puts the rest in *Other*; stacks you made or renamed stay as they are; type `tidy`), **Close Duplicate Tabs** (keeps one tab per address in the space; type `duplicate`), **Archive Tab** and **View Archived Tabs** (reopen a tab archived in the last 7 days, back in its space; type `archive`), Copy Current URL, **Copy Clean Link** (the page's link without `utm_*`, `fbclid`, `gclid` and other tracking parameters; type `clean`), **Split View** (side by side or top and bottom, like Arc), Duplicate, Mute, New Private Window and more.

### Split view

**Drag a tab onto the page to split it.** Drop a tab, pin or favorite near the left, right, top or bottom edge of the page to open it next to the active tab, up to 4 panes; in the middle of the page nothing happens. A page that is already split keeps its direction. In the sidebar, hold a dragged tab still on another tab: after a moment the drop stacks the two, and if you keep holding, it splits them, on the half of the row you point at (left or right, or top or bottom when that tab is in a split one above the other). A tab that is already in another split leaves it. The **Split View** quick action and the tab menu's **Split View** entries instead open a new tab beside the page, with the command bar on it for its address.

<p align="center">
  <img src="docs/screenshots/split.png" alt="Two panes side by side, opened by dragging a tab onto the page" width="760">
</p>

### Spaces and themes

Hover the space name and click the palette to open the theme editor: pick a colour, intensity and grain. Each space keeps its own theme, like Arc, and switching spaces switches it, with the colour cross-fading between themed spaces.

- **Presets and colours.** Preset swatches cover soft and deep tones, or you pick your own on the colour pad.
- **Light, dark or Auto.** Pick Dark, Light or Auto per space. Auto follows your system's light or dark mode.
- **Gradient.** Each space can use an automatic gradient, or a custom one: switch Gradient to Custom and drag the extra colours on the pad.
- **Accent.** Each space's colour drives the accent: selected tabs, focus rings, switches and drop markers.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/theme.png" alt="Theme editor with Dark, Light and Auto, colour pad, preset swatches, gradient Auto or Custom, intensity and grain" width="100%"></td>
    <td width="50%" valign="top"><img src="docs/screenshots/spaces.png" alt="The Design space with its own pink tint, compact density and round corners" width="100%"></td>
  </tr>
</table>

### Liquid glass and appearance

An optional **Liquid glass** look makes the sidebar, menus and command bar translucent, following Apple's guidance. The **Glass opacity** slider goes from Clear to Frosted. It falls back to solid surfaces with Reduce Transparency or Increase Contrast.

- **Density:** Compact, Default or Comfortable rows and favorites.
- **Corners:** Sharp, Default or Round.
- **Motion:** Full, Reduced or Off. Your system's Reduce Motion still applies.
- **Space gradient:** blends each space's colour into a soft gradient.

### Vivarc Settings

Cmd+T, type `vivarc settings` (or right-click the sidebar, *Vivarc Settings…*) to switch features on and off live, per profile. The left column lists the panes, with a search field on top: press `/` to reach it, type, and Enter opens the setting. **About** shows the Vivarc version with its release notes, opens the **Vivarc Guide** and **Vivarc on Reddit**, and resets the profile's settings.

- **URL bar:** always shown at the top of the sidebar like Arc (otherwise it appears with Cmd+L). Either way it widens over the page while you edit the address.
- **Slide the sidebar:** Cmd+S slides the page over the sidebar and back. On by default; off, it hides and shows at once.
- **Edit the address in the command bar:** Cmd+L opens the address in the command bar instead, like Arc. Off by default.
- **Auto-hide after:** how long a hidden sidebar stays after the pointer leaves it, 100 to 1500 ms (150 by default). Vivaldi uses the same delay for every bar that auto-hides.
- **Space bar** and **Compact bottom bar:** the row of space tiles and a tighter row for profiles and downloads.
- **Link rules:** like Arc's Air Traffic Control, a link opened from another app (Mail, Slack...) goes to the space a rule names. On a page, run **Always Open This Site Here** from the command bar (type `always`): links to that site then open in the space on screen. **Link Rules** (type `rules`) lists them; Enter removes one. A rule matches when its text is found anywhere in the link. Links you open inside Vivaldi stay where you open them. Import from Arc adds your Arc rules too. Tested on macOS only.
- **Archive inactive tabs:** closes tabs you have not opened for 1 hour to 7 days (**Archive after**), like Arc. Off by default. Pinned links, favorites, split views and tabs playing sound are kept. Archived tabs stay listed for 7 days in the command bar (**View Archived Tabs**).
- **Close navigated pinned tabs:** the `–` button on a pinned tab closes the tab and keeps the pin, wherever you browsed to in it. On by default. Off, the button separates a tab that navigated away into a regular tab instead; *Separate From Pinned Tab* is in the right-click menu either way.
- **Back closes opened tabs:** Back on a tab a link opened, with nothing to go back to, closes it and returns to the page the link was on, like Arc (or to the last tab still awake, if that page is asleep). On by default.
- **Appearance:** Liquid glass, Glass opacity, Space gradient, Density, Corners and Motion (see above).
- **Search suggestions**, **Check for updates** and **Show release notes after an update**.

### Link preview (Peek)

A link to another site, clicked in a pinned tab, opens in a floating window over the page; so does a link clicked with Option held (Alt on Windows and Linux) or held down with the middle mouse button. Esc or a click outside closes it, and the buttons on its right open it in a tab or in split view. Cmd+click (Ctrl+click) always opens a new tab. If links open in a small window and you did not want that, turn off **Link preview (Peek)** in **Vivarc Settings**, or change its shortcut there. `--no-peek` at install leaves it out entirely.

Peek is VividPeek, by [PaRr0tBoY](https://github.com/PaRr0tBoY/Awesome-Vivaldi), downloaded from upstream and verified at install.

### Shortcuts

| macOS | Windows and Linux | Does |
|---|---|---|
| Cmd+T | Ctrl+T | Command bar |
| Ctrl+Tab, Ctrl+Shift+Tab | Ctrl+Tab, Ctrl+Shift+Tab | Tab switcher: the five latest tabs with thumbnails. Hold Ctrl and press Tab to move (hold Tab to speed up), let go of Ctrl to switch. A quick press goes to the previous tab. |
| Cmd+S | Ctrl+S | Hide the sidebar, or show it again. While it is hidden, move the pointer to the left edge of the window and it slides back in. |
| Cmd+Shift+C | Ctrl+Shift+C | Copy the page URL (with a toast) |
| Cmd+L | Ctrl+L | Edit the address |
| Cmd+E | Ctrl+E | Vivaldi's own Quick Commands |
| Cmd+Option+Left/Right | Ctrl+Alt+Left/Right (Linux: Alt+Shift+Left/Right) | Previous/next space |
| Ctrl+Cmd+N | Ctrl+Alt+N | New space |
| Ctrl+Cmd+Left/Right, 1..9 | Ctrl+Alt+Shift+Left/Right, 1..9 (Linux: Alt+Shift+Up/Down, 1..9) | Previous/next open profile, nth profile |

On Windows, Win+Ctrl+arrows belong to virtual desktops, so the profile keys add Shift instead. On Linux, GNOME switches workspaces with Ctrl+Alt+arrows, so the space and profile keys use Alt+Shift. Ctrl+T, Ctrl+S and Ctrl+Shift+C take over New Tab, Save Page and Copy to Note (the command bar opens a new tab; Save Page stays in Vivaldi's menu).

## Coming from Arc or Chrome

**From Chrome (or Safari, Firefox, Edge):** use Vivaldi's own importer, **File > Import Bookmarks and Settings…**, and most Chrome extensions install from the Chrome Web Store. The guide page that opens in a new profile covers this too. Imported bookmarks stay in Vivaldi's bookmarks; pin a site into the sidebar with the `pin` or `favorites` quick action.

**From Arc:** an importer brings your Arc spaces and site icons.

```sh
./vivarc.py import-arc     # reads Arc's data (read only) and puts your spaces and site icons into Vivarc
# Windows: python vivarc.py import-arc  (close Arc first; pass --arc-dir if Arc's data is not found)
# Linux: Arc does not run there, so pass --arc-dir with a copy of Arc's data folder
```

Restart Vivaldi if it was open, then in the profile that should get your spaces, type `import` in the command bar and run **Import from Arc**. Every Arc space, from every Arc profile, becomes an `Arc - <space>` folder with Favorites, Pinned (folders and split views kept as subfolders) and Unpinned (today). A Vivaldi workspace with the same name picks a folder up as that space's pinned links, and takes the Arc space's colour until you pick a theme for it (Reset space theme then turns the colour off). Running it again only adds spaces that are not there yet; delete an `Arc - <space>` folder to import it again. The imported titles and URLs stay in Vivarc's bundle, which every Vivaldi profile on the computer can read, until you import again or run `./vivarc.py uninstall --purge`.

### Where Vivaldi differs from Arc

- **Spaces and profiles are two layers.** A **space** is a Vivaldi workspace: a group of tabs and pinned links inside one window. Once a profile has workspaces, a row of emoji tiles under the sidebar switches between them (click one, or **Cmd+Option+Left/Right** for the previous/next; **Ctrl+Cmd+N** makes one; right-click a tile to rename it, change its emoji or delete it; a tile shows the workspace's emoji or the icon picked in Vivaldi). To move a tab to another space, right-click it and pick **Move to Space**. Each space lists only its own tabs, opens new tabs and pinned links in itself, and has its own Pinned folder, named after the workspace; favorites are shared. Spaces **share the profile's logins**, which Vivaldi does not separate. A **profile** is the real boundary: its own window, bookmarks, logins and extensions. Switch with the **round avatars in the bottom bar** (click one, **Cmd+Ctrl+1..9** for the nth, **Cmd+Ctrl+Left/Right** for the previous/next one that is open; to open a closed one, click its avatar, press its number, or type `profile` in the command bar and run **Open Profile: {name}**; the arrows are off while a custom browser brand or brand version is set in Vivaldi's settings); the **+** creates a profile and right-clicking your own avatar opens Vivaldi's profile manager. Vivaldi's own use of Cmd+Option+arrows for switching tabs is given up for the spaces, and Ctrl+Tab opens the tab switcher instead of cycling tabs.
- **One Vivaldi account per profile.** Arc keeps one account and separates spaces by itself; in Vivaldi the profile is the separation, and Vivaldi Sync keeps one set of data per account. Two profiles signed into the same account receive each other's bookmarks, extensions and settings, and Vivarc's favorites and pinned folders are bookmarks, so both profiles show the same ones (even the other profile's space name). To keep profiles apart and still sync each one with your other computers and phone, sign every profile into its own free Vivaldi account (**Settings > Sync**). If two profiles already share an account, log one out first (**Settings > Sync > Log out**, keep the local data) and only then delete what belongs to the other profile; deleting while still synced deletes it in both.
- **Links do not pick a space.** Arc can send a link to a given space; Vivaldi opens links from other apps in whichever profile was used last. On macOS the workaround is [Finicky](https://github.com/johnste/finicky), a tiny app that becomes your default browser and routes each link to a profile by domain:
  1. `brew install --cask finicky`, then set Finicky as the default browser in System Settings.
  2. Copy [templates/finicky.js](templates/finicky.js) to `~/.finicky.js` and edit it: one `handlers` entry per space, with the domains you want in it and the profile name as shown in Vivaldi's profile menu.
- **Not built yet:** Boosts and Arc's share links.


## Safety

Every file Vivarc edits is backed up in `~/.vivarc/backup/`, existing shortcuts are kept, and `uninstall` restores the original values. The styles ship inside the script, so a Vivaldi update can never leave you with half a UI. No Vivaldi flags are changed. See [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) for exactly what changes and how it works.

The command bar searches with the default search engine you picked in Vivaldi's settings, and sends what you type to that engine's suggestions service; turn suggestions off in Vivarc Settings, or set `"suggestions": "off"` in `~/.vivarc/config.json`.

<a id="contributing"></a>

## Community and contributing

**Contributions are very welcome, and they make this project better.** Bug reports, ideas, testing on other setups, docs fixes and pull requests all help, and you do not need to be an expert. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and open an issue if you want to talk something through first. Rather not use GitHub? Ask, share your setup, suggest a feature or report a problem on [r/vivarc](https://www.reddit.com/r/vivarc/). The notes in [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) cover the Vivaldi quirks worth knowing. If Vivarc saves you time, a star on the repo helps others find it, and you can [sponsor the project](https://github.com/sponsors/KASOGIT) to support its development.

## Credits and licence

MIT, see [LICENSE](LICENSE). Peek is [VividPeek by PaRr0tBoY and contributors](https://github.com/PaRr0tBoY/Awesome-Vivaldi) (GPL-3.0); it is not part of this repository.

Not affiliated with The Browser Company or Vivaldi Technologies. "Arc" and "Vivaldi" are their owners' trademarks; the names are used only to describe compatibility. A separate project, [VivalArc](https://github.com/tovifun/VivalArc), restyles Vivaldi's tabs with CSS and a theme; Vivarc adds the behaviour (command bar, favorites, importer, installer).

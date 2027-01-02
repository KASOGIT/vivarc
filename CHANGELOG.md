# Changelog

## Unreleased
- **Tidy, beside Clear.** The line above your open tabs has a **Tidy** button, which does the same as **Tidy Tabs** in the command bar. Both buttons are now icons, and their name opens when you point at them.
- **Tidy names its stacks and groups more than sites.** Tabs go together when their titles share a word (the owner of the GitHub pages, a city), or else when they are on the same site, and that names the stack. It compares words, not meaning: related tabs with no word in common are not grouped. The biggest stack is on top, and the tabs left over go to **Other**, last. Click it again later and it files the new tabs too. Stacks you made or renamed are left alone, and so are those an earlier version's Tidy Tabs made: unstack them to have them sorted. It all happens in the browser, with no AI and nothing sent.
- In a space you tidied, a new page opens loose at the top, not in the stack of the tab you were on. In a stack you made yourself, new pages still join it.

## 0.1.52 - 2027-01-01
- **Vivarc runs on Linux.** The install line from the README works with Vivaldi's own packages, stable and snapshot (not the Flatpak or Snap, which are read-only). `sudo` asks for your password to write two files in Vivaldi's folder; everything else runs as you. **Update Vivarc** and **Uninstall Vivarc** are in the app menu, and an optional reminder tells you when a Vivaldi update removed Vivarc. The shortcuts are those of Windows, except for spaces (Alt+Shift+Left/Right) and profiles (Alt+Shift+Up/Down, Alt+Shift+1..9) (#307).

## 0.1.51 - 2027-01-01
- **Closing a tab no longer wakes a sleeping one.** Closing the tab you are on, from the sidebar, the command bar or with Cmd+W (Ctrl+W on Windows), goes back to the last tab, pin or favorite you used that is still awake. When none is, you get a new tab with the command bar open, so Cmd+W on the last tab no longer closes the window or jumps to another space. If the page asks "Leave site?" and you stay, that new tab goes away again. Back on a tab a link opened does the same when the page it came from is asleep. The same with or without spaces (#301, #302, #303, #304).
- **One clear button to close, on every row.** `×` and `–` are drawn sharper and larger, and answer from the edge of the row. On a pinned tab, `–` now closes the tab and keeps the pin even when you browsed far from its page. It used to move the page to a regular tab: **Vivarc Settings** > **Tabs** > **Close navigated pinned tabs** brings that back, and **Separate From Pinned Tab** stays in the right-click menu (#301).
- **The way back to a pinned page is on its icon.** Point at the icon of a pinned tab that left its page: it turns into an arrow, and a click loads the pinned page again (#301).
- Fix: when a page asks "Leave site?" and you stay, **Archive Tab** no longer lists it in the archive, and Back can still close that tab later (#305).

## 0.1.50 - 2026-12-31
- **A tab dragged to the pins and back stays where it was.** With a single open tab or stack, letting it go anywhere below the pins pinned it at the bottom; with several, it could land one row off. The same goes for a pin dragged to the open tabs and back, which came out as a tab (#290).
- **The command bar works with input methods** (Chinese, Japanese and others). Enter confirms the characters you are composing and searches only when you press it again, the arrows and Escape go to the input method, and the address completion no longer rewrites text you are still composing (#294, #296, thanks @enjoywriting for the report).
- **So do the name fields in the sidebar and the search in Vivarc Settings.** A pin, folder, stack, space or new profile takes its name only when you press Enter again after confirming the characters, and Escape while composing no longer cancels the rename. In the settings search, Enter and the arrows go to the input method first (#297).

## 0.1.49 - 2026-12-30
- **Even spacing between closed folders.** A closed pinned folder with folders inside it no longer leaves a bigger gap below it (#292, thanks u/blondedco on Reddit for the report).

## 0.1.48 - 2026-12-28
- **Smaller favorites, closer to the address field.** Tiles and their icons are smaller at every density, so five fit on a row at the usual sidebar width, and the first row sits as far below the address field as from the next row (#285).
- **A small gap around groups**: two groups side by side no longer touch (#285).

## 0.1.47 - 2026-12-28
- **Dragging in the sidebar feels like moving the row itself.** The row follows the pointer and the others slide apart to show where it will land, in place of the thin line. It turns into a tile over Favorites, a slot opens there when you have none, and the list scrolls near its edges. New drops: a tab in, out of and around a tab stack, several selected tabs at once, and below a folder's last row to leave the folder. Escape puts everything back. A pin can no longer be dragged out to another app as a link (#275).
- **Hold a dragged tab on another tab to stack or split them.** Rest on its row for a moment and the drop makes a stack; keep holding and it opens the two side by side, on the half of the row you point at. On the page, a split now needs the drop to be near an edge: the preview shows the half the tab will take, and in the middle the tab shows as a small card and a drop does nothing (#276).
- **Tab stacks look and fold better.** Pointing at a stack draws one box around all of it, with a button that closes the stack. A folded stack keeps showing the tab you are on, and the tabs you visit while it is folded stay listed until you click its title: it no longer opens by itself. Right-click the title for **New Tab in Stack**, **Rename** and **Copy All Links** (#271).
- **See the tabs of a collapsed stack.** Rest the pointer on its title for a moment and its tabs show in a list beside the sidebar, the last used first, with the time you last used each. Type to search them, pick one with the arrow keys and Enter or a click, and press Escape to close the list. The stack stays collapsed (#280).
- **Pinned folders and tab stacks are the same group, pinned or not.** A pinned folder now looks and works like a stack: one box around the whole folder when you point at it, the number of links in it, a button that closes its open tabs, a preview when it is folded, and the tab you are on stays in sight. Nested folders too. Drag a whole stack above the line to pin it: it becomes a folder with its name, order and tabs. Drag a folder below the line to unpin it: it becomes a stack, its closed links come back as sleeping tabs, and the old folder goes to Vivaldi's bookmark trash. A stack can also be moved as a block, or dropped into another one. Same in the right-click menus: **Pin Stack**, **Unpin Folder**, **Ungroup Folder**. Your pinned folders stay bookmarks, nothing to migrate (#284).
- **Give a group a color and an icon.** Right-click a tab stack or a pinned folder, then **Customize**: nine colors tint its box, and its icon is one of 35 drawings or any emoji you paste. Both stay when you pin, unpin or duplicate the group. A stack's color is Vivaldi's own. The color of a pinned folder and all icons are kept on this computer and do not sync (#284).
- **A group keeps its box while you drag inside it**, and a group shows its box when the drop would land in it (#284).
- **Cmd+S slides the page over the sidebar** (Ctrl+S on Windows), and back when it shows. The sidebar holds still under it, on the left or on the right, and pressing the keys again midway turns the slide around. On by default: **Vivarc Settings** > **Sidebar** > **Slide the sidebar** turns it off, and so does reduced motion (#274).
- **Put tabs to sleep.** Right-click a tab for **Sleep Tab** or **Sleep Other Tabs**, a stack for **Sleep Tabs**, a selection for **Sleep 3 Tabs**, a pin or favorite for **Unload**. A sleeping tab frees its memory and loads again when you click it; in the tab list it stays in place, dimmed. The tab on screen, a split beside it and a tab playing sound are never put to sleep (#272).
- **Vivarc Settings is a real settings window.** The panes are listed on the left, settings are grouped in cards, Density and Corners are picked from pictures, and other choices show all their options at once. Press `/` to search: Enter opens the setting and lights up its row, and screen readers announce the results. The version, the guide, Reddit and the reset moved from the footer to **About**. Switches that are off show their knob again. Your settings do not change (#277, #282).
- **The address field grows when you edit it**: click it, or press Cmd+L (Ctrl+L on Windows), and it widens over the page so a long address and Vivaldi's suggestions have room, then shrinks back when you leave it, also with a click on an empty part of the sidebar. Same with the **URL bar** setting on or off; in a right-hand sidebar it grows to the left (#273, #282).
- **Close Duplicate Tabs.** When the same address is open more than once in the space, one tab stays: the one you are on, else the one you used last. In a tab's right-click menu and in the command bar (type `duplicate`). Tabs of a pin or favorite, tabs in a split view and tabs playing sound are never closed, and **Reopen Closed Tab** brings one back (#278).
- **Find the tab you are on.** When its row is scrolled out of view in the sidebar, a small pill with its icon and title shows at the top or bottom of the list, on the side where the tab is. Click it to scroll back to the tab (#279).
- **Double-click a favorite to go back to its saved page.** When its tab has moved on to another page, a double-click loads the saved address in the same tab. A single click still goes to the tab at once (#281).
- **Pins and favorites know a tab that opened on another page of their site.** Open a deeper page from a link, and the pin or favorite it goes to shows it as away, so you can go back to the saved page. That page used to count as the saved one (#282).
- **The Back button works on a tab that was asleep.** Vivaldi greys it out once the tab wakes up, even with pages to go back to: a click on it now goes back (#282).

## 0.1.46 - 2026-12-27
- **Back closes a tab a link opened, like Arc.** On a tab opened from a link on another tab (a link that opens a new tab, or Cmd+click), going back when there is no page to go back to closes the tab and returns you to the page the link was on. It works from the Back button, Vivaldi's Back shortcut (Cmd+Left; Alt+Left on Windows), and its Back mouse gesture (not Cmd+[, the rocker gesture or a two-finger trackpad swipe). Tabs you opened yourself, pinned links, favorites and split views are never closed this way, and a shortcut typed in a text field is left to the field. Turn it off with **Back closes opened tabs** in Vivarc Settings (#164, #168, thanks @groenroos).
- **Drag a tab to the top or bottom of the page to split it**: the dragged tab opens above or below the page, as left and right already did side by side. Near the left or right edge the side wins, and a page that is already split keeps its direction (#260, thanks @donguu).
- **The hidden sidebar (Cmd+S) slides away as soon as the pointer leaves it.** It waited about a second, and after a click on back, reload, Downloads or a profile chip it often stayed open until you moved over it and out again. **Vivarc Settings** > **Sidebar** has an **Auto-hide after** slider (100 to 1500 ms, 150 by default; Vivaldi's own is 800). Vivaldi uses the same delay for every bar that auto-hides, the panel bar included, and uninstalling Vivarc puts back the delay you had. The sidebar still stays while you type in the address bar or a menu is open (#162, #167, thanks @groenroos).
- **Link rules leave background tabs alone**: a tab that an extension opens in the background is no longer moved to a rule's space (#263).
- **The command bar steps aside for a page an extension opens**: when an extension opens a blank tab and then loads a page into it, the bar closes and the tab comes to the front. It stayed hidden behind the bar, and Escape closed it (#266).
- **Updates keep your auto-hide choices**: an update that reruns Vivarc's setup no longer turns auto-hide back on for a panel or bar where you had turned it off (#265).

## 0.1.45 - 2026-12-20
- **Profile shortcuts stay on open profiles**: Cmd+Ctrl+Left/Right (Ctrl+Alt+Shift+Left/Right on Windows) only switches between profiles that have a window open, instead of opening closed ones. To open a closed profile, click its avatar, press its number (Cmd+Ctrl+1 to 9, Ctrl+Alt+Shift+1 to 9 on Windows) or run **Open Profile: {name}** in the command bar (type `profile`). The arrows are off while a custom browser brand or brand version is set in Vivaldi's settings (#261).
- **Close navigated pinned tabs**: a new switch in Vivarc Settings, Tabs. With it on, the `–` button on a pinned tab that navigated away closes the tab and keeps the pin, instead of separating the page into a regular tab. Off by default (#254, thanks @donguu).
- **Closing the last page of a space stays in that space**: another space no longer shows for a moment before the command bar opens (#257, thanks @donguu).
- **The sidebar's bottom bar keeps its layout with a single profile**: its buttons no longer bunch up in the middle, and pressing Cmd no longer makes the sidebar jump down (#253, thanks @donguu).

## 0.1.44 - 2026-12-11
- **Link rules**: links opened from another app (Mail, Slack, Finicky...) go to the space a rule names, like Arc's Air Traffic Control. On a page, run **Always Open This Site Here** in the command bar to send that site's links to the space on screen; **Link Rules** lists your rules and Enter removes one. If Vivaldi has not lost focus once since it started, the first outside link is not routed (#252).
- **Import from Arc in one step**: run `./vivarc.py import-arc`, then **Import from Arc** in the command bar (type `import`). Each Arc space becomes an `Arc - <space>` folder with Favorites, Pinned (folder tree kept) and Unpinned. Running it again skips the spaces already imported (#250).
- **Arc space colours and link rules come along**: a space takes the colour of the Arc space with its name until you give it a theme, and Arc's "URL contains" rules become link rules (#251, #252).
- **View Archived Tabs** in the command bar (type `archive`) lists the tabs archived in the last 7 days; Enter reopens one in its space. **Archive Tab** archives the current tab (#248).
- **Tidy Tabs** in the command bar (type `tidy`) stacks the space's loose tabs by site (#247).
- **Copy Clean Link** in the command bar (type `clean`) copies the page's link without tracking parameters such as `utm_*` and `fbclid` (#245).

## 0.1.43 - 2026-12-05
- **Closing a tab stays in its space**: closing the active tab from the sidebar or the command bar no longer shows another space for a moment before coming back (#237, thanks @Deimokle).
- **Private windows keep your tab bar settings**: opening a private window no longer resets the tab bar's auto-hide and width (#241, thanks @groenroos for the report in #239).

## 0.1.42 - 2026-11-30
- **Vivarc on Reddit**: Vivarc now has a community, [r/vivarc](https://www.reddit.com/r/vivarc/), for help, setups and feature ideas. Open it from **Vivarc on Reddit** in the Settings panel's footer, the sidebar's right-click menu or the command bar (type `reddit` or `community`), or from **Join r/vivarc** on the Vivarc Guide (#234).
- **A logo and a new tagline**: Vivarc now has a logo, and its tagline is "Arc lives on in Vivaldi.", in the README and at the top of the Vivarc Guide (#233).

## 0.1.41 - 2026-11-29
- **Open the Vivarc Guide from Vivarc Settings**: a **Vivarc Guide** button in the Settings panel's footer, and **Vivarc Guide** in the sidebar's right-click menu, reopen the guide page that a new profile shows (#230).
- **A new look for the Vivarc Guide**: the page that opens in a new profile is laid out like Vivarc itself, with a live command bar demo, a theme preview and the full list of keyboard shortcuts (#231).

## 0.1.40 - 2026-11-29
- **Release notes after an update open the full releases list**, so you can scroll back through every release you skipped, not only the latest one (#228).
- **Pin to {folder} in the command bar**: type `pin to` and pick one of the space's pinned folders to pin the current page into it. A page already pinned in the space moves there; favorites stay where they are (#227).

## 0.1.39 - 2026-11-29
- **Update Vivarc closes its Terminal window when done** on macOS, 2 seconds after a successful update. The window stays open when the update failed or fell back (offline, `git pull` failed, Peek skipped) so you can read why. The first time, macOS may ask to let Terminal control Terminal. The change applies from the update after the one that installs it (#225).

## 0.1.38 - 2026-11-29
- **Drag a tab onto the page to split it**: drop a tab, pin or favorite from the sidebar on the left or right half of the page and it opens beside the active tab, up to 4 panes. A tab that is already in another split leaves it (#223).

## 0.1.37 - 2026-11-28
- **Release notes open after an update**: the first time Vivaldi starts after a Vivarc update, what changed opens in a new tab. Switch it off with **Show release notes after an update** in Vivarc Settings (#220).
- **The Settings panel shows the Vivarc version**: click it to open its release notes (#220).
- **Update Vivarc works from the sidebar on Windows**: the button used to open a blank tab in the background and nothing happened. It now opens in front, where Vivaldi asks to open Update Vivarc, and the blank tab closes once you switch to another tab (#221).
- Fix: on Windows, the background task now shows a notice when a new Vivarc release is out. It recorded the release as announced but showed nothing, so a PC whose Vivarc was too old to have the sidebar's update button never heard about it (#221).
- Fix: **Update Vivarc** run from a git checkout on a PC without git (common on Windows) downloads the latest release instead of re-applying the same code every time, which kept that PC on its old version (#221).

## 0.1.36 - 2026-11-28
- **A folded stack unfolds smoothly** when one of its tabs becomes active, the same way it does when you click it (#214).
- **The active tab's highlight slides** to the tab you switch to in the open tabs list (#213).
- **A closed tab folds away**: its row shrinks and fades while the tabs below slide up, instead of vanishing (#212).
- **Open tabs stay put when the sidebar updates**: a title or page change redraws only that tab's row, so the tab you hover keeps its close button instead of blinking (#210, #211, #215, #216).
- **Spaces can follow your system's light or dark mode**: pick Auto in the theme pop-up and the space colour flips with it (#209).
- **Twelve new space colours**, picked in OKLCH so each row matches in brightness: six soft tones and six deep ones (#208).
- **Tab buttons fade in** on hover instead of popping in, and the title no longer jumps (#207).
- **The space colour cross-fades** when you switch between themed spaces. Custom gradients switch at once (#206).
- **Pick your own gradient** for each space: in the theme pop-up, switch Gradient to Custom and drag the extra colours on the pad (#205).
- **Density, corners and motion** in Settings, Appearance: tighter or roomier rows and favourites, sharper or rounder corners, and full, reduced or no motion. Your system's Reduce Motion still applies (#204, #217).
- **The guide page matches Vivarc's look**: neutral surfaces, the same corners and motion, a soft accent glow, light and dark (#202).
- **The command bar marks what you typed** in each result's title, in bold with an accent underline (#200).
- **The command bar shows its keys** in a footer (Enter for the picked row's action, arrows, Esc), and an empty bar says what you can search (#201).
- **Each space's colour now drives the accent and a soft gradient.** Selected tabs, focus rings, switches and drop markers take an accent derived from the space theme, and the sidebar blends the colour into a gradient. Turn the gradient off with **Space gradient** in Vivarc Settings. Near-gray themes keep Vivaldi's accent (#199).
- **Keyboard focus shows an accent ring** on Vivarc's buttons, switches, sliders and pickers, selected text uses the accent colour, and the Vivarc Settings list gets a thin scrollbar. Fix: the settings switches no longer show a dark notch when on (#198).
- **Menus, the command bar, the theme editor and Vivarc Settings ease in** when they open, with a light spring, instead of appearing at once. Reduce Motion keeps a short fade (#197).
- **Menus and pop-ups fade out** when they close instead of vanishing (#203).
- **Reduce Motion applies to all of Vivarc**, not only with Liquid glass on: with the macOS or Windows setting on, nothing slides, scales or bounces (tiles, space chips, the copied toast, folders, the settings switch) and fades stay short. Corner radii and animation timings now follow one scale, so a few corners and durations shift slightly (#196).

## 0.1.35 - 2026-11-27
- **Tab completes in the command bar**, like Arc: it accepts the address completed inline, or fills in the row picked with the arrow keys (a suggestion's text, a tab's, bookmark's or history entry's address), and Enter then runs that row. Search shortcuts (`yt` then Tab) keep working, also when an address is completed inline (#192).
- Fix: **Import from Arc** puts each space's pinned tabs and folders in **Pinned** again. They landed in **Unpinned (today)**, and that day's tabs in **Pinned**, because the importer assumed Arc lists the pinned container first, and it can list the unpinned one first; it now reads Arc's own pinned and unpinned markers. Thanks @Deimokle (#182).
- Fix: on Windows, the hints in **Vivarc Settings** and the guide name Ctrl, Alt and the Windows menu instead of macOS keys and settings (Cmd+click, Cmd+T, Reduce Transparency, the menu bar) (#180).
- Fix: **Cmd+T** (Ctrl+T on Windows) opens the command bar only in the focused browser window, not in every open window, and never in settings windows, popups or over **Vivarc Settings**. Thanks @saurL (#104).

## 0.1.34 - 2026-11-15
- **Rename a space or change its emoji from its tile.** Right-click a space tile for **Rename Space** (its pinned folder is renamed with it, so its pins stay; a name another space already uses is refused) or **Change Emoji…** (it replaces the icon, empty clears it, Ctrl+Cmd+Space opens the emoji picker). Thanks @gulin-desigenr (#126, #176).
- **Cmd+L can edit the address in the command bar**, like Arc. Turn on **Edit the address in the command bar** in Vivarc Settings (off by default): the page's address opens in the command bar, selected, Enter loads what you typed in the same tab and Escape leaves the page as it was. Ctrl+L on Windows. Thanks @gulin-desigenr (#125, #144).
- Fix: with the **URL bar** setting off, the address field that appears when you edit the address stays inside a narrow sidebar instead of running past its edge, and drops the buttons on its right, as it already did with the setting on (#175).

## 0.1.33 - 2026-11-12
- **One theme per space**, like Arc. The theme editor (the palette next to the space name) saves the colour, intensity and grain of the space on screen, and switching spaces switches the theme. Spaces you have not edited keep the theme you had, and Reset only resets the space on screen. Thanks @gulin-desigenr (#145).
- **Tab stacks in the sidebar.** Vivaldi's tab stacks show as a group you can fold, with their name and number of tabs, instead of loose tabs, and Vivaldi's own second tab strip no longer covers the sidebar. Cmd+click (Ctrl+click on Windows) picks several tabs and Shift+click a range; right-click them for **Stack N Tabs** or **Close N Tabs**. A stacked tab's menu has **Remove from Stack**, and a stack's menu **Ungroup Stack** and **Close Stack**. Thanks @gulin-desigenr (#147).
- The **command bar** grows with large windows: above 1920 x 1080 it gets up to 20% bigger, text and rows included. Thanks @gulin-desigenr (#142).
- Fix: in the **command bar**, pressing Enter right after typing runs the result for what you typed, not for the text of a moment before, and search suggestions no longer hold back the other results on a slow network. Thanks @groenroos (#109, #110).
- Fix: a tab opened from a **Peek** preview (open in a tab) now really joins the space on screen. With more than one space it could stay behind in another space, shown greyed out in the sidebar but impossible to switch to, even with Cmd+Shift+[. Thanks @groenroos (#165, #166).
- Fix: the **Update Vivarc** button shows in every profile within about an hour of a release. Each profile checks GitHub at most once an hour, instead of every 12 hours (#172).

## 0.1.32 - 2026-11-12
- Fix: **pinned links and new tabs open in the space on screen.** After switching spaces with the space tiles, Vivaldi kept opening them in the space you came from. Vivarc now tells Vivaldi about every switch, including the ones made through a favorite or the tab switcher.
- A space tile shows the icon picked in Vivaldi's workspace editor when the space has no emoji, instead of the first letter of its name. The README mentions **Move to Space** (right-click a tab) for moving a tab to another space. Thanks u/blondedco on Reddit for the report (#169).

## 0.1.31 - 2026-11-11
- Fix: with the **URL bar** setting on, the address bar no longer spills past a narrow sidebar when you click into it, and the buttons on its right (feed, translate, install, bookmark) are hidden to leave the room to the address, which now runs to the end of the field instead of fading out before it. A site asking for the camera or microphone still shows its button there (#155, #156).

## 0.1.30 - 2026-11-11
- Fix: **Copy Link** in the sidebar menu (pinned tabs, favorites, tabs) and **Copy Current URL** in the command bar copy the link again. They silently did nothing while the page had focus (#153).

## 0.1.29 - 2026-11-11
- **Peek, the link preview, behaves like Arc's and can be turned off.** A plain click on Google results now opens the page normally; a plain click opens a preview only for a link to another site from a pinned tab, as in Arc. **Vivarc Settings** has a **Link preview (Peek)** switch (off, every link opens in its tab, at once, even on pages already open), plus **Preview links from pinned tabs**, the **Preview shortcut** (Option+click, Shift+click or none; Cmd+click always opens a new tab) and **Dim the page behind**. The tabs Peek opens behind a preview no longer show up in the sidebar, a space, the tab switcher or tab search, and the preview keeps Arc's controls only: close, open in a tab, split view, copy link. The first preview says what it is and where to turn it off. Thanks u/yapesochek on Reddit for the report (#150).

## 0.1.28 - 2026-11-10
- Fix: the update reminder works when you installed from a checkout in Documents, Desktop or Downloads. macOS hides those folders from background jobs, so the reminder never ran and no popup appeared after a Vivaldi update. It now runs the copy in `~/.vivarc/app`. Run `./vivarc.py reminder on` once to switch an existing reminder over.

## 0.1.27 - 2026-11-09
- Fix: dragging a favorite to a new place in the grid is reliable. A drop in the gap between tiles lands next to the closest tile instead of at the end of the grid, the drop marker shows on the glass theme, and tiles no longer grow under the pointer while you drag.
- Fix: a hovered favorite in the top row is no longer cut off at the top of the sidebar on the glass theme.
- The palette icon that opens the theme editor, next to the space name, is always shown and a little brighter, instead of appearing only on hover.

## 0.1.26 - 2026-11-09
- **A quiet Update Vivarc button replaces the update dialog.** When a new release is out, a small button appears above the space bar in the sidebar, like Vivaldi's own update button. Click it to update, as the dialog's Update button did; right-click it for **Copy Update Command**, **What's New** or **Later**. macOS shows a Notification Center banner instead of the blocking dialog (Windows no longer asks). Vivarc checks GitHub at most every 12 hours; **Check for updates** in Vivarc Settings turns it off. Thanks @groenroos (#100).
- A tab's right-click menu in the sidebar has more of Vivaldi's: **Reload Tab**, **Split View** (side by side or top and bottom, **Close Split View** when the tab is in one), **Move to New Window**, **Move to Window** (one entry per other window) and **Move to Space** (one per other space, without switching to it). Thanks @groenroos (#128).
- Fix: the space bar stays at the bottom of the sidebar, above the bottom bar, however few tabs the space has; before, it sat right under the last tab. Thanks @groenroos (#101).
- Fix: updating Vivarc no longer resets the Auto-Hide choices you made in Vivaldi (for example Tab Bar, which Cmd+S toggles). The first install still starts with the sidebar visible. Thanks @groenroos (#99).

## 0.1.25 - 2026-11-08
- **A favorite has one tab for every space, like Arc.** Clicking a favorite whose tab is in another space brings that tab to the space you are in instead of opening a second one, and clicking it back in the first space moves it back. A favorite in a split view stays where it is. Pinned links still belong to their space. Thanks @gulin-desigenr (#120).
- Closing the active tab keeps you in its space, on the space's most recent tab, instead of jumping to another space. Closing the last page of a space leaves you in it with the command bar open. Vivaldi still switches space for a moment first, so you may see a brief flash. Thanks @gulin-desigenr (#118, #75).
- Fix: closing the command bar in an empty space by clicking outside it no longer closes the space's only tab (which sent you to another space), and the click still reaches the space, tab or favorite you clicked. Thanks @gulin-desigenr (#119).
- Fix: a click on the page now closes the sidebar's right-click menus and the theme editor; before, only Escape did. Thanks @gulin-desigenr (#116).
- Fix: removing a pin or favorite now removes its link from the tab, so the tab can be archived and bound to a new pin again, and **Close Split View** works. Vivaldi keeps a key that is only left out of a tab's data; Vivarc now writes `null`, which removes it. Thanks @gulin-desigenr (#115).
- Fix: a space folder in Vivaldi's bookmark trash is no longer a space, so a deleted space, or a new one with the same name, does not bring back the old pins. Thanks @gulin-desigenr (#117).
- Fix: a suggestion that is a full web address (`https://...`) opens that page instead of searching for it. Thanks @groenroos (#111, reported in #108).

## 0.1.24 - 2026-11-08
- Sidebar: *Clear* next to the divider is always visible, dimmed, instead of only on hover, like Arc. A new Cmd+T quick action **Clear All Tabs** does the same from the keyboard (type `clear` or `close`): it closes the open tabs below the divider, exactly like the button, and leaves favorites, pinned tabs and other spaces alone.
- Docs: profiles on the same Vivaldi account share bookmarks, and so Vivarc's favorites and pinned folders. The README, the guide page and the technical notes now say to sign each profile into its own Vivaldi account to keep profiles apart and still sync each one.

## 0.1.23 - 2026-11-07
- Clicking a pinned folder twice quickly only opens and closes it. Before, the double-click reached Vivaldi's tab bar, which opened a new tab and the command bar. Thanks @gulin-desigenr (#83), after the guard @saurL first wrote in #58.
- A click on a space tile or a sidebar row no longer gets lost while pages load: the sidebar redraws only for its own window's tabs, and waits while a mouse button is held. Thanks @gulin-desigenr (#84).
- Fix: a tab could vanish from the sidebar when Favorites held a folder with a link to the same site. Links inside such folders are not drawn, but they claimed the tab; now only the favorites and pinned links the sidebar shows do. Thanks @gulin-desigenr (#88).
- Switching spaces has a short transition: the sidebar fades and slides in over 220 ms and the page fades in. The switch itself is not delayed, and Reduce Motion turns the transition off. Thanks @gulin-desigenr (#85).
- Fix: switching to an empty space works again, and opens the command bar there for an address. Before, the command bar opened over the old space; on Vivaldi 8.3 the space did not change at all, because Vivaldi ignores a workspace written into a new tab. Thanks @gulin-desigenr (#89), with the native workspace switch @saurL first tried in #58.
- **Mute a single tab, like Arc.** A tab that is playing sound shows a speaker in the sidebar, on its row, its pinned row or its favorite tile; click it to mute the tab, and click the crossed-out speaker to unmute it. Right-click a tab, or a pin or favorite with an open tab, for *Mute Tab* / *Unmute Tab*. Thanks @KevinJulien34 (#95).
- **URL bar at the top of the sidebar, like Arc**: a new switch in Vivarc Settings (off by default). On, the address bar is always shown under the back, reload and forward buttons; off, it stays hidden until you press Cmd+L (Ctrl+L on Windows), as before. Thanks @KevinJulien34 (#96).

## 0.1.22 - 2026-11-06
- **Archive inactive tabs, like Arc** (off by default; turn it on in Vivarc Settings). A tab you have not opened for the chosen time, 12 hours by default and from 1 hour to 7 days, is closed. Tabs bound to a pinned link or favorite, Vivaldi-pinned tabs, split views, tabs playing sound and the tab you are on are never closed. Bring one back with Reopen Closed Tab. It only runs while a Vivaldi window is open, and each window looks after its own tabs.

## 0.1.21 - 2026-11-05
- **Ctrl+Tab switcher, like Arc's.** Hold Ctrl and press Tab to open a row of your five latest tabs with thumbnails; Tab or Shift+Tab (or the arrow keys) move through it, and holding Tab keeps moving faster and faster. Let go of Ctrl to switch. A quick Ctrl+Tab goes straight to the previous tab. A tab you open or focus takes the first place and the oldest drops out. Ctrl+Tab and Ctrl+Shift+Tab are taken from Vivaldi's own tab cycling; Vivaldi reads shortcuts at launch, so a profile needs one restart after it is updated.

## 0.1.20 - 2026-11-05
- The Cmd+T command bar is more compact, closer to Arc's: smaller text, rows and icons. Its top edge no longer moves as results come and go; it sits where a full list would be centred in the window, and only the bottom grows or shrinks.

## 0.1.19 - 2026-11-05
- Fix: the Cmd+T command bar always searched DuckDuckGo, whatever search engine you picked in Vivaldi's settings. Searches and suggestions now use your default engine (the private one in a private window), and change as soon as you pick another. An engine without a suggestions service gets no suggestions instead of DuckDuckGo's. Thanks @groenroos (#65).
- Pinned folders slide open and shut instead of appearing at once. With Reduce Motion on, they still open instantly. Thanks @dknz7 (#59).

## 0.1.18 - 2026-11-05
- **Windows support.** Install with `irm https://raw.githubusercontent.com/KASOGIT/vivarc/main/install.ps1 | iex` (needs Python 3). Ctrl stands in for Cmd: Ctrl+T command bar, Ctrl+S sidebar, Ctrl+Shift+C copy URL, Ctrl+Alt+Left/Right spaces, Ctrl+Alt+N new space, Ctrl+Alt+Shift+Left/Right and 1..9 profiles. **Update Vivarc** and **Uninstall Vivarc** are in the Start Menu, and a scheduled task re-applies Vivarc by itself after each Vivaldi update. macOS is unchanged.
- Site icons show up straight away for pins, favorites and tabs restored after a restart: when no open tab has provided one yet, Vivarc takes it from Vivaldi's own favicon database (filled by browsing and Sync). Before, these showed a letter until the site had been opened once.
- Files Vivarc writes now always use Unix line endings, and the repository has a `.gitattributes`, so a checkout made on Windows keeps `install.sh` working.
- Tests run on macOS and Windows in GitHub Actions.
- Windows: a Vivaldi in a custom place keeps working after an update, because the Update and Uninstall launchers pass along the `--app` and `--data-dir` it was installed with. `--app` also accepts `vivaldi.exe`, and a portable copy without version folders is found. Thanks @saurL (#58), whose Windows work inspired these.

## 0.1.17 - 2026-11-05
- Fix: after updating to Vivaldi 8.3, the profile chips floated at the top right of the empty space under the tabs. They are back at the bottom-left of the sidebar with the Downloads button at the bottom-right.

## 0.1.16 - 2026-10-28
- **Uninstall Vivarc**: the installer now also leaves `~/Applications/Uninstall Vivarc.app` next to Update Vivarc. It quits Vivaldi, restores your settings, removes Vivarc and reopens Vivaldi, so removing or reinstalling no longer needs Terminal.
- Docs: the README and the guide page now say that a sidebar hidden with Cmd+S slides back in when you move the pointer to the left edge of the window.

## 0.1.15 - 2026-10-27
- Right-click a space tile and pick **Delete Space…** to remove it; a second step asks first and says how many tabs will close. The space's Pinned folder stays in your bookmarks and comes back if you create a space with the same name. The default space cannot be deleted.

## 0.1.14 - 2026-10-27
- The update reminder also tells you when a new Vivarc release is out: one dialog per release, and on yes it runs Update Vivarc. It needs the reminder to be on (`reminder on`).

## 0.1.13 - 2026-10-27
- Fix: sites could not ask for the camera or microphone (Google Meet's "Allow" did nothing). Vivaldi shows these requests under the address bar, which Vivarc keeps collapsed, so they were invisible. The address bar now floats over the sidebar, as with Cmd+L, while such a popup is open, and is no longer cut off by the page when a theme is on.
- **Liquid glass** (off by default; turn it on in Vivarc Settings): a translucent, blurred sidebar, menus, command bar and dialogs, following Apple's Liquid Glass guidance (glass only for navigation and controls, never stacked, legible text) and falling back to solid surfaces when macOS has Reduce Transparency or Increase Contrast on. A **Glass opacity** slider in the settings goes from clear to frosted.
- **Vivarc Settings**: Cmd+T, type `settings`, or right-click the sidebar and pick Vivarc Settings… to switch features on and off live: the space bar, the compact bottom bar and search suggestions. Saved per profile and applied in all of the profile's windows; `~/.vivarc/config.json` still sets the starting values.
- Cmd+T quick actions **Collapse All Folders** and **Expand All Folders** fold or unfold every pinned folder in the sidebar at once (type `collapse`, `expand` or `folders`).

## 0.1.12 - 2026-10-26
- Spaces: Vivaldi workspaces become Arc-style spaces. A row of emoji tiles under the sidebar switches between them; each space lists only its own tabs (Clear and Close Other Tabs stay inside it) and has its own Pinned folder, named after the workspace (an imported `Arc - Work` folder goes with a workspace called Work, and a new workspace gets an empty one). Favorites are shared by every space, and a tab you open (command bar, link, sidebar) stays in the active space. A space only groups tabs: logins are shared, profiles remain the way to separate them.
- Cmd+Option+Left/Right now switches to the previous/next space (Vivaldi's own workspace commands). The profile switcher's previous/next moves to Cmd+Ctrl+Left/Right; Cmd+Ctrl+1..9 is unchanged.
- **Ctrl+Cmd+N** opens Vivaldi's Create Workspace dialog (name, icon or emoji). The **+** tile under the sidebar and **Create New Space** in the Cmd+T bar remind you of it: a mod cannot press a shortcut for you.

## 0.1.11 - 2026-10-24
- Right-click a favorite or a pinned tab and pick Rename… to change its name. A favorite's name is edited in a field under its row (the tile only shows the icon); Enter saves, Escape cancels.
- Fix: some favorites (Gmail for example) showed a letter instead of their icon after restarting Vivaldi, until they were opened again. Large favicons are now shrunk to 64px before being cached, instead of not being cached at all.
- Profile switcher: the bottom bar shows your Vivaldi profiles as round avatars in place of the account button. Click one to open or focus that profile, or press Cmd+Ctrl+1..9. A **+** creates a new profile and right-clicking your own avatar opens Vivaldi's profile manager.
- Cmd+Option+Left/Right switches to the previous/next profile, like Arc's spaces (it replaces Vivaldi's own use of that combo for switching tabs; Ctrl+Tab still cycles tabs).
- Every profile now gets the Downloads button in the bottom bar (profiles without Vivaldi's VPN button never had it).

## 0.1.10 - 2026-10-24
- Fix: with a theme on, the hidden sidebar (Cmd+S) still could not be clicked when it slid back in on hover.

## 0.1.9 - 2026-10-24
- Fix: with the sidebar hidden (Cmd+S), nothing in it could be clicked when it slid back in on hover.

## 0.1.8 - 2026-10-24
- The favorites grid shrinks its tiles (down to 72px) before dropping a column, instead of jumping straight from 3 to 2 columns.
- The sidebar can no longer be resized below 220px.

## 0.1.7 - 2026-10-23
- Like Arc, a pinned tab stays on its pin when you navigate inside it, instead of turning into a separate open tab and leaving the pin looking closed. The row shows a `/` and the current page's title (the pin's name is in the tooltip); hover it for "Back to pinned page" and "Separate From Pinned Tab" (also in the right-click menu, and for favorites). The link is stored in the tab's session data, so it survives a restart.
- Behaviour change: only the tab bound to a pin is hidden from the open tabs list. A second tab on the same site now shows up as a regular tab.

## 0.1.6 - 2026-10-23
- Update Vivarc is now a real app (`~/Applications/Update Vivarc.app`) that you can drag to the Dock; it opens the update script in Terminal. The plain script moved to `~/.vivarc/` and the old one in `~/Applications` is removed on the next install.

## 0.1.5 - 2026-10-23
- Fix: the installer's questions ("Quit Vivaldi now?", the App Management "press Enter" step) never reached the terminal and always fell through to "nothing was changed". They now work.
- `update` (and so Update Vivarc and the reminder) closes Vivaldi by itself, and the Update Vivarc script reopens it afterwards, also when the update fails.

## 0.1.4 - 2026-10-23
- Optional update reminder: `install` asks once; when a Vivaldi update has removed Vivarc, a dialog offers to bring it back (opens Update Vivarc). Turn it on or off with `reminder on|off`; `uninstall` removes it.

## 0.1.3 - 2026-10-23
- `update` command: fetches the latest release (or pulls a git checkout) and re-applies it. The installer leaves a double-clickable "Update Vivarc" in your Applications folder that runs it after a Vivaldi update and reopens Vivaldi. `uninstall` removes it. If you are on 0.1.2, paste the install line once to get it.

## 0.1.2 - 2026-10-23
- One-line installer for everyone (also updates and repairs): downloads the latest release and runs it, no git needed.
- The installer checks that macOS allows editing Vivaldi before changing anything, opens the App Management settings page and waits, offers to quit Vivaldi, refuses to run as root, and detects files left owned by root after an earlier sudo run.
- `apply` works while Vivaldi is open; the bundle is written atomically.

## 0.1.1 - 2026-10-23
- Fix: the sidebar could stay empty after a restart when tab events cancelled the first bookmark load.
- Added a contributing guide, issue templates and a demo GIF in the README.
- Quick actions Split View: Side by Side, Split View: Top and Bottom and Close Split View, built on Vivaldi's tab tiling. A split tab shows a ◫ mark in the sidebar.

## 0.1.0 - 2026-10-23
- Sidebar: favorites grid, pinned folders, divider with Clear, open tabs in one scrollable panel.
- Drag and drop between favorites, pinned folders and open tabs; context menus; inline folder rename.
- Command bar on Cmd+T: tabs, bookmarks, history, URLs, search suggestions, `yt` + Tab engine mode.
- Cmd+Shift+C "Copied Current URL" toast.
- Theme editor: sidebar colour, shade and grain, saved per profile.
- Layout applied to every profile: address bar and back/forward/reload inside the sidebar toolbar, profile and Downloads buttons at the bottom, panel bar on the right with auto-hide, status bar in overlay mode, sidebar width 323.
- First run of a profile: starter favorites (Gmail, Calendar, Drive, YouTube, GitHub, Maps) and example pins (a link, a folder, a nested folder); the guide page replaces Vivaldi's welcome tab.
- Quick actions in the command bar, 18 built-in search shortcuts, Cmd+S sidebar toggle, Downloads button, guide page.
- Profiles created after install are set up automatically, live (no restart). The stylesheet is embedded in the injected script: no CSS-mods folder or Vivaldi flags.
- Installer with backups, per-profile snapshots, uninstall; Arc importer (spaces to bookmarks, site icons).
- Optional Peek link preview, downloaded from upstream at a pinned commit.

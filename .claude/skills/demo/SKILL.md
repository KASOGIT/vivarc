---
name: demo
description: Record or remake the Vivarc demo GIF / video (docs/demo.gif) in a throwaway Vivaldi profile, change its storyboard, or re-encode it. Use when asked to make, redo or tweak the demo, the README GIF, or a promo video of Vivarc.
---

# Recording the Vivarc demo

Everything lives in `tools/demo/`. It runs a second Vivaldi with its own `--user-data-dir` (`~/.cache/vivarc-demo/profile`,
DevTools on port 9335), so the user's profiles are never touched. macOS only.

```sh
./vivarc.py apply              # the demo films whatever Vivarc is applied to /Applications/Vivaldi.app
tools/demo/demo.sh setup       # once: fresh profile, Vivarc shortcuts, English UI, spaces/pins/tabs, consent walls dismissed
tools/demo/demo.sh rehearse    # play the storyboard without filming
tools/demo/demo.sh record 60   # film N seconds (the take is ~56 s)
DEMO_LENGTH=56 tools/demo/demo.sh encode   # -> ~/.cache/vivarc-demo/demo.gif (1100 px, 12 fps, ~15 MB) + demo.mp4 (2560 px)
cp ~/.cache/vivarc-demo/demo.gif docs/demo.gif
tools/demo/demo.sh clip split-drag 10.8 15.2   # short README clips cut from take.mov -> clips/<name>.gif (900 px)
tools/demo/demo.sh stills      # README screenshots (sidebar, command-bar, settings, theme, split, spaces) -> stills/
tools/demo/demo.sh clean       # quit the demo Vivaldi and delete its profile
```

Steps:
1. Tell the user, in one line, that `rehearse`, `record` and `stills` move the real mouse and type for about a minute:
   hands off, and no other window over the demo window (input goes to whatever is frontmost; `demo.sh` raises the demo
   Vivaldi first, and `input` stops with exit 2 if another app comes to the front).
2. Edit the storyboard in `tools/demo/take.mjs` (the STORY section), and the start state in `tools/demo/reset.js` (every
   favorite, pin, setting or tab the story adds must be undone there).
3. `rehearse`, then `record`. Check the take before encoding: a contact sheet is
   `ffmpeg -i ~/.cache/vivarc-demo/take.mov -vf "fps=1/2,scale=480:-1,tile=5x6" -frames:v 1 sheet.png`, then read it.
4. Encode, show the user the GIF (`open -R`), and only replace `docs/demo.gif` (on a branch, with a PR) once they approve.
5. README media: the clips (`split-drag`, `liquid-glass`, `spaces`) and stills go to `docs/screenshots/`. Clip times move
   with the storyboard: find them on a 1 fps contact sheet (`fps=1,scale=400:-1,tile=8x6`, one frame per second, row-major).

## What was learned (Vivaldi 8.3, 2026-11)

- Spaces: workspaces written into Preferences, or a `workspaceId` in a tab's `vivExtData`, are ignored. `seed.js` creates
  spaces with Vivaldi's own workspace manager (webpack module exposing `addWorkspace`). `vivaldi.tabsPrivate.move({workspaceId})`
  moves a tab into a space, but only once that space has been on screen in the window (before, it answers
  `invalid workspaceId`).
- The default space cannot be switched to by id when it has no tab, and Vivarc stamps a tab without a workspace into the
  space on screen. So `seed.js` opens the Home tabs first, before any space exists, and comes back to Home by activating
  one of them. The theme reset in `reset.js` acts on the space on screen, so it runs after Home is back.
- New tabs report their URL in `pendingUrl` until they load; match `pendingUrl || url`.
- Testing a change in the throwaway profile needs it applied to `/Applications/Vivaldi.app` (quit the user's Vivaldi
  first). A `ditto` copy patched with `VIVARC_APP=<copy> ./vivarc.py apply` is rejected by Gatekeeper ("Vivaldi is
  damaged"), even after `xattr -cr` and `codesign --force --deep -s -`.
- Vivaldi opens new tabs in the workspace its own switch action last activated; activating a tab of another space does
  not change it, so the sidebar calls the switcher whenever the active tab lands in another space.
- Synthetic CDP input shows no cursor, so `input.swift` posts real CGEvents with an eased pointer. Vivaldi drops key events
  that only carry a unicode string, so `type` uses real key codes (US layout; add keys to `codes` when a word needs them). Set `flags` to none on every typed key, or a Cmd held by the
  previous shortcut leaks into the letters and they vanish.
- The first click into a background window only focuses it: a right-click sent then just selects the tab. `play()` clicks
  an empty part of the sidebar first.
- A fresh profile has tab bar auto-hide on (the sidebar slides away when the pointer leaves); setup turns it off.
- Positions shift as the story runs (a new favorites row, the URL bar). `take.mjs` reads each element's rect right before
  clicking it; never hard-code coordinates for Vivarc UI.
- Cmd+S (hide the sidebar) only takes effect visually once the sidebar's URL field loses focus; blur it through CDP,
  not Escape, which turns on tile ordering mode in a split view.
- Turn off the update pill (`updateCheck`) or "Update Vivarc" shows in the sidebar.
- GIF: one palette for the clip with `diff_mode=rectangle` gives ~22 MB at 1280 px / 15 fps for 56 s, ~15 MB at
  1100 px / 12 fps; per-frame palettes weigh ~230 MB.
- Drag and drop (`input drag`): real CGEvents start an HTML drag after a few `leftMouseDragged` pixels; the pointer must keep
  moving over the target for the drop zone to show, so `drag` lingers before letting go.
- A Settings row is on screen only while its pane is open (the window opens on Appearance); a choice is a row of options, click the one you want.
- Consent walls (Unsplash, Dribbble) are dismissed by `warmup.mjs` in every page of that site: a space's own
  unloaded tab of the same site may be listed first.
- Query `glass` in the command bar to open Vivarc Settings; `settings` picks Vivaldi's own Settings first.
- `vivarc.py status` prints the repo version; the version the demo films is the one in Settings, About. Re-apply
  (`./vivarc.py apply`, the user's Vivaldi closed) when they differ.

# Arc-like features from other browsers

Status: research, round 1 (2026-12-07). No code changed.

## Question

Which UI/UX features from the current Arc-like browsers (Dia, Crest, the reference browser, Zen, SigmaOS, Arc itself) are worth bringing to Vivarc, given what a Vivaldi mod can do?

- Inputs: the product pages of the reference browser, crestbrowser.com, diabrowser.com, zen-browser.app (+ docs), sigmaos.com, arc.net; Vivarc's README, HOW-IT-WORKS, design-polish plan and code.
- Expected outcome: a ranked shortlist with a feasibility verdict per feature, and a decision on what goes to `/feature` first.

## Context

- **Arc shuts down on December 22, 2026.** New accounts stopped October 22. Dia (same team) is the official successor, and the reference browser and Crest both sell themselves as the place for Arc users to go. The reference browser offers one-click import of spaces, pins, folders, favorites, split views, themes and Air Traffic Control rules.
- Features shared by several browsers, which users now expect: spaces with their own tabs, split view, link preview (Zen Glance, SigmaOS Command-hover), routing links to a context (Arc ATC, Dia Link Rules, Crest Link Routing), chrome-hiding focus mode, auto-archive.
- Features found in one browser only:
  - Crest: Sub-Spaces (shared logins, separate tabs), biometric private spaces, Super Copy (strip trackers).
  - Dia: AI tab naming, saved split layouts, Morning Brief, Live Work (GitHub/Notion in the tab bar).
  - SigmaOS: tabs as tasks (lock, done), Magic Theme (UI follows site color).
  - Reference browser: per-site WebKit engine, agent CLI.

Vivarc already covers the sidebar, pins, stacks, command bar, drag-to-split, spaces, per-space themes, Peek, Ctrl+Tab switcher, hide-sidebar, auto-archive and a partial Arc importer (README "What you get").

## Constraints

- The mod uses only `chrome.*` (tabs, sessions, history, webNavigation, windows) and `vivaldi.*` (prefs, tabsPrivate, runtimePrivate, thumbnails, searchEngines). It cannot call Vivaldi commands.
- The workspace list is read-only. Vivaldi 8.3 ignores a `workspaceId` written into a new or existing tab's `vivExtData` (`src/js/07-workspaces.js:159`). `docs/HOW-IT-WORKS.md:95` still says otherwise and needs fixing. Moving a tab between spaces works only through `vivaldi.tabsPrivate.move` (`src/js/10-sidebar.js:181`).
- No page injection outside Peek. This is why Boosts (P6) was rejected in `design-polish.md`.
- Spaces share cookies. Only profiles isolate logins (`HOW-IT-WORKS.md:101`).
- No dependencies, no build step, macOS and Windows.
- Escalation (CLAUDE.md): Arc import, anything that reads or writes user data, new stored data, preference patching, architecture choices.

## Options

| | Feature (source) | Value | Feasible in the mod | Effort | Escalation |
|---|---|---|---|---|---|
| A | Arc import upgrade (reference browser) | H | Partial. Favorites, pinned folders and site icons are done. Split views are flattened to links (`tools/arc_import.py:78`). Themes and ATC rules are not imported. Workspaces cannot be created. | M | Arc import, user data |
| B | Link routing to a space (Arc ATC, Dia, Crest) | H | Partial, needs a spike. Moving a tab works. Telling an externally opened tab apart from one opened by Vivarc, bookmarks or extensions is unproven (about 20 `chrome.tabs.create` sites, two `onCreated` listeners). Routes to a space only, never to a profile. | L | Architecture, user data |
| C | Copy clean link (Crest Super Copy) | M | Yes. `copyText` (`00-core.js:77`) plus one command bar action. | S | None |
| D | Magic theme (SigmaOS) | L | Unproven. `theme-color` needs page injection, and favicon pixel reads are untested. | M | Pattern deviation |
| E | Tab lock, never archived (SigmaOS, Crest Keep Loaded) | L | Yes. Extend `keep()` (`12-archive.js:16`) with a `vivExtData` flag. Pins are already exempt, so the gain is small. | S | New stored key |
| F | Archived tabs list with restore (Arc archive) | H | Yes, with Vivarc's own store. The direction was approved in #121, with storage limits and a test for them. | M | User data |
| G | Saved split layouts (Dia Splits) | M | Reopening works through the tiling write (`20-command-bar.js:111`). Where to store the layout is open, since bookmarks carry no metadata. | M | User data, pattern |
| H | Tidy tabs by domain, no AI (Dia Organized Tabs, Arc Max) | M | Grouping: yes, through `stackTabs` (`10-sidebar.js:671`). Writing the stack name is unproven. Welcomed in #123. | S-M | None |
| I | Quick window for external links (Little Arc, Crest) | M | Unproven: whether the mod loads in a popup-type window. Shares B's detection problem. | L | Architecture |
| J | Focus mode (SigmaOS F, Zen Compact) | L | Already there: Cmd+S auto-hide. Same reasons as the rejected P7. The real ask is #162 (more responsive auto-hide). | S | Preference patching |

Not feasible or out of scope:
- Per-space login isolation (Crest Sub-Spaces, Zen containers): Vivaldi workspaces share cookies.
- Biometric private spaces: no OS API from a mod.
- AI features (Morning Brief, Ask, Decks, AI naming): need a model service, a dependency, and data leaving the machine.
- Live Folders from GitHub or Notion: need auth.
- Boosts: rejected as P6.
- Per-site WebKit: engine-level.

## Recommendation

In this order:

1. **A, importer slice, before December 22.** The deadline matters only for getting attention: the importer reads Arc's local files, so it keeps working after the shutdown. The exception is Windows, where the data lives in Arc's MSIX package cache (`vivarc.py:1152`) and may go when Arc is uninstalled.
   - Add per-space themes as a seed file next to the icons, keyed by space name (themes are stored by workspace id, `40-theme.js:19`).
   - Keep split views as a named subfolder instead of flattening them, so G can reopen them later.
   - Fix README.md:259, which says the importer covers "spaces and site icons" when it already brings favorites and pinned folders.
   - Risk: where Arc stores themes is unverified.
2. **C, copy clean link.** The smallest change and needs no escalation. A pure `cleanUrl` on `window.__vm` plus one quick action.
3. **H, tidy tabs.** The maintainer asked for it in #123. A pure grouping function in `09-stacks.js`, run through `stackTabs`. Ship stacks without names if writing the name fails.
4. **F, archived tabs list.** Direction already approved in #121, in two steps:
   - Archive Tab and View Archived Tabs, restoring into the original space.
   - Then auto-archive goes through the same store.
5. **B and I, one spike first.** The spike answers one question: can an externally opened tab be detected without pulling bookmark or extension tabs out of their space? Build nothing before it.

Drop D, E and J. Leave G until A has preserved split views.

## Decision

Round 1 (2026-12-07), by the maintainer:

- Go: A (Arc import upgrade), C (copy clean link), H (tidy tabs), F (archived tabs list).
- A: the mod creates the imported bookmarks itself, a one-step import, replacing the manual HTML import per profile. This writes user data at runtime, so it needs its own design (below) before code.
- B: run the detection spike now, alongside the first features.
- D, E, J dropped. G waits until A keeps split views.
- F: keep at most 100 archived tabs for at most 7 days, dropping the oldest first.
- Arc data folder: the crew may read it, read-only, to find where themes, split views and ATC rules are stored (round 2).
- C then H go to `/feature` now, each as its own PR.

## Status (2026-12-07)

- C: merged (#245). H: merged (#247). F: merged (#248).
- B spike: done, below.
- A1, one-step import: merged (#250). The seed is bundled by `apply`, Import from Arc creates the folders, a second run skips spaces already there, every Arc profile goes into the current Vivaldi profile, and a plain uninstall keeps the seed (`--purge` removes it).
- A2, Arc colours: merged (#251). Read-only fallback: a workspace with no saved theme takes the colour of the Arc space with its name, once this profile holds its `Arc - ` folder. Gradient themes are not read.
- B and A3, link rules with Arc's rules imported: in review (branch `feat/link-routing`). Window focus is tracked with `chrome.windows.onFocusChanged`, since `document.hasFocus()` is false whenever a page has focus. Links are routed one at a time. Arc rules with a condition other than one "URL contains" are skipped.

## B and A3: decision and spec (2026-12-08)

Decided by the maintainer:
- Rules live in the profile's store (`routes`), edited from the command bar: **Always Open This Site Here** adds a rule for the current tab's site and space, **Link Rules** lists them and Enter removes one.
- Only tabs from the spike heuristic are routed: a new tab with no opener, created while the window has no focus. Tabs Vivarc opens itself are excluded.
- A rule matches when its text is found anywhere in the URL, case-insensitive. The first matching rule wins.
- Arc's rules go into the seed and Import from Arc adds them to the profile's rules, with no duplicates. Rules pointing to "most recent space" are skipped.

Spec (pure, `window.__vm.routes` in `src/js/14-routes.js`):
- Rule: `{contains, space, name}`. `space` is a workspace id (0 is the default space) or null, and `name` is the space name when the rule was made.
- `match(rules, url)`: first rule with non-empty `contains` found in `url`, ignoring case, else null.
- `target(rule, workspaces, defaultName)`: `space` when it is 0 or a workspace with that id still exists. Otherwise the workspace whose name matches `name` (trimmed, case-insensitive), or 0 when `name` matches `defaultName`. Else null.
- `add(rules, rule)`: replaces the rule with the same `contains` (trimmed, case-insensitive), else appends.
- `remove(rules, contains)`.
- `merge(rules, arcRoutes)`: `{contains, space: title}` from the seed becomes `{contains, space: null, name: title}`. Returns `{rules, added}`, skipping an empty or already present `contains`.
- `external(tab, focused, windowId)`: the tab is in this window, has no `openerTabId`, and the window was not focused.
- `siteOf(url)`: the host of an http(s) URL without `www.`, else null.

Routing (10-sidebar.js `onCreated`): when `external` holds and a rule's target differs from the tab's space, the tab moves there with `tabsPrivate.move` and becomes active. An empty target space is switched to with the URL, and the original tab closes. No match, a missing target, or the tab's own space: nothing changes.

Arc (tools/arc_import.py): `seed()` adds `routes: [{contains, space}]` from `StorableLinkRouting.json`: only `urlMatch` / `contains` with text, and a destination that is one of the seed's spaces (using its deduplicated title).

## B spike: telling an external open apart (measured on Vivaldi 8.3.4191, throwaway profile)

The mod logged `chrome.tabs.onCreated` and `chrome.windows.onFocusChanged` while a URL was opened from outside, by launching the Vivaldi binary with the profile's `--user-data-dir` and the URL, which is what macOS does for a link clicked in another app.

- External open: `onCreated` arrives with `openerTabId` unset and `active: true`, already stamped with the space on screen (`workspaceId` in `vivExtData`). Then `onFocusChanged` arrives for the window, 1 ms later. `document.hasFocus()` was false until then.
- Tab created by the mod: `openerTabId` was unset even when one was passed, and `active` was whatever the call asked for.
- Signal for B: a tab created with no `openerTabId` while the Vivaldi window does not have focus. A tab opened from Vivaldi's own UI (bookmark, Cmd+T, link) needs the window focused first. A tab Vivarc creates itself is excluded by flagging it at the call site, like `reopenInSpace` holds off the stamp.
- Not covered: a link opened from another app while Vivaldi is already focused (the other app has focus, so this should not happen), Windows. Extension-opened tabs were measured later (Claude in Chrome bug, 2026-12-20): they look like an outside link when active, so `external` also requires `active` (see HOW-IT-WORKS).
- Moving the tab: `tabsPrivate.move` refuses a space with no tab (see HOW-IT-WORKS); routing into an empty space goes through the space switch, as `reopenInSpace` does.
- Verdict: B is feasible as a heuristic. It needs an ATC-style rule list (Arc's `StorableLinkRouting.json` maps to it) and its own `/feature` round.

## Round 2: Arc data format (read-only pass over the maintainer's Arc folder)

Only structure is recorded here, no personal values.

- **ATC rules**: `StorableLinkRouting.json`, which the importer does not read yet.
  - Top level: `{version: 1, defaultDestination, rules: [...]}`.
  - A rule is `{id, destination, sourceComponents: [{componentType: {urlMatch: {_0: {contains: {}}, _1: "<pattern>"}}}]}`.
  - `destination` is a space uuid (`space._0.space._0`) or `mostRecent`.
  - No profile is stored in a rule. Only `contains` was seen; other match kinds are unconfirmed.
- **Themes**: `sidebar.containers[i].spaces[j].customInfo.windowTheme`.
  - It holds `semanticColorPalette` (dark and light), `primaryColorPalette`, and a `background` of kind `single`: one blended color with grain `noiseFactor` and `intensityFactor`.
  - Colors are `{red, green, blue, alpha}` floats from 0 to 1, in `extendedSRGB`.
  - Gradient backgrounds were not seen. Some spaces have no `windowTheme`.
- **Split views**: an item with `data.splitView`.
  - Fields: `itemWidthFactors` (an alternating list of child uuid and width), `layoutOrientation` (`horizontal` seen), `focusItemID`.
  - Children are in `childrenIds`. A 4-pane case had no `layoutOrientation`.
- **Space to profile**: `space.profile` is `{default: true}` or an id. `StorableProfiles.json` (not read) likely maps ids to names.
- **Format**: Swift Codable enums (`{case: {_0: ...}}`), Apple reference-date timestamps, `version: 1` markers. Read the unsuffixed files, not the dated backups.

Consequence for A: themes map to Vivarc's per-space tint and grain (one color plus a grain amount). Split views can keep their URLs and orientation. ATC rules map to space-routing rules, which only have a target once B lands.

## Spec (literals)

For the first candidates, to fill once picked.

- **C** `cleanUrl`:
  - `https://a.com/p?utm_source=x&id=7&fbclid=y#h` gives `https://a.com/p?id=7#h`.
  - `https://a.com/p?id=7` is unchanged.
  - `https://a.com/?gclid=1` gives `https://a.com/`.
  - Stripped parameters: `utm_*`, `fbclid`, `gclid`, `dclid`, `msclkid`, `mc_cid`, `mc_eid`, `igshid`, `ref_src`. The list is to confirm.
  - The quick action must not push "Copy Current URL" out of the first 3 matches.
- **H** `tidy(tabs)`:
  - Three loose tabs on one domain form one stack.
  - A domain with a single tab stays loose.
  - Pinned, favorite and already stacked tabs are untouched.
  - `www.` is ignored when comparing domains.
- **A**: an Arc space with a split view of two URLs produces a subfolder holding those two links, not two loose links. A space with a theme produces a theme seed entry under its space name.

## Test plan

- C, H: node tests on the pure functions, with `tests/jsrun.py` and the command bar harness (`node --test tests/command_bar_tab.test.cjs`).
- A: `python3 -m unittest discover -s tests -p test_arc_import*.py`, with fixtures of Arc's `StorableSidebar.json` holding a split view and a theme.
- F: unit tests on the store limits (count cap, retention), then manual restore in a throwaway profile.
- Run every suite before committing: `python3 -m unittest discover -s tests` and `node --test tests/*.test.cjs`.

## Open questions

1. A: still open: gradient themes, match kinds other than `contains`, and the contents of `StorableProfiles.json`.
2. A, one-step import design: settled and shipped in #250 (see Status).
3. F: merged (#248).
4. A3 is built with B.
5. B: decided (see "B and A3"). Not covered: Windows (unmeasured), a tab with no URL at creation.

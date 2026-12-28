# Landscape analysis: what to bring to Vivarc

Status: decided on 2026-12-28. PR 1 is ready for `/feature`. No code written.

## Question

Which parts of today's Arc-like browsers make Vivarc better, and can a Vivaldi mod do them?

Requested:

- Sidebar: drag to move, pin or split; tab groups (hover box, active tab kept when collapsed); Sleep Tab / Unload; animated sidebar hide with a setting; address field that expands on click.
- Settings: a more ergonomic and stylish window.
- Command bar: dictation.
- Anything else worth taking.

Sources: a reference browser filmed and captured, its public source read for exact values, and spikes in a throwaway Vivaldi 8.3 profile. It is a native app (Rust, GPUI), so nothing can be copied from a DOM. Its own files are Apache 2.0; the shipped app is GPL-3.0. We reimplement the behavior in JS and CSS and copy no code, engine part or asset.

## Constraints

Measured in Vivaldi 8.3 (Chromium 156):

| Topic | Result |
|---|---|
| Pointer drag over the page | Pointer capture stops at the `<webview>`. With an overlay over `#webview-container`, moves and the release all arrive. |
| Address field wider than the sidebar | Works in CSS alone. The field floats over the page and Vivaldi's own suggestions follow its width (560 px tested). |
| Sidebar hide | Vivaldi jumps to the final layout about 15 ms after the pref changes and keeps `#vm-panel` and the `<webview>` nodes. Animating `#webview-container` with `transform` from the old position works both ways. While hiding, the bar needs a counter-transform to stay in place. |
| Sidebar slide, two flaws seen | The start page is translucent, so the sidebar shows through it. While showing, a strip on the right is empty because the page is already narrower. |
| Sleep | `chrome.tabs.discard` works on background tabs and keeps index and `vivExtData`, but the tab gets a **new id** (`onReplaced`). On the active tab it reloads at once. |
| Dictation, cloud | `webkitSpeechRecognition` fails with `network`. |
| Dictation, on device | Installs (about 220 MB in the profile), starts, detects speech, returned **no text** on synthetic audio. Not tested with a real microphone. |
| Dictation, native | A button that sends macOS's native `startDictation:`. A mod cannot send it. |

From the repo:

- Rows are keyed and reused while their sig is unchanged (`src/js/09-keyed.js`). Whatever a row shows must be in the sig. Renders are held during a drag.
- Today's drag is native HTML5 (`wireDrag`, `wireDrop`, `showPageDrop` in `src/js/10-sidebar.js`) with insertion lines. It only accepts drops from its own window. It also exposes the URL as text to other apps.
- A Vivarc "stack" is a Vivaldi tab stack. Chrome tab groups do not map to it.
- With `vm-url-bar`, the focused address field is deliberately held at the sidebar's width in `vivarc.css`. PR 3 reverses that choice.
- Tint, glass, density, corners and Motion settings must keep working. Reduce Motion removes movement.
- No new dependency, no build step, no change to the installer or to `patch_preferences`.

## Options

### Drag engine

| | A. Pointer events (recommended) | B. Keep HTML5 drag |
|---|---|---|
| Ghost that changes shape (row, tile, split half, page card) | Yes | No, the browser freezes the drag image at the start |
| Sliding gap instead of a line | Yes | Yes |
| Landing animation | Yes | No, the system image vanishes |
| Dragging a URL out to another app | Lost | Kept |
| Cost | Rewrite of about 150 lines plus four call sites | Smaller |
| Risk | Escape, lost capture, auto-hidden sidebar and autoscroll are ours to handle | Low |

### Dictation

- **A. Leave it out, use the system's dictation (recommended).** Check that the macOS dictation key and Windows Win+H type into the command bar, fix what blocks them, and mention it in the guide. No download, no microphone permission.
- B. Microphone button with on-device recognition. Needs a real microphone test first. Costs about 220 MB per profile.
- C. Drop it.

### Settings

- **A. Window with a navigation column, search and grouped cards (recommended).** Same `SCHEMA`, new view in `45-settings.js`.
- B. Restyle the current single card. Cheaper, keeps the long scroll.

### Expanded address field

- **A. Grow the sidebar's field over the page (recommended).** CSS only, keeps Vivaldi's suggestions.
- B. Send clicks to the command bar. `commandBarAddress` already does this for Cmd+L, and stays as is.

## Recommendation

Small visible wins first, drag once the stack layout is settled. One PR per line:

| PR | Scope | Size |
|---|---|---|
| 1 | Stacks: hover box, collapse keeps the active tab, richer menu | M |
| 2 | Sleep Tab, Sleep Other Tabs, Sleep Tabs, Unload | S |
| 3 | Expanding address field | S |
| 4 | Sidebar slide with its setting | S/M |
| 5 | Drag engine: move, pin, favorites, folders, stacks | L |
| 6 | Drag to split: tab on tab and page preview | M |
| 7 | Settings window, system dictation check | M/L |
| 8 | Close Duplicate Tabs | S |
| 9 | Active tab pill | S |
| 10 | Collapsed stack preview (needs PR 1) | M |
| 11 | Double-click resets a favorite | S |

Dictation (option A) goes with PR 7, as a check and a guide line.

Extras worth taking, not in the list above:

- Close Duplicate Tabs, in the command bar and the tab menu.
- A pill that points to the active tab when it is scrolled out of view.
- Hover a collapsed stack to see and search its tabs.
- Double-click a favorite to return to its saved URL.

Left out: Clear on the divider, Duplicate Tab and closing inactive tabs (Vivarc has them), calculator and !bangs (not a sidebar or motion gain), profile-style folders.

## Decision

Taken by the maintainer on 2026-12-28:

- Drag engine: pointer events. Dragging a tab's URL out to another app goes away; say so in the changelog.
- Dictation: the system's own. No microphone button.
- Extras: all four, as PRs 8 to 11.
- Order: small wins first, PR 1 to PR 11.
- Settings window (navigation, search, cards) and expanded address field (CSS): the recommended options.

## Spec

Values are the reference browser's unless marked "Vivarc". Reduced motion: no movement, fades stay. Motion off: no animation.

### PR 1: stacks

- At rest: no box. Pointer anywhere over the stack: one box covers header and members. Fill `--vm-text` at 10% on dark, 5% on light; border 0.5 px at 10%; radius of a row. Fade 100 ms, `cubic-bezier(.25,.46,.45,.94)`, both ways.
- The header has no hover fill of its own. A hovered member keeps its own lighter fill and close button.
- Members: 16 px left indent, 3 px right, 2.5 px bottom.
- Hovering the header shows a close button for the stack.
- Fold and unfold: 150 ms, `cubic-bezier(.33,1,.68,1)`, reversible midway.
- Collapsed stack holding the active tab: that row stays, full height and opacity. The others shrink and fade. This replaces today's auto-open (`autoOpens`).
- A tab activated while its stack is collapsed is added to the shown rows and stays, also after you switch to a tab outside the stack (maintainer's choice).
- Clicking the header of a collapsed stack that shows extra tabs first hides the extras. The next click expands.
- Header glyph: open, closed, and "ajar" when collapsed with a visible tab.
- Menu: New Tab in Stack, Rename, Copy All Links, Sleep Tabs (PR 2), Ungroup Stack, Close Stack. Rename goes through `tabsPrivate.setGroupProperties` (checked: a write through `vivExtData` is dropped).

### PR 2: sleep

- "Sleep Tab" in a tab's menu. Absent for the active tab, a tab visible in a split, and a tab already asleep.
- "Sleep Other Tabs", "Sleep Tabs" on a stack, "Sleep N Tabs" on a selection. Hidden when nothing can sleep.
- "Unload" on a pin or favorite with an open background tab.
- Never sleeps a tab that is audible. A bulk action skips it and sleeps the rest.
- Sleeping rows keep the current `discarded` look (opacity 0.6).
- The new id is carried over wherever an id is kept: selection, shown rows of a collapsed stack, `13-back.js` (already done).

### PR 3: address field

- On focus: width `max(350px, field width + 137px)`, never past the window minus 16 px. Anchored at the field's top left, over the page.
- Opens in 140 ms, closes in 100 ms. The full URL is selected.
- Same behavior with the URL bar setting on or off. In a right-hand sidebar it grows to the left.

### PR 4: sidebar slide

- New setting, section Sidebar: key `sidebarSlide`, label "Slide the sidebar", default on.
- The sidebar holds still, the page slides over it. Critically damped spring, response 0.215 s: 43% at 50 ms, 79% at 100 ms, 98% at 200 ms. Pressing the shortcut midway reverses from the current position.
- The page gets an opaque background during the slide, and the empty strip on the right while showing must be covered.
- Works for a sidebar on the right. Peeking an auto-hidden sidebar keeps Vivaldi's animation.

### PR 5: drag engine

- Lift after more than 10 px. The ghost is the row at opacity 0.9, 0.5 px border, shadow `0 4px 10px` black 45% (18% on light), held where it was grabbed. Several tabs: accent count badge.
- The source slot closes while an equal gap opens at the target. Neighbours slide. No insertion line.
- Gap and landing: 94 ms. Shape change: 135 ms. Both use `linear(0,.208,.505,.721,.852,.924,.962,.982,.991,.996,1)`.
- Target slot: first row whose centre is below the pointer. More than 40 px outside the sidebar clears it.
- Autoscroll: 28 px at each edge, `ceil(depth / 4)` px per 60 Hz frame, at most 7.
- Over favorites the ghost becomes a tile and the grid makes room. Empty grid: a 47 px slot opens with a 1.5 px dashed border and a pin icon.
- Folders and stacks: the middle third of the header drops into it.
- Drop: the ghost flies to the slot, the real row appears on landing, 600 ms safety timeout. Escape, lost capture or window blur: everything returns and nothing is written.
- Every drop that works today still works: move, pin, unpin, favorite, folder, and order inside each.

### PR 6: drag to split

- Tab on tab: resting in the middle half of a row for 250 ms, within 4 px, arms a stack. Holding to 900 ms arms a split.
- Page edges: bands of 25% of the length, between 48 and 180 px, with 16 px of slack for the side already held.
- Preview: half pane inset 6 px, radius 16, fill `rgba(18,20,28,.58)`, 1.5 px white border at 90%, label "Add left split" when it fits.
- Over the page but off a target, the ghost becomes a 209 x 110 card in 60 ms.
- `splitDropPlan` keeps deciding what is allowed.

### PR 7: settings window

- 900 x 660, at least 720 x 480, never past the window.
- Left column 208 px: search on top (`/` focuses it), then panes in 32 px rows with a 20 px coloured icon. Panes (Vivarc): Appearance, Sidebar, Tabs, Link preview, General, About.
- Content: centred pane title, bold section headers, grouped cards with a hairline border and radius 12. Rows at least 40 px: label, grey hint, control on the right.
- Density and Corners become picture cards with a 2 px accent ring on the chosen one. Other choices become segmented controls. Switches 32 x 18, sliding 150 ms.
- Search replaces the panes with results ("Pane › Section"). Enter opens the pane, scrolls to the row and flashes it for 1.7 s. Escape clears, then closes.
- `SCHEMA` stays the single source. Keys, defaults and saved values do not change, so there is no migration.

- Dictation: the macOS dictation key and Windows Win+H type into the command bar's input, and results update as with typed text. One line in the guide. If the system cannot type there, report it instead of adding a workaround.

### PR 8: Close Duplicate Tabs

- In the command bar and the tab menu. Works on the current space.
- Duplicates have exactly the same URL. Keeps the active tab, else the most recently used one.
- Never closes a tab bound to a pin or favorite, or a tab playing sound. Hidden from the tab menu when there is nothing to close.

### PR 9: active tab pill

- Shown when the active tab's row is entirely outside the scrolled area, at the top or bottom edge on its side, with an arrow, the favicon and the title.
- Click scrolls the row into view. Fades in 100 ms.

### PR 10: collapsed stack preview

- Opens after 800 ms on a collapsed stack's header, beside the sidebar, 264 px wide.
- "Search Tabs" field, 44 px rows, seven visible then scroll, most recently used first.
- Arrows and Enter pick a tab, Escape closes. Never opens during a drag.

### PR 11: double-click resets a favorite

- Double-click on a favorite whose tab left its saved URL loads that URL in the same tab. On the saved URL: nothing. A single click is not delayed.

## Test plan

Failing test first, in `tests/`, with node through `jsrun.py`. Pure logic goes in small functions, as `keyed`, `stacks` and `splitDropPlan` do today.

| PR | Unit tests | By hand in a throwaway profile |
|---|---|---|
| 1 | Shown rows of a collapsed stack: active tab, tab activated later, active tab leaving, header click. The fold state is painted in place, so the stack sig leaves it out. | Hover, fold midway, rename kept after a restart |
| 2 | Which tabs can sleep: active, split, audible, asleep, mixed selection | Pin still bound after its tab id changes |
| 3 | None, CSS only | URL bar on and off, narrow window, right sidebar, tinted and glass sidebar |
| 4 | Setting default and class | Midway reversal, start page, split view, right sidebar, Reduce Motion |
| 5 | Slot from pointer y, folder and stack zones, autoscroll step, final index both ways | Every drop listed above, Escape, auto-hidden sidebar, second window |
| 6 | Hold stages, page bands with slack | Two, three and four pane splits |
| 7 | Every `SCHEMA` key belongs to a pane, search results, hidden rows never listed | Keyboard only, small window, every density and corner, dictation into the command bar |
| 8 | Which tab is kept, pins and audible tabs spared, other spaces untouched | Undo with Reopen Closed Tab |
| 9 | Above, below or in view | Density, folded folders |
| 10 | Order and search | Keyboard, sidebar on the right, auto-hidden sidebar |
| 11 | When a reset applies | Favorite with no open tab |

Each PR: all tests, then `./vivarc.py apply`. macOS measured only: PRs 3 to 6 need a check on Windows.

## Open questions

None. Details left to a PR's own spike are marked in its spec: the stack rename write (PR 1) and the two slide flaws (PR 4).

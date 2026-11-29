# Guide page redesign and settings entry

## Question

Make the Vivarc Guide (the page opened after first install) as polished as ardia.dev, with its own visual identity rather than a copy. Make it openable from the Vivarc settings overlay.

- Input: `src/start/index.html` (one self-contained file, 166 lines), copied by `sync_guide()` to `~/.vivarc/start/index.html` and opened as a `file://` URI (`config.startUrl`).
- Outcome: a redesigned page at the same path with the same facts, plus a "Vivarc Guide" button in the settings overlay that closes the overlay and opens the guide in a new tab.

## Constraints

- Today the guide opens from: `replaceWelcome` on a new profile's first run (`src/js/05-bootstrap.js:87-103`), the pinned "Vivarc Guide" bookmark (`src/js/10-sidebar.js:1379`), and the command bar action (`src/js/20-command-bar.js:198-201`). The settings overlay has no entry.
- `sync_guide()` copies only `index.html` (`vivarc.py:573-576`). Extra assets mean changing install and apply code, which is on the escalation list. Uninstall removes all of `~/.vivarc` (`vivarc.py:1131`), so extra files would still be cleaned up.
- No runtime dependencies, no build step. Web fonts or a CDN count as a new dependency (escalate). The page runs offline from disk, with no access to `chrome.*`, so it cannot read the user's Vivarc theme.
- Keys are written as `<kbd>` symbols (`docs/HOW-IT-WORKS.md:81`). The Windows script (`index.html:154-164`) rewrites ⌘ ⌥ ⇧ ⌃ to Ctrl, Alt, Shift, applies `data-win` overrides and swaps the `import-arc` command. It must keep working, and any `<kbd>` built in JS must exist before it runs.
- Tests: `tests/test_install_flow.py:114,143` check only that the file exists and its URL reaches the bundle, so an HTML redesign breaks neither. `tests/settings_panel.test.cjs` covers the overlay and is already in CI (`.github/workflows/test.yml:26`).
- `.claude/rules/tdd.md`: the HTML and CSS redesign is exempt from spec-first. The settings button is not.
- ardia.dev, measured from its CSS: warm paper `#f1ece2`, ink `#16130f`, forest `#1e5141`, a time-of-day palette for a sunset that follows scroll position, paint texture and grain images, the custom font Allo with Martian Mono, a fluid type scale up to 7.2rem, 2-3px radii, light only. Our design must not look like this.

## Options

### Visual direction

- **A. "The guide is the browser".** The page is laid out like a Vivarc window. A left rail (favorite tiles, pinned rows, space dots) is the table of contents and follows scroll. Dark first (`#121214` / `#1b1b1f` / `#f2f2f5`), light `#f4f3f1` / `#ffffff` / `#1a1a1e`. The accent comes from the theme presets in `src/js/40-theme.js` (Rose, Amber, Mint, Sky...), and a swatch row re-tints the page live. System grotesk at weight 800 with tracking -0.035em, sizes up to about 5.5rem, monospace labels. Tinted mesh gradient plus SVG grain, glass cards with the mod's 14px radius. In the hero, a mock command bar plays a scripted sequence (`yt`, Tab, a query; `pin`; `settings`).
- **B. "Keycaps".** A keyboard poster: graphite `#0e0f11`, keys `#1c1e22`, green signal `oklch(0.86 0.19 145)`. Monospace display type, large 3D keycaps open each section, the shortcut table is drawn as a lit keyboard.
- **C. "Blueprint".** A technical drawing of the window: navy `#0b1626`, cyan lines, orange callouts, grid paper, one annotated SVG schematic, lines that draw themselves on scroll.

### Asset delivery

- **(a)** Single `index.html`, system fonts, texture made with CSS and inline SVG. No escalation, works offline, diffable, about 25-40 KB. Cost: headings use SF Pro on macOS and Segoe UI on Windows, so the identity comes from layout, color and motion.
- **(b)** Single file with an embedded base64 woff2 subset. One display font on every OS. Cost: a new dependency (escalation), an OFL license to check and ship, about 20-45 KB per weight, an opaque blob in a hand-edited file.
- **(c)** A multi-file `start/` folder copied whole by `sync_guide`. Cleanest for fonts and images. Cost: changes install and apply code (escalation), stale files to handle, a new install test.

### Settings entry

- A footer button, class `vm-set-guide`, labeled "Vivarc Guide", placed after the version button (`src/js/45-settings.js:105-109` is the pattern to copy).
- Optional: "Vivarc Guide" in the sidebar panel context menu after "Vivarc Settings…" (`src/js/10-sidebar.js:1503`). That menu has no test harness.
- Rejected: a row in the settings schema. Schema rows are saved settings, not actions.

## Recommendation

Direction A with delivery (a), in two PRs: `feat(settings)` first (spec-first), then `feat(guide)`, each with a CHANGELOG line. A teaches the product by looking like it, reuses the mod's own tokens and presets, and is the furthest from ardia: dark glass and saturated color against paper and paint, 14px radii against 2-3px. Nothing on this path is on the escalation list.

Risk: this is the first page a new user sees. It must load instantly and meet AA contrast for every tint, in both color schemes.

## Decision

_Pending: see open questions._

## Spec

### Settings entry

- `window.__vm.settingsPanel.guideLink(startUrl)`:
  - `guideLink("file:///Users/x/.vivarc/start/index.html")` returns `{ label: "Vivarc Guide", url: "file:///Users/x/.vivarc/start/index.html" }`.
  - `guideLink(undefined)` and `guideLink("")` return `null`.
- Overlay footer, when `config.startUrl` is set: a `.vm-set-guide` button with text "Vivarc Guide", after `.vm-set-version`. A click closes the overlay, then calls `chrome.tabs.create({ url: startUrl })`.
- When `startUrl` is missing: no `.vm-set-guide` button.
- CSS: `.vm-set-guide` reuses the `.vm-set-version` rules (`src/css/vivarc.css:882-883`).

### Guide page

- Same path, same single file, no network request, no saved state.
- Every current fact kept. Section order: hero with the command bar demo, sidebar tour, keyboard shortcuts, command bar with its search keywords merged in (today "Search shortcuts" is both a card and a section), coming from Chrome or Arc, footer.
- The footer and the Settings card mention the new way to reopen the guide.
- The demo is decorative: `aria-hidden`, scripted rather than a real filter, no key bindings, no focus trap. The real shortcut table stays in the page.
- All motion runs under `prefers-reduced-motion: no-preference`. Scroll-linked effects sit behind `@supports (animation-timeline: view())`.
- Dark by default, light via `prefers-color-scheme`. Every accent tint meets AA contrast in both.
- Windows script kept: symbol map, `data-win`, `python vivarc.py import-arc`.

## Test plan

- `node --test tests/settings_panel.test.cjs` (extend the existing file, since a new `.cjs` file would not run in CI; its `load()` needs a `startUrl` option):
  - the `guideLink` cases above;
  - overlay with `startUrl`: the button exists, a click gives `created == [{ url: startUrl }]`, `isOpen()` false;
  - overlay without `startUrl`: no button.
- All tests: `python3 -m unittest discover -s tests` and `node --test tests/*.test.cjs`.
- Guide (exempt from spec-first): `./vivarc.py apply`, then check by hand in a throwaway profile: dark and light, reduced motion, every tint, narrow window, keys as they read on Windows (the platform toggle or the Windows CI path).

## Open questions

1. Visual direction: A, B or C?
2. Fonts: system fonts only (a), or is a display font worth the escalation (b or c)?
3. Settings entry: footer button only, or also the sidebar context menu?
4. Command bar demo: play when scrolled into view, or play on click?
5. Tint switcher: is it fine that it previews accent colors without reflecting the user's real space theme?
6. Content: add a test that checks the search keyword list against `SEED` in `20-command-bar.js`? Add Ctrl+Tab and the space and profile shortcuts (in `KEYS`, missing from the table)?

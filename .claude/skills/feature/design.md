# Design guide for UI work

Read this file only when the requirement touches UI files (components, pages, templates, styles). Non-UI work never reads it.

## Detect the mode (step 1)

Do this before the spec is final.

- **Locked**: .claude/rules/design.md exists and starts with the heading `# Design lock` (a design.md rules file without it is not a lock). Follow it and never ask for a direction again. A value the tokens cannot express is still a design change: stop and ask.
- **Mode A, design system in code**: any of `components.json` (shadcn), a `.storybook/` folder, a tokens file (`tokens.css`, `tokens.json`, `*.tokens.json`), a Tailwind theme with custom colors or fonts (`theme.extend` in the Tailwind config, or `@theme` in CSS), or `:root` custom properties for color and type.
- **Mode B**: none of these. Stock Tailwind with an empty theme, or existing UI without tokens, is mode B.

## Figma (reference only)

When the requirement links a Figma frame and the Figma MCP tools are available, read `get_variable_defs` and `get_screenshot`, and `get_design_context` for structure. In mode A and Locked, map every value to an existing token and never add a token from Figma; the design system in code wins on conflict. In mode B a Figma frame is an input to the directions, not a lock. Tools absent: write one line in the report that Figma was not read.

## GREEN rules (step 4)

Applies in mode A, Locked, and the run right after a mode B pick. Before writing GREEN, read the token files, the lock when there is one, and the nearest existing component to copy, then follow this rule: no literal color, font, spacing or radius outside the tokens file (not tokens, so fine as literals: hairline border widths such as 1px or 2px, the CSS keywords transparent, currentColor and inherit, and layout values: fr, minmax() and the lengths inside it, auto, a ch measure for content width, and media query breakpoints, which cannot read custom properties; colors of borders still come from a token). A value the tokens cannot express is a design change: stop and ask (escalation), do not add it.

RED (step 3): tests assert behavior and structure, never CSS values or token use (review checks token use).

## Mode B: propose, then lock

Draft 2 or 3 named directions that differ in kind, not shade. Each gives:

- name and a one-line intent;
- palette: hex values with roles (surface, text, accent, muted) plus states (hover, focus, error, success);
- type pairing: display face and body face. A web font is allowed, and choosing that direction approves the dependency;
- spacing scale and density, radius, motion, tone.

Rules for every direction:

- Commit to one strong idea per direction.
- Avoid the default look: Inter, Roboto or Arial as the display face, purple-to-blue gradients, a centered banner over three identical cards, uniform rounded gray cards, emoji as icons, shadows on everything.
- Build hierarchy from contrast, scale and whitespace.
- Body text meets WCAG AA contrast.
- When the repo has styled UI (at least one CSS rule or style attribute) but no tokens, add the option "extract the current look": formalize the existing style into tokens. An unstyled page gets no such option.

Ask with AskUserQuestion: one question, one option per direction, a preview on each option showing palette and type.

When AskUserQuestion is unavailable or no developer is in the session (headless, background, scheduled): name the directions in the last message, append an entry to .crew/blockers.md, left uncommitted (the date, the skill and step, what blocked, the directions as options and your recommendation), write no UI file, and end the message with two lines: `waiting for design direction`, then "blocked: see .crew/blockers.md".

## The lock

After the pick, write the lock yourself as exempt work ("design lock"), committed as `chore(design): ...`. It writes:

- .claude/rules/design.md with `paths:` frontmatter on the repo's UI globs, then the heading `# Design lock` right after it, then the direction name, the rationale, the token table, and do and do not lists. The lists include: reuse existing tokens; adding one is a design change, ask first.
- The tokens in the stack's own file (the Tailwind theme or `@theme`), else `src/styles/tokens.css`.

Later UI runs are Locked.

## Visual QA (after GREEN, before step 5, whatever the review setting)

It runs with or without a developer in the session, whenever a browser tool or a local Chrome exists:

1. Start the app in the background with the Run command (no Run command: open the file itself).
2. Screenshot each changed screen at desktop (1280 wide) and phone (390 wide) width into the session scratch folder, with the session's browser tool, else with headless Chrome through Bash (`--headless=new --screenshot=<png> --window-size=<w>,<h>`; its window cannot go below 500 wide, so render the phone width inside a 390 wide iframe page kept in the scratch folder). Include the empty state and the longest content.
3. Open every PNG with Read and look at it as a demanding designer would: hierarchy, spacing rhythm, contrast, clipped or overflowing content, long names, phone layout, match with the sketch, the Figma screenshot or the lock. Write down the three worst things.
4. Fix them, commit, take the screenshots again and look once more. Two rounds at most, then stop.
5. Stop the app. Name in the report what is still weak.

The report carries one line: "Visual QA: done (<n> screenshots, <n> rounds)" or "Visual QA: skipped (<reason>)", the reason being no browser, or that the page could not be rendered and why.

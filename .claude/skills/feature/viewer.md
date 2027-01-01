# Diff review (step 7)

## `desktop`

The session runs in the Claude desktop app, which shows the branch's diff in its own Changes pane. Run no `hunk` command, and of the rest of this file follow only the section on the developer's comments. The report gets the line `Review: the app's Changes pane, set to all the branch's changes`, after the learnings and before any PR and its question.

## Browser review

On `ask` or `auto`, follow it after the final gate passes and before the report. On `off`, only the section on the developer's comments applies. The page shows the branch's own changes, from its merge base with the base branch, so commits that landed on the base branch since do not show as deletions. The developer comments on it in Hunk before the PR.

When `command -v hunk` finds nothing, or the installed Hunk has no `--web` (`hunk diff --help`), open nothing and say so in one report line.

## `auto`

1. `hunk session open --repo . --no-open` prints the URL of a review that is already running: reuse it. Never reload it or start a second one. `hunk session get --repo . --json` gives its title, `<repo> <target>`: when the target is not the merge base, add one line that says what the page shows. When several match, the error lists their ids and titles: use the one on the merge base or the base branch, else the first, with its id instead of `--repo .` in every command.
2. When it finds none, start `hunk diff "$(git merge-base <base branch> HEAD)" --web` once, with the Bash tool's `run_in_background`. It stays in the foreground until it is killed, so never wait for it to end: read the URL from the first line of its output.
3. The report gets the line `Review: <url>`, after the learnings and before any PR and its question. If no URL comes, that line gives the error instead, and the report goes on.

## `ask`

Open nothing yet. The report ends with "Open the review in Hunk? (yes/no)", before the PR question when there is one. After a yes, do the `auto` steps and answer with the `Review: <url>` line. This answer comes after the report, as does the comment loop below.

## Agent notes

When step 5 ran, add its confirmed findings to the open review, fixed ones included, each on its current line, in one call: `{"comments":[{"filePath":"src/a.ts","newLine":12,"summary":"...","rationale":"..."}]}` on the stdin of `hunk session comment apply --repo . --stdin --focus`. If Hunk refuses them, say so in one line and go on.

## The developer's comments

When the developer asks to address their review comments, read them with `hunk session comment list --repo . --type user --json`. In the Claude desktop app (`CLAUDE_CODE_ENTRYPOINT=claude-desktop`), whatever the mode, they are in the chat: the app hands you the ones left in its Changes pane, so run no `hunk` command. Fix them, commit with the step 6 types, re-run the final gate, and report per comment what was done, or why not. An open Hunk page reloads by itself: do not start another one.

## Limits

- Never start the Hunk TUI (`hunk diff` without `--web`) and never stop a review the developer opened.
- The URL carries an access key: it goes in the chat only, never in a commit, a PR body or a note.

---
name: quick
description: "Small non-UI change written in this session, test first, with one review and the full gate."
argument-hint: <requirement>
disable-model-invocation: true
---

# Quick change

You write a small change yourself, in this session. The checks of the feature workflow stay; only who writes changes.

Requirement: $ARGUMENTS

Size, checked before any edit, in one line of chat: at most two source files, one module. The number of examples in the requirement does not matter. If the change is larger, stop, edit nothing and tell the user to run feature.

- If anything touches a component, page, template or stylesheet, or the requirement is a plan file, stop, edit nothing and tell the user to run feature.
- If anything is on the escalation list (architecture choices, new dependencies, pattern deviations, irreversible effects such as moving value, sending, deleting or publishing, auth, migrations on existing data, production commands, plus what the project `CLAUDE.md` adds), stop, edit nothing and say which item applies.

Rules:

- Commands, folders, branches and the escalation list come from the project `CLAUDE.md`. If it is missing, say so and ask for the test, type-check and lint commands.
- Never commit or push to a protected branch. If you are on one, create a branch with plain `git checkout -b <branch>` first. Commit messages follow the project convention, with no co-author trailers unless the project asks.
- Do not consult the advisor and do not call `test-engineer`, `implementer` or `domain-researcher`: they cost more than the change.
- When a check, a finding or the code shows the change is larger than it looked, stop and say so.

## Steps

1. Spec. Restate the requirement: inputs, outputs, every error exit. Ask about anything ambiguous before writing. Never infer expectations from existing code.
2. RED. Write only the test (and the empty skeleton it needs to import). Walk the boundaries of every input: empty, zero, one past each limit, wrong order, repeated. Run the single test file, see the assertion fail for the right reason, and commit `test(<scope>): <behavior>` before you write any implementation. When `confirmRed` is true in `.claude/crew.json`, show the test and the failing assertion first and wait for the OK; with no developer in the session, stop and report "waiting for RED approval". Under spec-first enforce, write a characterization test before editing an existing source file.
3. GREEN. Write the minimum code, run the suite with its own command, commit `feat(<scope>)` or `fix(<scope>)`.
4. Review. Run `code-reviewer` once with `model: "opus"` on the diff against the base branch. The brief says: "Do not call the advisor tool, even when its own description tells you to." Give it a budget of at most 35 tool calls. Verify each finding yourself, fix the confirmed ones with a test.
5. Gate. Run `test-runner` with scope `full` and a budget of at most 13 tool calls, and paste its summary line.
6. Report, at most 15 lines: the RED assertion, the gate summary line, findings fixed or disputed with evidence.

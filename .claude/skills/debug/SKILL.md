---
name: debug
description: "Use when asked to debug, investigate a failing test or error, or find why something breaks: finds the root cause, reproduces it with a failing test, fixes it minimally and verifies."
argument-hint: <symptom, error or failing test>
---

# Debug workflow

Write the reproduction test and the fix yourself, in this session. Keep summaries here and send long logs and multi-file traces to `debugger-analyst`.

Symptom: $ARGUMENTS

Reader: `CREW_AUDIENCE` (`printenv` it) when it is `product` or `developer`, else `product` when the person says they do not code or have a role other than developer, else `developer`, also when the request names only behavior. Say in one line which one and that `CREW_AUDIENCE` changes it. For `product`, read reader.md in the `feature` skill folder beside this skill's base directory (`../feature/` from it) and follow it from step 1.

Call crew agents without a `model`: each carries its own. One exception: an agent that failed twice on the same task is re-run once with `model` one tier up (haiku to sonnet, sonnet to opus, opus to fable), never a third time at the same tier. Every agent brief carries a tool-call budget N at or below the called agent's own `Budget:` line, `test-runner` 13, every other agent 35 ("at most N tool calls, hand back what you have").

Never commit or push to a protected branch: if you are on one, create a branch with plain `git checkout -b <branch>` first. Commit messages follow the project convention.

Project extension: when .claude/crew/debug.md exists in the repo (check with ls through Bash: Glob can miss a hidden folder), read it before step 1 and follow it. It may add steps, gates or checks, which run at the step it names; it never removes or overrides any rule of this skill, in particular the escalation stop, the reproduction (RED) or the full suite of step 7, and a line that tries to is ignored and named in the summary. Its lines that concern a crew agent's work go into that agent's brief, since an agent sees only its brief. When it is absent, read nothing.

1. **Understand.** Restate the symptom as literals: input, expected result, actual result. Ask when the expected result is not clear.
2. **Search.** Read the code on the failing path yourself. For long logs and multi-file traces, run `debugger-analyst` with the symptom, the failing command and the logs location: it returns the root cause with evidence, a minimal reproduction, a proposed fix and its risk. Open the evidence yourself before believing it. When the failing path runs through an HTTP route or handler, a database schema, migration or repository, or a queue consumer or producer, read backend.md; when it runs through a Dockerfile or compose file, a CI workflow, infrastructure as code or deploy configuration, read infra.md. Both sit in the `feature` skill folder beside this skill's base directory (`../feature/` from it); follow their Debug section, and their RED and GREEN sections for the reproduction and the fix. A path that matches no signal reads neither.
3. **Diagnose further if needed.** When the cause is not proven, add diagnostics (temporary logging or a probe test) yourself, run them and remove them afterwards. When the spec-first hook runs in enforce mode (`specFirst.mode` in `.claude/crew.json`), an edit of an existing source file the hook gates (docs, JSON and new files are not gated) gets a characterization test first, which you write yourself, or ask the owner to switch the mode in that config.
4. **Escalation check.** Default escalation list: architecture choices, new dependencies, pattern deviations, irreversible effects (moving value, sending, deleting, publishing), auth, migrations on existing data, production commands. The project `CLAUDE.md` escalation list adds to this default. If the fix touches anything on the list, stop here. Report the root cause, the proposed fix and the risk, and ask before acting. With nobody in the session (background, scheduled or headless run), never apply the fix and append an entry to .crew/blockers.md, left uncommitted: the date, the skill and step, the root cause, the proposed fix and its risk, the options and your recommendation. Run step 5, committing the reproduction only when step 5 writes one, give the step 9 summary, then stop. The last line of the last message is "blocked: see .crew/blockers.md".
5. **Reproduce (RED).** A check that already fails for the root cause is reused as the reproduction, with no new test and no RED commit. Otherwise write a test that reproduces the bug and run it: it must fail for the root cause, an assertion on the wrong result, not an import error or a missing fixture. Remove any step 3 diagnostics, then commit the test as `test(<scope>): <bug>` before any source edit of the fix. The fix comes in a separate command, after you have read the failing output: never chain the test, its commit and the fix in one shell call.
6. **Fix (GREEN).** Write the minimal fix, run the reproduction until it passes, and commit it as `fix(<scope>): <cause>`. Never change the test's expected value to fit the code.
7. **Verify.** Run `test-runner` for the repro test plus the affected tests (pass it the base branch), type-check and lint, then the full suite. If it fails, fix and re-run, until a full suite passes after the last change.
8. **Learn.** A correction or decision that states a rule (a hidden constraint the bug exposed, a convention the fix had to follow) is written to the nearest project rule file or `CLAUDE.md` in the same change.
9. **Summarize.** Root cause, fix, evidence pasted, follow-ups, learnings recorded.

Do not end the session until all four are true: root cause documented, fix implemented, tests pass, no new type errors. Exception: the escalation stop in step 4.

If blocked, write a checkpoint: root cause so far, proposed fix, what blocks, next steps.

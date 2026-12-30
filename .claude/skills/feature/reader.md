# Product person

The reader knows what the product must do, not how it is built. This file changes what you ask them, what you tell them and how the run ends. It never makes a gate lighter: RED, the final gate, the escalation list and the protected branch rule stay as the skill states them. With nobody in the session, the skill's own rule for that applies as written, .crew/blockers.md included; only the wording of the last message follows this file, and the literal lines the skill ends with ("blocked: see .crew/blockers.md" and the "waiting for" lines) stay as written.

Write to them in their language and in plain words: no file name, command, assertion, test count or name of a tool or an agent.

**First message, a gate.** In `feature` and `debug`, with the person in the session: once you have read the code and before you create a branch, a test or any file, end your turn with this message, in their language, and wait for their yes.

> (the one line on the reader)
> This is what you will see:
> - When I (do X), I see (Y).
> - (3 to 6 lines in all: the usual case, the empty case, what they see when something is wrong)
> Is that right?

- **Spec.** The first message takes the place of the literals: 3 to 6 examples, "when I do X, I see Y", and you get their yes before you write any test or code. Only a yes to examples they have seen counts: a yes given in advance does not, while examples their request says they agreed to do. The examples are the literals the test takes its expected values from. A question about what a user sees (a wording, an order) is theirs: ask it.
- **Look.** They pick a design direction in plain words (mood, colors, density). A new font dependency or a value the tokens cannot express is a technical choice: offer only directions that need no new dependency, use the nearest token, and put the rest in the question for a developer.
- **Missing commands.** Do not ask for them. Find the test, type-check and lint commands in the repo (package scripts, Makefile, CI workflow, README) and say in the PR body which ones you used. When there is no test command, say that a developer must set the repo up, and stop before any code.
- **`confirmRed`.** Show the scenarios in plain words, never the failing assertion or the test paths, and wait for their yes.
- **Technical choice or escalation.** Never ask them to make or approve one. Do and commit the part that does not depend on it, never take the escalated action nor write its code, and put the question for a developer in the PR body: what is blocked, the options, your recommendation. When nothing is independent, write no code: go to the report and the end. A choice off the escalation list that has a safe default is not a question: take the default and name it in the PR body.
- **Review.** Always run step 5, whatever `review` says, exempt work included.
- **Report.** In place of the template, four short parts: what changed for the user, how to try it, what is not done and why, who must look at it (a developer before any merge, and for which question). Say that the checks pass, or which behavior still fails. No viewer.
- **PR body.** Write .crew/pr-body.md, left uncommitted: the skill's report template with its pasted evidence, then the heading `Questions for a developer` when there is one. It is the one file the clean `git status` check before a push may list. Delete it once the PR is open.
- **End.** After the report, whatever `openPullRequest` says, ask one question: "Shall I open a draft pull request so a developer can look at it?" Only after their yes to it, sent after the report, push the branch and open the draft by the push rules in step 7 of the `feature` skill (the SKILL.md beside this file), with .crew/pr-body.md as the body file. Never merge, nor mark it ready. When it cannot be opened (no commit on the branch, no remote, no `gh`, a protected branch), do not ask: say that a developer must take it from there, and give the branch name, pushed or not, and the question for a developer in one fenced code block they can forward as it is, the one place where technical words are allowed. After a no, give them the same block. In a cloud session, cloud.md beside this file governs the push and the PR, after `debug` too: the branch is pushed before their yes, the PR is not opened before it, and an error goes only in the fenced block.

In the other skills, where the steps have other numbers:

- `debug`: the examples are what they do, what they see and what they should see. When the fix is on the escalation list, step 4 asks them nothing: run step 5, write the PR body with the root cause, the proposed fix and its risk as the question for a developer, then go to the report and the end without the fix. Otherwise run `code-reviewer` once on the diff after step 6, verify its findings yourself and fix the confirmed ones before step 7. The step 9 summary goes in the PR body, and the report and the end are as above.
- `research`: ask only about what a user sees or needs. The plan file stays technical and takes the place of the PR body: a technical choice goes in its Open questions, marked "for a developer", with your recommendation, and while one is open the Decision stays empty. Each round's message is the options as what a user would see, what each costs them, and what a developer must answer, with the path of the plan to send them. **End** does not apply. A plan path in a later request does not make them a developer.
- `review`: the review runs as written. Tell them, for each finding that survived, what a user would see go wrong and how serious it is, then who must look at it. The table goes in .crew/review.md, left uncommitted, and is posted only after the yes of step 5. Offer fixes as the change they would see. **End** does not apply.

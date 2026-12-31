# Pull request: state, merge risk, review notes

Read at step 7, when a PR will be offered. Settle the three parts below before the report. Its PR entry then gives the state and its reason, the merge risk, the title and body, each review note (`path:line` and its lead) and, last, the question "Open the PR ready for review? (yes/no)" or "Open the draft PR? (yes/no)". The one OK covers the PR, its labels and its notes. Human review is the bottleneck: tell the reviewer where to look, and how far the rest can be trusted.

## State

Open it ready for review, unless one of these holds. Then it is a draft, and the report and the PR body name the reason:

- a question to the developer is still open and its answer could change the diff;
- a critical or high finding is deferred or disputed, or the merge risk is 4 or 5;
- the final gate has a failure that is not on the base branch, or could not run;
- part of the requirement is not done, or not checked although you could check it, or another PR must merge first;
- the reader is a product person (reader.md);
- the project `CLAUDE.md` or the developer asks for drafts.

What only a person can confirm (a real answer of an external service, production data) is not a draft reason: the reviewer weighs it in the level and names it. Nor is a sensitive change, which has its own label. A person is only told about a PR that is ready.

## Merge risk

A level from 1 (minimal) to 5 (critical) that says whether a person has to look before the merge. It comes from a reviewer that did not write the change, on every PR, whatever the review rule of step 2 says: an author's own rating is too kind.

Once the work is committed and the final gate has run, call `code-reviewer` once, with `effort: "medium"` and a budget of 15 tool calls, up to 35 for a large diff. Its brief holds only:

- the full path of risk.md in this skill's base directory, as the file to read first and follow;
- the diff command against the base branch, and the head commit;
- the requirement as literals, and the choices the developer settled, in their words;
- each finding still open, as the reviewer wrote it, with the evidence when you dispute it;
- the result of the final gate when it did not pass or could not run, what you could not check, and why;
- the escalation list and where the project's merge policy is, when it has one.

Never your own opinion of the risk, a level you expect, or how the run went. Then:

1. **Fixable points.** Verify each one, as in step 5. Fix or check what is confirmed, commit it, run the final gate again, then rate once more, with a new call. Two ratings at most for one version of the change: what is still open after the second goes in the body.
2. **The level stands.** You never change the level or the sensitive answer. When you think one is wrong, say why in the report, beside it.
3. **Not read.** A diff read in part has no level. When the reviewer names files it did not read, have those rated by a second call and keep the higher level; when some are still unread, there is no rating.
4. **No rating.** When the reviewer cannot be called or gives no level, write "Merge risk: not rated" and why, in the report and the body, set no label, and never rate it yourself.

An unfixed security hole never goes in this block: write "a review finding is still open" in place of the summary, of its line to confirm and of what is sensitive, and post no note on its lines. The report tells the developer the rest.

The PR body carries this block after its summary, and the report carries its first two lines:

```markdown
## Merge risk
**Merge risk: <level>/5 (<name>)** at `<short sha>`, 1 is the lowest, rated by a reviewer that did not write the change
<the Summary>
- Confirm before merging: <one line per Confirm point>
- Sensitive: <what, with its path; no line when the answer is no>
<!-- crew-merge-risk {"rules":<version>,"level":<level>,"sensitive":<true or false>,"sha":"<full sha>"} -->
```

`<version>` is the "Rules version" of risk.md. Keep the comment line, the record, exactly in this form: it is how a level is later compared with what happened to the PR. A level counts only while the `sha` of its record is the head of the PR. Each point to confirm has a review note on its lines. These notes do not count in the limit below, and a point outside the diff stays in the body only.

The level informs a person. Never merge, approve or turn on auto-merge, whatever the level.

## Review notes

Pick the places where a human's judgment is worth more than the tests and the review: a security or money rule, a choice with a real alternative, a concurrency or ordering constraint, a workaround, code that looks wrong or too complex but is right, an assumption about the product or production. Never describe what the code plainly says, and never fill a quota: at most one note per 100 changed non-test lines, at least 1 allowed, 15 at most. When nothing qualifies, post no review and say so in the report.

Each note sits on the lines it is about and is written in the language the developer uses with you:

- a bold lead that asks or states the point ("**Why the check is inside the lookup.**");
- why it is done this way, and what breaks if someone changes it;
- **Simpler?** the alternative you weighed and why it lost, when there is one;
- the question for the reviewer, when you are not sure.

The review's own text says in one line that the crew wrote these notes and that they are not a review, then, for 4 notes or more, gives the order to read the files in. An unfixed security hole goes in the report only: the PR says only "a review finding is still open", in the draft reason and the merge risk block too. No secret and no personal data either.

## After the PR is open

1. **Labels.** One of `risk: 1` to `risk: 5`, and `sensitive` when the reviewer answered yes. Create a missing one: `gh api repos/<owner>/<repo>/labels -f name="risk: <level>" -f color=<0e8a16, c2e0c6, fbca04, d93f0b or b60205, from 1 to 5>`, with 5319e7 for `sensitive` (an `already_exists` error is fine). Then `gh api repos/<owner>/<repo>/issues/<number>/labels -f "labels[]=risk: <level>"`, with a second `-f "labels[]=sensitive"` when it applies. Remove another risk label if the PR has one, `gh api -X DELETE "repos/<owner>/<repo>/issues/<number>/labels/risk%3A%20<old level>"`, and `sensitive` when the answer is now no.
2. **Notes.** Send all of them as one review: `gh api repos/<owner>/<repo>/pulls/<number>/reviews --input <temp file>`, with `{"commit_id":"<head sha>","event":"COMMENT","body":"...","comments":[{"path":"src/a.ts","start_line":10,"start_side":"RIGHT","line":14,"side":"RIGHT","body":"..."}]}`. For a single line, leave out `start_line` and `start_side`. Every line must be inside a hunk of the PR's diff, else GitHub refuses the whole review: fix the lines and send it again. When it is refused a second time, leave that comment out and send the rest.
3. **URL.** Print one line with the PR's URL. A step that failed does not undo the PR: name it, with its error, beside the URL.

## When the code changes again

A commit made after the report and before the PR opens: settle the state, the risk and the notes again. When the state or the level changed, or the change is now sensitive, the earlier OK is void: show the new PR entry and ask again.

A push to the open PR makes the level stale, whoever or whatever skill makes it. In this order: commit, run the final gate again, remove the risk label, then push. Then have the new version rated by a new call and settle the state again:

- **Block.** Rewrite it for the new sha and add its record line under the earlier ones, which stay (`gh api -X PATCH repos/<owner>/<repo>/pulls/<number> -F body=@<temp file>`, starting from the PR's current body). Then set the labels. Add notes only for new places.
- **State.** When a draft reason now holds, set it back to draft (`gh pr ready <number> --undo`) and say why in the body and to the developer. When the draft reason is gone, say so and ask before `gh pr ready <number>`. When the command is refused, say which button to press.

---
description: Commit, push and open the pull request for the current issue
argument-hint: (optional) note for the PR description
---

Ship the work on the current branch. The Linear issue ID is the branch name (e.g. `TH-42`).

## 1. Check before committing
- `git status` and `git diff` — list what will be committed. Leave out stray files (env files, logs, local config); tell me if you find any.
- Run the checks from the "Ticket workflow" section of CLAUDE.md (lint, tests, build). If one fails, stop and show me the failure instead of committing.

## 2. Commit and push
- Commit message: follow the repo's convention (look at `git log --oneline -15`) and include the issue ID, so Linear links the commit. Several logical commits are fine if the changes are clearly separate.
- `git push -u origin <branch>`

## 3. Pull request
- Open it with `gh pr create`, targeting the base branch from CLAUDE.md, using the repo's PR template if there is one.
- Title: `<ID> <issue title>`. Description in English: what changed and why, how to test, any config or data change, and `Fixes <ID>` so Linear links it. Add this note if given: $ARGUMENTS

## 4. Report
Give me the PR link and a 2-line summary. Do not merge.

---
description: After merge — post the Cap video on the issue, move it, clean up
argument-hint: <cap-link> [TH-ISSUE-ID]
---

The pull request for this issue is merged and deployed to staging. Close the loop.

Issue: $2 if given, otherwise the current branch name. Cap link: $1.

## 1. Check
- Confirm with `gh pr view` (or `gh pr list --state merged --head <ID>`) that the issue's pull request is merged. If it isn't, stop and tell me.

## 2. Update the Linear issue (Linear MCP)
- Add a comment, exactly:
  `Deployed on staging.`
  `Video: <cap-link>`
- Move the issue to the status named in CLAUDE.md ("In Review"). Check the team's statuses with list_issue_statuses if unsure; if it doesn't exist, tell me which ones do.

## 3. Clean up
- Switch back to the base branch and delete the local branch: `git branch -d <ID>`.
- `git fetch --prune`

## 4. Report
One line: issue ID, new status, comment posted, cleanup done.

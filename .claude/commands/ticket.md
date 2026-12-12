---
description: Start a Linear issue — analyze, branch, set up, then plan
argument-hint: <TH-ISSUE-ID>
---

Start work on Linear issue **$1**. Follow the "Ticket workflow" section of CLAUDE.md for repo-specific values (base branch, setup commands).

## 1. Gather context (read-only)
- Use the Linear MCP tools to read $1: title, description, comments (list_comments), attachments and images, parent and sub-issues, related issues.
- Find the code this issue touches: search the repo for the screens, components, routes and data it names. Read them.
- Check recent related work: `git log --oneline -20 -- <relevant paths>` and any open pull request on the same area (`gh pr list`).

## 2. Analysis — then STOP
Write, in English, short and concrete:
- **Understood** — what the issue asks, in 2-3 sentences.
- **Impact** — files and areas involved, with paths. Flag anything touching health data, authentication or what the elderly user sees.
- **Questions / risks** — anything ambiguous or missing from the issue.
- **Proposed approach** — 3-6 bullet steps.

Then stop and wait for my validation. Do not create anything yet.

## 3. After I validate: branch and setup
- `git fetch origin`
- Create the branch `$1` from `origin/<base branch>` and work there.
- Run the setup commands from CLAUDE.md. Never run a command that waits for keyboard input.

## 4. Plan — then STOP
Write the implementation plan: ordered steps, each with the files to change and what changes, plus the tests to add or update and how you'll verify (commands to run).

Do not edit any file until I approve the plan. I will switch to auto mode and tell you to implement.

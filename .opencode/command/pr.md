---
description: Push the current branch and open a pull request into dev.
agent: build
---

Open a pull request for the current branch following AGENTS.md section 13 (dev-first).

1. Run `git branch --show-current`. If it is `main` or `dev`, stop and ask the user to create a `feat/<slug>` or `fix/<slug>` branch from `origin/dev` first.
2. Run `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build`. Stop and report if any fails.
3. Push the branch with `git push -u origin <branch>`.
4. Open the PR with `gh pr create --base dev`. Never use `--base main`.
5. In the PR body, summarize the change, say what was tested locally against the Docker Supabase, and list any migration or env var the owner must apply in prod before promoting `dev` to `main`.

Do not merge the PR. The owner merges into `dev`, and promotes `dev` to `main` separately.

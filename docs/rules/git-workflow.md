# Git Workflow & Environments (dev-first) — Diagnos Data App

Every change (feature, fix, refactor, migration, docs) reaches production **only through `dev`**. Referenced by AGENTS.md section 13.

---

## 1. Branches and environments

| | **dev** (integration) | **prod** |
|---|---|---|
| Git branch | `dev` | `main` |
| Where it runs | Locally: `npm run dev` + Docker Supabase on the developer's machine | https://diagnosdata.rhemadata.com |
| Coolify | — (the hosted dev app and dev Supabase were removed for lack of RAM) | `diagnosdata-app` (`hfhyxim41i8zgcmbvppgri4q`), Supabase `supabase-diagnosdata` (`jtrdrv8ijdq003npm6cwteda`) |
| Deploy | None | Automático via webhook no push/merge para `main` (Coolify); confirme o deployment |

- Local and prod have **separate Supabase databases, queues and `INTERNAL_API_KEY`**. Never point local env at the prod Supabase.
- Local runs share the real LLM, Exa and Resend API keys, so reports generated locally cost real money and email the address in `MANAGER_NOTIFICATION_EMAIL`.

## 2. Flow for any change

```
dev ──► feat/<slug> or fix/<slug> ──► local gate + smoke ──► PR into dev ──► merge ──► owner validates locally ──► PR dev → main (owner only) ──► deploy automático via webhook (confirme)
```

1. Sync: `git fetch origin && git switch -c feat/<slug> origin/dev`.
2. Work following `docs/rules/development-workflow.md`, commit (Conventional Commits, see section 6), run `npm run lint && npm run typecheck && npm run test && npm run build`.
3. Test locally against the Docker Supabase (smoke) before reporting the work as done.
4. Push the branch and open a PR **with base `dev`** (`gh pr create --base dev`).
5. Promotion to prod is a separate PR `dev` → `main`, opened and merged **only when the owner asks**. Merging it triggers the Coolify deployment via GitHub webhook; confirm the deployment finished.

Fixes follow the same path, including urgent ones. A hotfix is a `fix/<slug>` branch from `dev`, merged into `dev`, validated, then promoted.

## 3. Hard rules for agents (Claude Code, OpenCode, Orca workers)

- Never commit, push, merge or force-push to `main`. Never open a PR whose base is `main` unless the owner explicitly asked for a promotion.
- Never branch from `main` for new work. Always branch from `origin/dev`.
- Never trigger a deploy, restart, rollback or env change on the prod Coolify app (`hfhyxim41i8zgcmbvppgri4q`) or prod Supabase service (`jtrdrv8ijdq003npm6cwteda`) without explicit instruction in the current conversation. There is no dev app in Coolify: every Coolify action hits production.
- Never run migrations or SQL against the prod database. Local only, unless the owner asks for a promotion.
- Never use `git push --force` / `-f` on shared branches (`dev`, `main`).
- Do not put secrets, tokens or passwords in tracked files (`.opencode/opencode.json`, `.mcp.json`, docs). Reference env vars instead.

## 4. Database migrations

- Migrations in `supabase/migrations/` must apply on an **empty database** from `0001` onward. When you change an existing function's return type, `DROP FUNCTION IF EXISTS` first (`CREATE OR REPLACE` cannot change it).
- Apply a new migration to the **local** Docker Supabase first and verify the app locally.
- Apply to prod only as part of the `dev` → `main` promotion, only when the owner asks, and **before** deploying `main` to production.
- Local: run the files with `psql` against the Docker Supabase (`supabase_db_diagnos-data-app`). Prod: through the prod Supabase Studio SQL editor or postgres-meta, only on owner request.

## 5. Environment variables

- A new variable must be added to `.env.example`, to your local `.env.local`, and to the prod Coolify app before promotion.
- `NEXT_PUBLIC_*` values are build-time: after changing them, redeploy the app.
- Local development uses `.env.local`. It must point at the **local** Docker Supabase, never prod.

## 6. Commits and PRs

- Conventional Commits in Portuguese or English, matching the existing history (`feat(scope): ...`, `fix(scope): ...`).
- One logical change per PR. The PR description says what was tested locally and lists migrations/env vars the owner must apply in prod.

## 7. Tooling

- **Claude Code:** `CLAUDE.md` imports AGENTS.md and `docs/rules/development-workflow.md`; `.claude/settings.json` denies pushes to `main` and force-pushes.
- **OpenCode:** `.opencode/opencode.json` loads AGENTS.md (add `docs/rules/development-workflow.md` to `instructions`) and denies pushes to `main`; `/pr` opens a PR against `dev`.
- **Orca:** the repo's default base ref is `origin/dev` (`orca repo set-base-ref --repo name:diagnos-data-app --ref origin/dev`). New worktrees branch from `origin/dev`. Do not choose `main` as the base branch when creating a worktree.

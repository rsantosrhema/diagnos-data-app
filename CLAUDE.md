@AGENTS.md
@docs/rules/development-workflow.md

## Claude Code

- Follow the development workflow in `docs/rules/development-workflow.md` (imported above). As orchestrator or planner, **load the `tlc-spec-driven` skill** (`/tlc-spec-driven`) before writing or updating any spec.
- Follow the dev-first workflow in AGENTS.md section 13 and `docs/rules/git-workflow.md`: branch from `origin/dev`, open PRs with `--base dev`, never push or merge to `main`.
- `.claude/settings.json` denies pushes to `main` and force-pushes, and asks before `gh pr merge` and Coolify deploy/rollback tools. Do not work around these.
- There is no dev environment in Coolify: every Coolify MCP action hits production (`hfhyxim41i8zgcmbvppgri4q`, Supabase `jtrdrv8ijdq003npm6cwteda`). Touch it only on explicit instruction. Development and tests run locally against the Docker Supabase.

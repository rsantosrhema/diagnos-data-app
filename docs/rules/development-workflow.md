# Development Workflow

**Mandatory for every agent** working on this repo (orchestrator, lane worker, reviewer, tester). Referenced from `AGENTS.md` (top of file and section 13). AGENTS.md still governs code conventions, security and architecture; this file governs **how work moves from idea to `dev`**.

- **Part A** (sections 0.1–0.4): the workflow — stages, models, roles and rules. Everyone reads it.
- **Part B** (sections 1–7): Orca/opencode operational steps. Needed by the orchestrator; workers read only what their brief points to.

---

# Part A — The workflow

## 0.1 Principles

- **Every change is one spec**, in `.specs/features/<slug>/`. No code without a spec, tasks and validation criteria.
- **The `tlc-spec-driven` skill is mandatory for the orchestrator and the planner.** They must load it *before* writing any spec, design, tasks or validation file, and again when updating `verification.md` / `.specs/STATE.md` at close. Don't write specs from memory or by imitating existing files. How to load it:
  - Claude Code: invoke the `tlc-spec-driven` skill (Skill tool / `/tlc-spec-driven`).
  - OpenCode: use the project skill at `.opencode/skills/tlc-spec-driven/SKILL.md`.
  - Its validation scripts (`.opencode/skills/tlc-spec-driven/scripts/validate_spec.py`, `validate_tasks.py`, `validate_state.py`, `check_commit.py`) must pass before a plan is dispatched.
- **One orchestrator** owns the whole run via Orca `/orchestration`: it plans, dispatches, integrates and reports. Other agents do one stage each.
- **Parallel by default:** tasks are split into lanes with disjoint files and run at the same time.
- **Everything lands in `dev`** via PR. Only the owner promotes `dev` → `main` (production). Never push to `main` or `dev`.
- **Evidence or it didn't happen:** a stage is done only with its artifacts (commits, review notes, test output, smoke evidence, `verification.md`).

## 0.2 Stages and models

| # | Stage | Model | Output |
| --- | --- | --- | --- |
| 1 | Plan | Claude Opus 5.5, medium effort — **with the `tlc-spec-driven` skill loaded** | `spec.md`, `design.md`, `tasks.md`, `validation.md` per spec; lanes and shared contracts in `execution-plan.md` |
| 2 | Execute | opencode2 + DeepSeek v4.1 flash (`opencode-go/deepseek-v4.1-flash`), with subagents | Atomic Conventional Commits on the lane branch; `worker_done` report |
| 3 | Code review | Claude Sonnet 5.5, medium effort | Review per lane; findings sent back to the lane as fix tasks |
| 4 | Test / validate | Claude Sonnet 5.5 | Green typecheck/lint/test/build on the integration branch; smoke evidence in `evidence/`; `verification.md` filled |
| 5 | Integrate | Orchestrator | Lanes merged into `feat/<slug>`; PR into `dev`, reviewed and merged |
| 6 | Close | Orchestrator (with `tlc-spec-driven`) | `verification.md` checked, `.specs/STATE.md` decisions and `docs/decisions/` ADRs updated; worktrees cleaned; owner told how to test in `dev` |

## 0.3 Roles — what each agent must and must not do

**Orchestrator**
- Loads the `tlc-spec-driven` skill at the start of the run, before anything else. If it planned itself, it follows the skill; if it delegated planning, it dispatches the planner with the instruction to load the skill and rejects a plan that doesn't follow it (missing files or failing validation scripts).
- Runs stages 1, 5 and 6 itself and dispatches 2, 3 and 4 to workers with the models above.
- Writes one brief per lane: branch, worktree, tasks, allowed files, tests to run, `worker_done` command.
- Does not write lane code itself, except trivial merge fixes during integration.

**Planner**
- Runs on Claude Opus 5.5, medium effort, and **must load the `tlc-spec-driven` skill first**.
- Follows the skill's Specify → Design → Tasks phases, writing `spec.md` (EARS requirements), `design.md`, `tasks.md` (atomic tasks) and `validation.md`, then groups tasks into lanes in `execution-plan.md`.
- Runs the skill's validation scripts and fixes failures before handing the plan to the orchestrator.

**Lane worker (execute)**
- Works only in its own worktree and branch, only on the files listed in the brief.
- Follows `AGENTS.md` (conventions, security, Definition of Done) and the spec.
- Runs the tests named in the brief before reporting; commits atomically; never pushes to `main`/`dev`, never opens PRs, never touches production (no prod MCPs, no prod env).
- Reports with `worker_done` including `--task-id`/`--dispatch-id`. If blocked, reports the blocker instead of guessing.

**Reviewer**
- Reviews the lane diff against the spec and `AGENTS.md` (auth on every route, Zod `.strict()`, no leaked internals, `server-only`, prompt-injection/escaping in agent prompts).
- Reports findings; does not fix them.

**Tester**
- Runs the full gate and the local smoke (Part B, section 5), records evidence and fills `verification.md`. Reports failures with output.

## 0.4 Branches

- Integration: `feat/<slug>` (or `fix/<slug>`) from `origin/dev`.
- Lanes: `feat/<slug>-<lane>` from the integration branch.
- PR: `feat/<slug>` → `dev` (`/pr`). Promotion `dev` → `main` is the owner's call, after migrations are applied to production.
- Full branch, migration and env-var rules: `docs/rules/git-workflow.md`.

---

# Part B — Running it with Orca

## 1. Run layout

| Item | Convention |
| --- | --- |
| Integration branch | `feat/<slug>` from `origin/dev` |
| Integration worktree | `~/orca/workspaces/diagnos-data-app/<slug>` |
| Lane branches | `feat/<slug>-<lane>` (lane = `a`, `b`, `c`…) from the integration branch |
| Lane worktrees | `~/orca/workspaces/diagnos-data-app/<slug>-lane-<lane>` |
| Specs | `.specs/features/<slug>/{spec,design,tasks,validation,verification}.md`, shared contract in `execution-plan.md`, smoke evidence in `evidence/` |
| Decisions | `.specs/STATE.md` (ADs) and `docs/decisions/` (ADRs) |
| Orchestrator helpers | scripts and briefs (`lane-*.md`, `review-*.md`, `fix-*.md`, `tester.md`, `pr-body.md`) live in the orchestrator's scratchpad, never in the repo |

Orca CLI: `/Applications/Orca.app/Contents/Resources/bin/orca`. Commands used: `orchestration run-create`, `worker-start`, `send`, `worker-list`, `worker-stop`, `terminal create/read/close`.

---

## 2. Planning (Claude Opus 5.5, medium effort)

- Load the `tlc-spec-driven` skill first (Claude Code: `/tlc-spec-driven`; OpenCode: `.opencode/skills/tlc-spec-driven/SKILL.md`). Planning without it is not allowed.
- Follow the skill up to `tasks.md` + `validation.md` for each spec, and run its validation scripts before dispatching.
- Group tasks into lanes that touch **disjoint files**. Anything two lanes share (types, Zod schemas, DTOs, migration) goes into `execution-plan.md` and is built first, or by a single lane that the others depend on.
- Each lane brief states: branch, worktree, tasks, files it may touch, tests to run, and the exact `worker_done` command with `--task-id`/`--dispatch-id`.

---

## 3. Execution lanes (opencode2 + DeepSeek v4.1 flash)

Orca's `worker-start` does not apply `--model` reliably for `opencode2`, and a plain `opencode2` attaches to the shared background service and ignores the worktree config. Set the model per worktree instead.

### 3.1 Prepare each lane worktree

In the worktree's `.opencode/opencode.json`:

```json
{
  "instructions": ["AGENTS.md", "docs/rules/development-workflow.md"],
  "model": "opencode-go/deepseek-v4.1-flash",
  "provider": {
    "opencode-go": {
      "models": {
        "deepseek-v4.1-flash": { "options": { "reasoningEffort": "max" } }
      }
    }
  },
  "permission": {
    "edit": "allow",
    "bash": {
      "*": "allow",
      "git push * main": "deny",
      "git push * main *": "deny",
      "git push * HEAD:main": "deny",
      "git push * HEAD:main *": "deny",
      "git push --force*": "deny",
      "git push -f*": "deny",
      "gh pr create*--base main*": "deny"
    }
  }
}
```

- `permission.bash` must be `allow`; the repo default (`ask`) stalls unattended workers. Keep the `git push`/`gh pr create --base main` deny rules when merging these keys — never replace the file with the snippet above and drop them.
- Disable the remote production MCPs (`supabase`, `coolify`) in lane worktrees.
- Hide the local edit from git: `git update-index --skip-worktree .opencode/opencode.json`.
- Copy `.env.local` (local Supabase only) into the worktree if the lane runs the app or smoke tests.

### 3.2 Start a worker

1. `orca terminal create --worktree path:<wt> --command "opencode2 --standalone"` — one fresh terminal per batch.
2. Confirm the status bar reads `OpenCode Go · max`.
3. `orca orchestration worker-start --spec-file <brief> --terminal <handle>`.
4. **Check delivery:** `orca terminal read --terminal <handle> --screen` must show `esc interrupt`. If the prompt is empty, resend the brief: `orca orchestration send --subject "brief: <slug>" --to dispatch:<id> --body-file <brief>`.

### 3.3 Finish a worker

- Wait for a `worker_done` message. If it was rejected for a missing `--task-id`, the content still arrived; just record it. The worker reports with:
  `orca orchestration send --type worker_done --subject "worker_done: <slug>" --task-id <task-id> --dispatch-id <dispatch-id>`.
- `orca terminal close` the lane terminal (`worker-release` leaves it "retained"). A worker shown as "lost" after its terminal closes is expected.

---

## 4. Code review (Claude Sonnet 5.5, medium effort)

- One review per lane, against the lane diff and the spec. Focus on correctness, AGENTS.md security rules (auth on every route, Zod `.strict()`, no leaked internals, `server-only`), and prompt-injection/escaping in agent prompts.
- Findings become `fix-<lane>.md` briefs sent back to the same lane worker. Re-review after fixes.

---

## 5. Test / validation (Claude Sonnet 5.5)

On the integration worktree, after merging all lanes:

1. `npm run typecheck && npm run lint && npm run test && npm run build`.
2. Apply new migrations to the **local** Supabase (`supabase_db_diagnos-data-app`).
3. Real smoke: `npm run dev` (not Docker), create a lead through the public proxy, enqueue, run the worker, check portal/PDF. Record results in `.specs/features/<slug>/evidence/`.
4. Fill each spec's `verification.md` (evidence or it didn't happen).

---

## 6. Integration and close

1. Open the PR from `feat/<slug>` into `dev` with `/pr`. The body lists migrations, new env vars, and what was tested.
2. The owner merges into `dev`; when the owner explicitly authorizes, the orchestrator may merge the PR. Review findings are fixed before the merge.
3. Update `.specs/STATE.md` and ADRs, remove lane worktrees (`git worktree remove`), close leftover terminals.
4. Tell the owner the change is in `dev` and how to test it locally on the `dev` branch. Promotion to `main` (production) is the owner's call; apply migrations to production before the merge, then confirm the Coolify deployment triggered by the webhook.

---

## 7. Known failure modes

| Symptom | Cause | Fix |
| --- | --- | --- |
| Worker idle, empty prompt, zero commits | Brief not delivered to the opencode2 TUI | Check `esc interrupt` after every start; resend with `send --subject ... --body-file` |
| Lane runs on the wrong model/provider | `opencode2` without `--standalone` attached to the shared service | Restart with `opencode2 --standalone` in a fresh terminal |
| Worker stuck waiting for approval | `permission.bash` still `ask` | Set `"*": "allow"` in the worktree config |
| Review paused mid-run | Claude 5-hour usage limit | Orca resumes after the reset; continue with the same models |
| zsh `bad substitution` in helper scripts | Bash-only syntax (`${l^^}`) | Run helper scripts with `bash` |

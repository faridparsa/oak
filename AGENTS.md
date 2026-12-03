# Agent Instructions

## Execution Directive

Execute the development plan continuously from start to finish. DO NOT pause to ask for confirmation, approval, or feedback between steps, and DO NOT stop to report intermediate milestones. Write complete code and run checks for as many steps as fit within your single-turn limit before stopping. Only pause for a critical blocker (cost, security/privacy, destructive action, or genuinely missing requirements) or when a hard token/timeout limit is reached.

Default to **Fast Track mode** (optimized for Antigravity Planning/Fast mode and continuous coding).

## Session Startup (Read These First)

Before writing code, run or read only these three sources to restore state:
1. **Git state:** `git status --short` and `git log -n 5 --oneline`
2. **Project status & last test run:** `project-management/PROJECT_STATUS.md`
3. **Active tasks:** `project-management/TASKS.md`

## Fast Track Mode (Default for Antigravity)

- **Do not create `PROPOSAL.md`** (Antigravity's Planning Mode handles exploration and plan review natively).
- **Keep `ROADMAP.md` under `docs/features/`:** For each feature, maintain a lightweight `docs/features/FEATURE-NNN-short-name/ROADMAP.md` with tasks and verification criteria.
- **Skip `IMPLEMENTATION_LOG.md` and `REVIEW.md`** unless Full Workflow mode is explicitly needed; let Git commits and `PROJECT_STATUS.md` (`Last test run`) carry execution and verification state.

## Progressive Disclosure (Read Only When Triggered)

Do **not** load full reference docs upfront. Read them only when the task requires it:
- **Major architectural change or high-risk feature:** Read `docs/FEATURE_DEVELOPMENT_WORKFLOW.md` (Full Workflow Mode).
- **Adding a new top-level folder or updating navigation:** Read `README.md` (Sections 1–9).
- **Changing project scope or milestones:** Read `project-management/ROADMAP.md`.

## Git & Test State Rules

1. **Let Git carry file history:** Commit meaningful checkpoints with clear messages (`git commit`) instead of listing every edited file in Markdown handoffs. Never commit secrets, and never force-push or push remotely without explicit user authorization.
2. **Let tests carry verification state:** Run relevant tests/checks before marking any task **Verified**. Record the exact test command, outcome, and date under `Last test run` in `project-management/PROJECT_STATUS.md`.
3. **Session end sync:** Update `project-management/PROJECT_STATUS.md`, `TASKS.md`, `CHANGELOG.md`, and affected top-level `README.md`s once at the end of a feature or session.

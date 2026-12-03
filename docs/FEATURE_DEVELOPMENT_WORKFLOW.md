# Feature Development Workflow

## Purpose

This document defines the AI-led workflow for planning, implementing, testing, and reviewing features. The goal is to execute continuously with minimal user interruption while preserving clear decision boundaries and verification evidence.

## Execution Modes: Fast Track vs. Full Workflow

- **Fast Track Mode (Default for Antigravity, small apps, prototypes, and routine features):**
  1. Record the task in `project-management/TASKS.md` and create `docs/features/FEATURE-NNN-short-name/ROADMAP.md` with ordered tasks and verification criteria.
  2. Skip `PROPOSAL.md` (Antigravity Planning Mode handles exploration and plan review), `IMPLEMENTATION_LOG.md`, and `REVIEW.md`.
  3. Implement the code and run verification checks continuously without pausing between steps.
  4. Update `project-management/PROJECT_STATUS.md` (including `Last commit` and `Last test run`), `TASKS.md`, `CHANGELOG.md`, and affected top-level `README.md`s once complete.

- **Full Workflow Mode (Use for major architectural changes, multi-option trade-offs, or high-risk features):**
  Follow Steps 1–9 below continuously without pausing to report intermediate documents.

## Core Principles

- The user owns the product goal; AI owns continuous execution of the agreed workflow.
- Proceed immediately if the prompt provides enough context for a working implementation; document reasonable assumptions rather than stopping for minor questions.
- AI may make routine technical decisions autonomously and must record the reasons.
- Ask the user before decisions with significant cost, destructive impact, security/privacy implications, irreversible consequences, or major changes to project direction.
- Documentation and project-management updates are part of the work, not optional follow-up.
- Never claim a feature is complete without verification evidence.
- Preserve failed attempts and their lessons; do not erase or conceal them.

## Workflow

### 1. Idea and clarification

If the user's request already defines the core goal, proceed immediately and record any minor assumptions. Pause to ask clarifying questions only when critical requirements are genuinely ambiguous.

### 2. Research

Research viable technical approaches, relevant dependencies, compatibility, risks, maintenance implications, and implementation complexity. Distinguish verified facts from assumptions.

### 3. Proposal document (Full Workflow only)

Create a feature folder under `docs/features/FEATURE-NNN-short-name/` and write `PROPOSAL.md`. Include:
- Problem, goal, scope, and non-goals.
- User requirements and acceptance criteria.
- Research findings and assumptions.
- Multiple viable approaches with trade-offs and a recommendation.

Do not pause or message the user here; continue directly to Step 4.

### 4. AI selection and approval (Full Workflow only)

Select the best approach against the requirements, acceptance criteria, risks, and project constraints. Record the selected option, rationale, rejected alternatives, and any assumptions in `PROPOSAL.md`.

AI approves routine technical choices autonomously. Stop and ask the user only when a critical decision as defined in Core Principles is required.

### 5. Implementation roadmap (Full Workflow only)

Create `ROADMAP.md` in the feature folder. Break the selected approach into ordered, actionable tasks with dependencies, affected areas/files where known, expected outcomes, and verification criteria. Do not pause or message the user here; continue directly to Step 6.

### 6. Implementation

Implement the approved approach according to the roadmap. Keep `IMPLEMENTATION_LOG.md` updated with meaningful work, files changed, decisions, commands or procedures that matter, and deviations from the roadmap. Update `project-management/TASKS.md` and `PROJECT_STATUS.md` as work progresses.

### 7. Testing and verification

Run relevant automated and manual checks. Compare observed results with the acceptance criteria. Record test commands, results, environment limitations, and evidence in `IMPLEMENTATION_LOG.md`.

Use these distinct statuses:
- **Implemented:** the code or configuration has been changed.
- **Tested:** relevant checks have been run.
- **Verified:** the expected behavior has been confirmed against acceptance criteria.
- **Blocked:** verification or implementation cannot proceed; explain why.

Do not treat a successful build alone as proof that user-visible behavior works.

### 8. Failure and alternative selection

If verification fails or results do not satisfy the acceptance criteria:
1. Stop treating the current attempt as successful.
2. Record the failure, evidence, root-cause analysis (if known), and lessons learned in `IMPLEMENTATION_LOG.md`.
3. Mark the attempt as failed/closed in the feature records and project-management task/status files.
4. Return to the proposal and select the next-best viable approach.
5. Update the proposal decision and create a revised roadmap (preserve the previous roadmap or clearly retain its history).
6. Repeat implementation and verification.

Do not silently retry the same failed approach. If no viable alternative remains, or a critical decision is needed, ask the user.

### 9. Final review and closure

After acceptance criteria pass, create `REVIEW.md` containing:
- Summary of what was delivered.
- Selected approach and why it was appropriate.
- Files/components changed.
- Acceptance criteria and verification results.
- Known limitations, residual risks, and follow-up work.
- Failed approaches and lessons learned, if any.
- Final outcome and completion date.

Mark the feature **Completed** only after the review exists, verification passed, and project-management records are synchronized. Notify the user that the work is complete and link the review. Notification does not require a separate approval.

## Required Feature Folder

Each feature receives a unique ID under `docs/features/`:

- **Fast Track Mode (Default):**
```text
docs/features/
└── FEATURE-NNN-short-name/
    └── ROADMAP.md
```
- **Full Workflow Mode (Major/high-risk changes only):**
```text
docs/features/
└── FEATURE-NNN-short-name/
    ├── PROPOSAL.md
    ├── ROADMAP.md
    ├── IMPLEMENTATION_LOG.md
    └── REVIEW.md
```

Create files only as needed. Do not create empty documents merely to make the folder look complete. A `README.md` inside each `FEATURE-NNN` folder is optional.

## Project Management Integration

- `PROJECT_STATUS.md`: current active feature, phase, status, blockers, last update, and exact next action.
- `TASKS.md`: actionable tasks (linked to the feature ID when using Full Workflow).
- `ROADMAP.md`: overall project milestones and feature sequencing.
- `CHANGELOG.md`: concise record of completed user-visible or operational changes.
- Top-level folder READMEs: update at the end of a feature or session when directory structure or key files change.
- Synchronize project-management records at feature completion or session handoff rather than pausing mid-task.
- At session end, record a handoff so a future AI session can resume from the actual project state.

## Git Version Control Requirement

Git is mandatory for this project.

1. At the beginning of project work, check whether the project is already inside a Git repository.
2. If Git is installed but the project is not a repository, initialize it with `git init`. Do not initialize a nested repository inside an existing repository.
3. If Git is unavailable, report the blocker and ask before installing or changing system software.
4. Inspect existing Git status, branches, remotes, and ignore rules before changing them. Never overwrite an existing repository or its history.
5. Use meaningful commits at logical checkpoints when appropriate. Keep documentation changes with the work they describe, and make it possible to trace a feature's implementation and review to its Git history.
6. Never commit secrets, credentials, private keys, local environment files, personal data, or generated/dependency folders. Review `.gitignore` and staged changes before committing.
7. Do not rewrite shared history, force-push, delete branches, or push to a remote without explicit user authorization.
8. If a repository already exists, preserve its branch strategy and conventions. Do not impose a new workflow without checking the current setup.
9. Record relevant commit hashes or branch names in the implementation log or review when they help trace the work.

Git history supplements the written evidence; it does not replace proposal, roadmap, implementation, test, or review documents.

## Definition of Done

A feature is complete only when:
- Its requirements and acceptance criteria are documented.
- Its proposal contains the selected approach and decision rationale.
- Its implementation roadmap is recorded.
- Implementation work and meaningful deviations are logged.
- Verification passes against the acceptance criteria, with evidence recorded.
- Its final review is written.
- Related tasks, project status, changelog, and folder READMEs are synchronized.
- Git changes are reviewed and traceable, without exposing secrets.

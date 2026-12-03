## Execution Directive

Execute the development plan continuously from start to finish. DO NOT pause to ask for confirmation, approval, or feedback between steps, and DO NOT stop to report intermediate milestones (such as proposals or roadmaps). DO NOT summarize what you are about to do next. Write complete code and run checks for as many steps as fit within your single-turn token and execution limit before stopping. Only pause for a critical blocker (cost, security/privacy, destructive action, or genuinely missing requirements) or when a hard output token limit or timeout is reached.

Default to **Fast Track mode** for small apps, prototypes, and routine features (see Section 16).

## Startup & Progressive Disclosure

To save context tokens, do **not** read every doc upfront. At session start, read only:
1. `git status --short` and `git log -n 5 --oneline` (recent file and commit history)
2. `project-management/PROJECT_STATUS.md` (current focus, `Last commit`, `Last test run`, and `Next action`)
3. `project-management/TASKS.md` (active task queue)

Read deeper docs **only when triggered**:
- Major/high-risk feature → `docs/FEATURE_DEVELOPMENT_WORKFLOW.md`
- Adding a new top-level folder → Sections 1–9 below
- Scope or milestone change → `project-management/ROADMAP.md`

---

# oak — Project Overview

## Goal and vision

**oak** is a standalone, local-first web application (zero backend, zero external AI APIs, zero build step) that lets people with zero HTML or coding knowledge design, preview, and export clean, responsive static HTML/CSS websites on a freeform canvas.

- **Recursive Oak Tree:** Root **Oak** (`parentId: null`) → **PAGE** Acorns (starts with a blank `Home` **PAGE** open in **NORMAL VIEW**; **PAGE**s can be added and deleted) → 4 **VIEW** Acorns (`mobile`, `normal`, `wide`, `xwide`) → content Acorns, with `parentId` and `children[]` on every node except Oak.
- **1:1 Leaf ACORN Rule:** Every HTML element lives inside a Leaf ACORN at `100% × 100%` of its parent size, so users edit text, inputs, and HTML properties directly on the **PAGE** without **FOCUS**ing (**FOCUS** / **GO BACK** are reserved for Container Acorns).
- **Local-First & Zero-Build:** Modular vanilla HTML, CSS, and native ES modules in `src/`, auto-saved to browser `IndexedDB` with `.oak` JSON import/export, live new-tab **PREVIEW**, and deterministic static multi-page HTML/CSS `.zip` export.

## Quick Start

Serve the repository root with any static HTTP server (for example `python3 -m http.server 8080` or `npx serve .`) and open `/src/` (or `http://localhost:8080/src/index.html`). Run automated unit tests with `node --test`.

---

# Reference Rules (Read On Demand)

## 1. Folder Documentation System

This project uses a clean folder structure where the project root and top-level directories (`project-management/`, `src/`, `docs/`, `docs/features/`) each maintain a `README.md` documenting their purpose, contents, and relationship with the rest of the project.

Nested subfolders inside `src/` or `docs/features/` do **not** require their own `README.md` unless they represent complex, standalone modules.

## 2. README.md Requirements

The project root and every top-level directory must contain a `README.md` file.

Each README.md must:

1. **Explain the folder's role:** Describe its purpose and responsibilities.
2. **Document its contents:** List and briefly explain important files and subfolders.
3. **Link to child folders:** Include relative links to the README.md of every documented child folder.
4. **Link to its parent:** Include a navigation link to the parent folder's README.md.
5. **Stay up to date:** Reflect the actual folder structure and contents.

## 3. Navigation Rules

- Every parent README.md must link to all its documented child folders.
- Every child README.md must contain a `Back to parent` link.
- All links must use relative paths.
- Links must point directly to the relevant README.md files.
- Avoid absolute paths so the project remains portable.

Examples:

**Parent README.md:**

`[Folder Name](./folder-name/README.md)`

**Child README.md:**

`[Back to parent](../README.md)`

For deeper nested folders, adjust the relative path accordingly.

## 4. File Documentation

Each README.md should include a brief description of important files in its directory.

Do not unnecessarily document every generated, temporary, or dependency file. Focus on files that are relevant to understanding, maintaining, or operating the project.

## 5. Documentation Maintenance

At the end of a feature or work session (not mid-implementation on every file creation), update affected top-level `README.md` files if directories or key entry points changed:

- Update the relevant top-level `README.md` (and root `README.md` if top-level structure changed).
- Fix any broken navigation links.
- Ensure that the documented structure matches the actual project structure.

Documentation must never be knowingly left outdated.

## 6. Consistency Rules

- Always use the exact filename `README.md` (case-sensitive).
- Use Markdown for all documentation.
- Follow a consistent README format throughout the project.
- Do not create unnecessary duplicate documentation.
- Preserve existing documentation when making changes.
- Do not overwrite or remove existing content without checking its purpose.

## 7. Project Navigation

The root `README.md` is the main entry point of the project.

It must provide:

- A brief project overview.
- The purpose of the main directories.
- Links to all immediate child directories.
- General project documentation and navigation instructions.

Every top-level README.md serves as the entry point for its own directory.

## 8. Standard README.md Template for New Folders

Any new top-level folder or standalone module that warrants its own `README.md` should follow the template below. Replace the placeholder text with relevant information.

### README.md Template

# [Folder Name]

## Purpose

Describe the purpose and responsibilities of this folder.

Explain:
- Why this folder exists.
- What belongs here.
- What should not be stored here.

## Contents

List important child folders and files.

| Name | Description |
|---|---|
| `[Subfolder Name]/` | Brief description of the subfolder. |
| `[filename.ext]` | Brief description of the file. |

Documented child folders should link to their own `README.md`.

Example:

- [Subfolder Name](./subfolder-name/README.md)

## Navigation

- **Back to parent:** [Parent Folder](../README.md)

If this folder contains documented child directories, include links to their README.md files in the Contents section.

## Notes

Include any additional information relevant to this folder, such as:

- Special rules or conventions.
- Dependencies or relationships with other folders.
- Important instructions for working with its contents.
- Other relevant information.

---

## 9. Template Usage Rules

When creating a new top-level folder or standalone module that warrants its own `README.md`:

1. Follow the standard template in Section 8.
2. Replace all placeholders with meaningful descriptions.
3. Add links to documented child folders and a working relative link to the parent `README.md`.
4. Update the parent's `README.md` at the end of the feature or session.
5. Verify that all navigation links work.

Do not leave placeholder text in completed README files.

The README.md is only required for top-level folders or standalone modules, and may be updated at the end of a feature or session.

---

**Core Principle:** Top-level folders must explain what they do, what they contain, where they belong, and how to navigate between parent and children without requiring someone to inspect every file manually.

---

## 10. Project State Management

Keep current progress in `project-management/PROJECT_STATUS.md`, not in this long README. It records the current phase, completed work, active work, blockers, last session, and exact next action.

## 11. Development Lifecycle & State Synchronization

Before work, read this README, PROJECT_STATUS.md, TASKS.md, and relevant folder READMEs. After completing a feature or work session, update affected documentation, task status, project status, and changelog. At session end, verify the actual files and record a clear handoff.

## 12. Project Progress Tracking

Use these distinct states: Not started, In progress, Implemented, Verified, and Blocked. Mark work Verified only after relevant checks pass. Record evidence or test results where practical.

## 13. Task Management Rules

Keep actionable tasks in TASKS.md under In Progress, Next, Backlog, Blocked, or Done. Never silently drop unfinished work. Keep one clear next action in PROJECT_STATUS.md.

## 14. Session Handoff & Continuity

At the end of each work session, update PROJECT_STATUS.md with work completed, files changed, decisions, remaining work, blockers, and the precise first action for the next session. New sessions must resume from this handoff after checking the actual project state.

## 15. Documentation Verification

Documentation must reflect the real project, not assumptions or conversation history. Do not claim completion without evidence. Preserve historical changelog entries. Update ROADMAP.md only when scope, phases, or milestones change.

## Project Navigation

- [Project Management](./project-management/README.md)
- [Source Code](./src/README.md)
- [Documentation](./docs/README.md)

### Project Management Files

- [Current Project Status](./project-management/PROJECT_STATUS.md)
- [Roadmap](./project-management/ROADMAP.md)
- [Task List](./project-management/TASKS.md)
- [Changelog](./project-management/CHANGELOG.md)

## 16. Feature Development Workflow (Fast Track & Full Modes)

All features follow [the Feature Development Workflow](./docs/FEATURE_DEVELOPMENT_WORKFLOW.md), which supports two modes:

- **Fast Track Mode (Default for Antigravity, small apps, prototypes, and routine features):** Work from `project-management/TASKS.md` and keep a lightweight `ROADMAP.md` under `docs/features/FEATURE-NNN-short-name/ROADMAP.md`. **Skip `PROPOSAL.md`** (Antigravity's Planning Mode handles exploration and plan review natively), as well as `IMPLEMENTATION_LOG.md` and `REVIEW.md`. Implement, run verification checks, and update `PROJECT_STATUS.md` and `CHANGELOG.md` upon completion.
- **Full Workflow Mode (For major architectural changes or high-risk features):** Create a `FEATURE-NNN-short-name` folder under [docs/features](./docs/features/README.md) with proposal, roadmap, implementation log, and review.

AI should manage routine technical work autonomously without pausing to notify the user mid-workflow. Ask the user only for critical decisions defined in the workflow.

## 17. Git Version Control Is Mandatory

This project must use Git. At the start of work, AI must check whether the project is already inside a Git repository. If it is not, and Git is available, AI must initialize the repository with `git init`. If Git is unavailable, AI must report the blocker and ask before installing it.

AI must preserve existing repositories and history, inspect status and ignore rules, protect secrets, and avoid destructive history operations or remote pushes without user authorization. See the Git Version Control Requirement in the [Feature Development Workflow](./docs/FEATURE_DEVELOPMENT_WORKFLOW.md).

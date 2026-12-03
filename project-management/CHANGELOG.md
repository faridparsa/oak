# Changelog

[Back to project root](../README.md)

Meaningful changes only. Keep entries chronological; do not rewrite old history.

## 2026-11-18

### Changed
- Added root `AGENTS.md` and progressive-disclosure startup routing in `README.md` so AI loads only `PROJECT_STATUS.md`, `TASKS.md`, and `git log` by default.
- Added **Fast Track mode** (default for Antigravity, small apps, and routine features) that keeps `docs/features/FEATURE-NNN-short-name/ROADMAP.md` while skipping duplicate `PROPOSAL.md`, `IMPLEMENTATION_LOG.md`, and `REVIEW.md` files.
- Removed mid-workflow user-notification pauses and relaxed subfolder `README.md` requirements to top-level directories.
- Added `Last commit` and `Last test run` tracking to `project-management/PROJECT_STATUS.md` so Git history and test outputs carry ground-truth state.

## 2026-11-15

### Added
- Initialized root README and nested folder documentation.
- Added project status, roadmap, task queue, and changelog.
- Added source and documentation directories.
- Added mandatory AI-led feature development workflow covering proposal, selection, roadmap, implementation, verification, failure handling, and final review.
- Added feature documentation index and per-feature folder convention.
- Added mandatory Git version-control policy.
- Initialized a Git repository because the project was not already under Git.
- Added a general-purpose .gitignore with common secret, dependency, generated, and temporary-file exclusions.

### Notes
- Project purpose and implementation requirements are not yet defined.
- Git repository is initialized but has no initial commit or remote configured.

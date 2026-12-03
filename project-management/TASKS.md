# Task Queue

[Back to project root](../README.md)

Move tasks between sections as work changes. Keep tasks small, actionable, and verifiable. Only mark a task Done after relevant tests/checks pass and `Last test run` is recorded in `PROJECT_STATUS.md`.

## In Progress
- [ ] **FEATURE-002**: Build modular Studio shell (`src/index.html`, `src/styles/`, `src/ui/`), left dock (`+Acorn` + basic HTML elements), device mockups + Expand/Collapse, MOVE/HAND, precision controls, arrow-key nudging, Layers panel (expand/collapse + drag-and-drop), and Right Inspector (without Quiet Q&A).

## Next
- [ ] **FEATURE-003**: Implement responsive 4-VIEW sync (`Sync`, `Sync current view`, Responsive Map), Zoomable Site Map + Container FOCUS/GO BACK, Synced Components (+ Unlink), and dual Page Linking (Inspector + Site Map).
- [ ] **FEATURE-004**: Implement live new-tab PREVIEW and static multi-page HTML/CSS `.zip` compiler/exporter.

## Backlog
- [ ] Post-v1.0: Crop, Eyedropper, Freehand Brush (v1.5).

## Blocked
_None._

## Done
- [x] Create initial folder and documentation structure.
- [x] Initialize Git repository (`main`) and populate `README.md`, `ROADMAP.md`, `TASKS.md`, `PROJECT_STATUS.md` for **oak** (Phase 0).
- [x] **FEATURE-001**: Implement core Oak recursive schema, 1:1 Leaf ACORN helpers, IndexedDB auto-save, and `.oak` JSON import/export (`node --test tests/feature-001-schema.test.js` — 6/6 passed).

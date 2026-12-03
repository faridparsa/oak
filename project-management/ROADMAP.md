# oak — Product & Engineering Roadmap

[Back to project root](../README.md)

## Phase 0 — Setup & Project Definition
- [x] Initialize Git repository (`main`) and review `.gitignore`.
- [x] Populate `README.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, and `TASKS.md` for **oak**.
- [ ] Create initial baseline Git commit.

**Exit criteria:** Project scope, architecture rules, and task queue are committed.

## Phase 1 — Core Oak Data Model & Persistence (`FEATURE-001`)
- [ ] Recursive `.oak` v1 schema: Root **Oak** (`parentId: null`) → **PAGE** Acorns → 4 **VIEW** Acorns (`mobile`, `normal`, `wide`, `xwide`) → content Acorns, with `parentId` and `children[]` on every node except Oak.
- [ ] **1:1 Leaf ACORN Rule:** Every HTML element lives inside a Leaf ACORN at `100% × 100%` (`x: 0, y: 0, width: parent.width, height: parent.height`), editable directly on the **PAGE**.
- [ ] Default blank `Home` **PAGE** open in **NORMAL VIEW** with **Ruler** `OFF` by default.
- [ ] `IndexedDB` auto-save (debounced) + `.oak` JSON file export and import with schema validation and tree re-linking.

**Exit criteria:** Schema helpers, 1:1 Leaf ACORN enforcement, and `.oak` serialization/persistence pass unit tests.

## Phase 2 — Studio Canvas, HTML Elements & Inspector (`FEATURE-002`)
- [ ] 4-column studio shell: left dock (`+Acorn` at top + Typography, Boxes/Shapes, Media, Forms/Inputs, Button, Link, Table; no Crop/Eyedropper/Freehand Brush), Left Panel (`Layers` / `Components` / `History`), Center Stage (device mockups + `Expand`/`Collapse`), and Right Inspector (**no Quiet Q&A**).
- [ ] `MOVE` vs. `HAND`, 8-handle resize, rotation, `16px` grid + `Alt` bypass, smart alignment guides, arrow-key nudging (`1px` / `16px`), toggleable `px` **Ruler** (`OFF` by default).
- [ ] Direct double-click inline editing and Inspector HTML property editing on **1:1 Leaf ACORN**s without **FOCUS**ing.
- [ ] Right-panel Layering (`Forward`, `Backward`, `To Front`, `To Back`) and Position (`Left`, `Top`, `Center`, `Middle`, `Right`, `Bottom`) controls; left-panel Layers expand/collapse, priority `▲`/`▼` buttons, drag-and-drop reordering, and History undo/redo.

**Exit criteria:** Studio renders and edits all v1.0 HTML elements cleanly with unit and DOM/smoke verification.

## Phase 3 — Responsive Sync, Site Map, Focus, Components & Linking (`FEATURE-003`)
- [ ] Immediate add/delete sync across all 4 **VIEW**s of a **PAGE** with independent per-**VIEW** visibility.
- [ ] **Sync** (from **NORMAL VIEW**), **Sync current view** (from active **VIEW**), and **Responsive Map** 4-viewport analyzer.
- [ ] Zoomable **Site Map** (live mini-previews, add/delete **PAGE**s, direct page-to-page linking) + animated **Site Map** → **PAGE** → Container ACORN **FOCUS** / **GO BACK** transitions.
- [ ] **Components** tab (**Synced** across **PAGE**s by default + **Unlink / Detach**) and Inspector **Link to Page Acorn** dropdown.

**Exit criteria:** Multi-view sync, Site Map, Focus/Go Back, Synced Components, and Dual Page Linking work end-to-end.

## Phase 4 — Live Preview & Static HTML/CSS `.zip` Compiler (`FEATURE-004`)
- [ ] Live new-tab **PREVIEW** (`100%` width, live resize reflow across 4 breakpoints, page switcher, interactive links/forms).
- [ ] Deterministic multi-page static HTML + responsive CSS compiler across `390px`, `960px`, `1280px`, `1440px` packaged as a downloadable `.zip` (`index.html`, `<page>.html`, `styles.css`).

**Exit criteria:** Preview and `.zip` static export pass automated tests and produce clean standalone HTML/CSS.

## Deferred Post-v1.0 (Out of Scope for v1.0)
- Image crop, eyedropper color picker, and freehand brush tools (v1.5).
- Quiet Q&A / right-sidebar Q&A suggestions (removed).

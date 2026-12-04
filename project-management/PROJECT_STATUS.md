# Project Status

## Snapshot
- **Project:** oak
- **Overall status:** v1.0 Verified (FEATURE-001 through FEATURE-010 implemented and tested)
- **Current phase:** v1.0 Complete — Ready for interactive browser use or v1.5 planning
- **Current focus:** FEATURE-010 (Recursive Canvas Sub-Group Rendering, Focused Container Properties, Top-of-Properties Widget Item Manager, and Light-Blue Widget Overflow Indicators) verified
- **Last updated:** 2026-12-04
- **Last commit:** `b7ac01c` (FEATURE-010 commit pending)
- **Last test run:** `export PATH="/opt/homebrew/bin:$PATH" && find src -name '*.js' -exec node --check {} + && node --test tests/feature-*.test.js` — PASS (51/51 tests passed, 0 failed; all `src/**/*.js` syntax checks OK) on 2026-12-04

## Progress
- [x] Initial folder and README structure created
- [x] Project-management files created
- [x] Progressive-disclosure `AGENTS.md` and Fast Track workflow configured
- [x] Git repository initialized (`main`)
- [x] Project goal and scope defined (`oak` v1.0)
- [x] Requirements and acceptance criteria documented (`ROADMAP.md`, `TASKS.md`)
- [x] Architecture and technology selected (zero-build vanilla HTML/CSS/ES modules + `IndexedDB` + `node --test`)
- [x] Implementation completed (`FEATURE-001` through `FEATURE-010`)
- [x] Automated tests and verification established (`tests/feature-001-schema.test.js` through `tests/feature-010-canvas-subgroups-inspector.test.js`)

## Current State

All v1.0 deliverables plus `FEATURE-005` through `FEATURE-010` are implemented modularly under `src/` with zero backend, zero external AI APIs, and zero build step:
- Recursive Oak Tree (`oak` with `parentId: null` → `PAGE` Acorns → 4 `VIEW` Acorns → content Acorns) with `parentId` and `children[]` tracked on every non-root node and cross-page per-`VIEW` guidelines in `root.guidesByView`.
- Strict 1:1 Leaf ACORN rule for atomic HTML primitives and default Container Acorn architecture (`type: "group"`, `widgetRole`, `isLeafAcorn === false`) for composite widgets (`nav`, `accordion`, `beforeafter`, `carousel`, `product`, `tabs`, `pricing`, `testimonials`, `countdown`, `alert`), using nested sub-group Containers for repetitive items (`carousel`, `accordion`, `beforeafter`, `tabs`, `pricing`, `testimonials`, `countdown`) and real `<select>` / `onClickAction` child Acorns (`product`, `alert`), fully reconstructable via `setContainerWidgetRole()` and `appendCompositeItem()`.
- Interactive `#ruler-top` / `#ruler-left` guideline creation/dragging/deletion + `showViewContextMenu()` + `showGuideContextMenu()` (`src/ui/canvasStage.js`, `src/ui/contextMenu.js`) with snap integration in `computeSmartGuides()`.
- Studio-wide `renderImageField()` (URL + Upload/Replace + Edit Image) powering the offline HTML5 `<canvas>` modal Image Editor (`src/ui/imageEditorModal.js` with Crop + aspect presets, Resize, Straighten/Rotate/Flip, WebP/PNG/JPEG + Quality KB/MB readout, Flood-fill BG Remover + Restore, Spot Heal, Auto-Enhance, Color/Blur/Vignette/Corners/Shadow, and CORS guard).
- Site Map `PAGE` right-click context menu (`Open`, `Rename`, `Duplicate`, `Set as Home`, `Copy/Paste Page Style`, `Export Page HTML`, `Delete`) and expanded `PAGE` Inspector (`Layout & Structure`, `Background & Surface`, `Typography Defaults`, `SEO, Favicon & Meta`) compiled cleanly in `previewBuilder.js` and `staticExporter.js`.
- Reorganized `#tool-dock`, `#fly-colors` Color Palette & Mixer (`src/ui/colorPalette.js`), `#fly-buttons` (`solid`, `outline`, `ghost`, `pill`, `icon`, `submit`, `themetoggle`), `#fly-table` `8 × 8` grid picker & 5 themes, floating Acorn context menu (`src/ui/contextMenu.js`), Global Master sync, starter templates, and Tier A/B capabilities.

## Blockers / Open Questions
_None._

## Session Handoff
> Use `git log -n 5 --oneline` and `git diff --stat` for detailed file history; keep this section concise.
- **Last outcome:** Completed and verified `FEATURE-010` (recursive canvas sub-group rendering + `carousel`/`tabs` active canvas previews, focused Container properties when nothing inside is selected, top-of-Properties `Widget Guide & Items` manager with item reorder/duplicate/visibility/lock/delete/preview, and light-blue behavioral overflow notice; `51/51` tests passing).
- **Test status:** `export PATH="/opt/homebrew/bin:$PATH" && find src -name '*.js' -exec node --check {} + && node --test tests/feature-*.test.js` passed (51/51) on 2026-12-04.
- **Decisions:** Added recursive `renderContainerInnerChildren()` preview rendering and `isBehavioralOverflowScope()` (`src/ui/canvasStage.js`), `findNodeInActiveView()` + multi-`VIEW` container child item CRUD (`src/core/state.js`), and unified focused Container property fallback cleanly inside `renderInspector()` (`src/ui/inspector.js`).
- **Next action:** Launch via static server (`python3 -m http.server 8080` and open `/src/index.html`) for interactive browser verification or start next feature backlog when requested.

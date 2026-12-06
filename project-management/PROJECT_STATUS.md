# Project Status

## Snapshot
- **Project:** oak
- **Overall status:** v1.0 Verified (`FEATURE-001` through `FEATURE-013` implemented and tested)
- **Current phase:** v1.0 Complete — Ready for interactive browser use or v1.5 planning
- **Current focus:** Kestrel Audit Pass 1 (Studio grandchild `FOCUS ->`, bound `nav` container reconciliation, `flex-col` container reflow, `<form>` semantic tag, global footer `y`-clamping, disabled `+ Group`, SVG `data:` URI normalization) & Pass 2 (nav popover positioning, automatic Dark Mode tokens + modal/backdrop stacking, hidden non-`<dialog>` modal targets, Countdown/Pricing/Testimonials/SVG/Hero/About-gradient compiler fixes, independent `nav_sidebar`) verified
- **Last updated:** 2026-12-06
- **Last commit:** `d6c11a5` (Pass 2 commit pending)
- **Last test run:** `find src scripts tests -name '*.js' -o -name '*.mjs' | xargs node --check && node --test tests/feature-*.test.js && node scripts/studio-e2e-audit.mjs` (PASS: `79/79` unit tests + `162/162` Chrome E2E checks passed, 0 failed) on 2026-12-06

## Progress
- [x] Initial folder and README structure created
- [x] Project-management files created
- [x] Progressive-disclosure `AGENTS.md` and Fast Track workflow configured
- [x] Git repository initialized (`main`)
- [x] Project goal and scope defined (`oak` v1.0)
- [x] Requirements and acceptance criteria documented (`ROADMAP.md`, `TASKS.md`)
- [x] Architecture and technology selected (zero-build vanilla HTML/CSS/ES modules + `IndexedDB` + `node --test`)
- [x] Implementation completed (`FEATURE-001` through `FEATURE-012`)
- [x] Automated tests and verification established (`tests/feature-001-schema.test.js` through `tests/feature-015-pass2-compiler-darkmode.test.js`)

## Current State

All v1.0 deliverables plus `FEATURE-005` through `FEATURE-012` are implemented modularly under `src/` with zero backend, zero external AI APIs, and zero build step:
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
- **Last outcome:** Completed and verified `FEATURE-012` (unified 3-stage compiler in `src/compiler/`: `reconciler.js`, `irBuilder.js`, `cssEmitter.js`, `htmlEmitter.js`, `index.js`; refactored `staticExporter.js` to export HTML + layered `styles.css` + `oak.js` and `previewBuilder.js` to render exact compiled output inside `<iframe srcdoc>`; `59/59` tests passing).
- **Test status:** `export PATH="/opt/homebrew/bin:$PATH" && find src -name '*.js' -exec node --check {} + && node --test tests/feature-*.test.js` passed (59/59) on 2026-12-04.
- **Decisions:** Extracted shared 3-stage `OakIR` compilation pipeline guaranteeing freeform absolute parity, `@layer reset, tokens, base, components, responsive, overrides;`, semantic class deduplication, zero orphaned selectors (skipping semantic-widget-consumed internals and emitting modal targets natively), and unified preview/export fidelity.
- **Next action:** Launch via static server (`python3 -m http.server 8080` and open `/src/index.html`) for interactive browser verification or start next feature backlog when requested.

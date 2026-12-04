# FEATURE-005 — Nested Acorn Layout Rules, Tabbed Full Inspector, Modern CSS Export & Dedicated Navigation System

## Scope (Fast Track)
- Nested Acorn Resizing & Positioning Rule: Container `layout` (`freeform`, `flex-row`, `flex-col`, `grid`, padding, gap, alignItems, justifyContent, gridCols) and child `sizing` (`widthMode`, `heightMode`) with live recursive reflow on `setAcornBox()`, `makeResizable()`, `makeScopeResizable()`, and `updateAcornProp()`.
- Tabbed Right Panel (`Properties` | `Navigation`) with collapsible sections for Layout & Units (`px`, `%`, `cqi`, `clamp`, `dvh`), Typography & Color, Box & Effects, and HTML Attributes & Sync, propagating all non-layout properties across all 4 `VIEW`s.
- Modern CSS compiler (`staticExporter.js`, `previewBuilder.js`, `Responsive Map`) emitting `display: flex`, `display: grid`, `container-type: inline-size`, `rem`, `clamp()`, `cqi`, `dvh`, `min()`, and CSS Anchor Positioning (`anchor-name` / `position-anchor` with fallback), keeping `position: absolute` only for `freeform` artboards.
- Dedicated Navigation System (`project.navigation` single source of truth, `Navigation` flyout presets in `#tool-dock`, full menu editor in Right Panel `Navigation` tab, and canvas/preview/static `<nav>` rendering with `⋯` Three-Dots / `☰` Hamburger / Bottom Tabs).

## Tasks
- [x] `src/core/constants.js` & `src/core/schema.js` — `layout`, `sizing`, `unitMode`, `reflowContainerChildren()`, `project.navigation`, and `"nav"` element type.
- [x] `src/core/oakFile.js` & `src/core/state.js` — normalize `layout`/`sizing`/`navigation`, cross-`VIEW` sync for all new non-layout properties, and `updateContainerLayout()` / `updateChildSizing()`.
- [x] `src/index.html`, `src/styles/studio.css`, `src/ui/inspector.js`, `src/ui/navigationPanel.js`, `src/ui/renderElement.js`, `src/ui/canvasStage.js`, `src/ui/leftPanel.js`, `src/main.js`.
- [x] `src/compiler/staticExporter.js`, `src/compiler/previewBuilder.js`, `src/ui/modals.js`.
- [x] `tests/feature-005-layout-nav.test.js` — unit tests for nested resize/reflow, cross-VIEW property sync, modern CSS export, and semantic `<nav>`.

## Verification Criteria
- `export PATH="/opt/homebrew/bin:$PATH" && node --test tests/*.test.js && for f in src/**/*.js; do node --check "$f"; done` — **PASS** (23/23 tests passed on 2026-12-03).

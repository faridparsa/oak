# Project Status

## Snapshot
- **Project:** oak
- **Overall status:** v1.0 Verified (FEATURE-001 through FEATURE-006 implemented and tested)
- **Current phase:** v1.0 Complete — Ready for interactive browser use or v1.5 planning
- **Current focus:** FEATURE-006 (Studio UX, Context Menu, Navigation Overhaul, Tier A Capabilities & Tier B Widgets) verified
- **Last updated:** 2026-12-03
- **Last commit:** `2b180a9` (FEATURE-006 commit pending)
- **Last test run:** `export PATH="/opt/homebrew/bin:$PATH" && node --test tests/feature-*.test.js && find src -name '*.js' -exec /opt/homebrew/bin/node --check {} +` — PASS (30/30 tests passed, 0 failed; all `src/**/*.js` and `buildPreviewTabHtml()` inline `<script>` syntax checks OK) on 2026-12-03

## Progress
- [x] Initial folder and README structure created
- [x] Project-management files created
- [x] Progressive-disclosure `AGENTS.md` and Fast Track workflow configured
- [x] Git repository initialized (`main`)
- [x] Project goal and scope defined (`oak` v1.0)
- [x] Requirements and acceptance criteria documented (`ROADMAP.md`, `TASKS.md`)
- [x] Architecture and technology selected (zero-build vanilla HTML/CSS/ES modules + `IndexedDB` + `node --test`)
- [x] Implementation completed (`FEATURE-001` through `FEATURE-006`)
- [x] Automated tests and verification established (`tests/feature-001-schema.test.js`, `tests/feature-002-studio-state.test.js`, `tests/feature-003-004-sync-export.test.js`, `tests/feature-005-layout-nav.test.js`, `tests/feature-006-ux-widgets-nav.test.js`)

## Current State

All v1.0 deliverables plus `FEATURE-005` and `FEATURE-006` are implemented modularly under `src/` with zero backend, zero external AI APIs, and zero build step:
- Recursive Oak Tree (`oak` with `parentId: null` → `PAGE` Acorns → 4 `VIEW` Acorns → content Acorns) with `parentId` and `children[]` tracked on every non-root node.
- Strict 1:1 Leaf ACORN rule (`x: 0, y: 0, width: parent.width, height: parent.height`) and nested Container Acorn `layout` (`freeform`, `flex-row`, `flex-col`, `grid`, `masonry`) + child `sizing` (`fixed`, `fill`, `percent`, `cqi`, `dvh`) with live reflow on canvas/inspector resize.
- Floating right-click context menu (`src/ui/contextMenu.js`), `Cmd/Ctrl+D` duplication, Copy/Paste style, Global Master sync (`isGlobal`), Page starter templates (`Blank`, `Portfolio Gallery`, `Restaurant Menu`, `Contact`), Page duplication, Per-PAGE SEO + `sitemap.xml`, `assets/` `data:` URI bundling, Lightbox, Working `<form>`, Hover/Scroll Reveal, and Tier B widgets (`accordion`, `beforeafter`, `carousel`, `themetoggle`, `product` + Bag Drawer).
- Tabbed Right Panel (`Properties` with collapsible Layout & Units, Typography & Color, Box & Effects, HTML Attributes & Sync, and inline editable `nav` controls; `Navigation` tab managing `project.navigation` menus with `autoSyncPages`, `>6` item badge, `drawer`/`dots`/`bottom-tabs` mobile modes, and 1-level dropdowns).
- Modern CSS compiler (`staticExporter.js`, `previewBuilder.js`, `Responsive Map`) emitting `display: flex`, `display: grid`, `column-count` masonry, `container-type: inline-size`, `rem`, `clamp()`, `cqi`, `dvh`, `min()`, CSS Anchor Positioning (`anchor-name` / `position-anchor` with fallback), `:root.oak-dark` variables, and semantic `<nav>`.

## Blockers / Open Questions
_None._

## Session Handoff
> Use `git log -n 5 --oneline` and `git diff --stat` for detailed file history; keep this section concise.
- **Last outcome:** Completed and verified `FEATURE-006` (preview normal fallback, directly editable `nav` Acorn, right-click context menu, navigation overhaul, Tier A capabilities, and Tier B interactive widgets + Bag Drawer; `30/30` tests passing).
- **Test status:** `export PATH="/opt/homebrew/bin:$PATH" && node --test tests/feature-*.test.js && find src -name '*.js' -exec /opt/homebrew/bin/node --check {} +` passed (30/30) on 2026-12-03.
- **Decisions:** Normalized navigation menus in-place inside `ensureProjectNavigation()` (`src/core/schema.js`) so live panel/caller menu references stay synchronized when `syncAutoMenusWithPages()` updates `items`; exported `applyPageTemplate` on `StudioState`.
- **Next action:** Launch via static server (`python3 -m http.server 8080` and open `/src/index.html`) for interactive visual inspection or begin v1.5 backlog items when requested.

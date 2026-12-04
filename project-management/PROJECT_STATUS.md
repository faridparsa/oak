# Project Status

## Snapshot
- **Project:** oak
- **Overall status:** v1.0 Verified (FEATURE-001 through FEATURE-005 implemented and tested)
- **Current phase:** v1.0 Complete — Ready for interactive browser use or v1.5 planning
- **Current focus:** FEATURE-005 (Nested Acorn Layout Rules, Tabbed Full Inspector, Modern CSS Export & Dedicated Navigation System) verified
- **Last updated:** 2026-12-03
- **Last commit:** `3a5d485` (FEATURE-005 commit pending)
- **Last test run:** `export PATH="/opt/homebrew/bin:$PATH" && node --test tests/*.test.js && for f in src/**/*.js; do node --check "$f"; done` — PASS (23/23 tests passed, 0 failed; all JS syntax checks OK) on 2026-12-03

## Progress
- [x] Initial folder and README structure created
- [x] Project-management files created
- [x] Progressive-disclosure `AGENTS.md` and Fast Track workflow configured
- [x] Git repository initialized (`main`)
- [x] Project goal and scope defined (`oak` v1.0)
- [x] Requirements and acceptance criteria documented (`ROADMAP.md`, `TASKS.md`)
- [x] Architecture and technology selected (zero-build vanilla HTML/CSS/ES modules + `IndexedDB` + `node --test`)
- [x] Implementation completed (`FEATURE-001` through `FEATURE-005`)
- [x] Automated tests and verification established (`tests/feature-001-schema.test.js`, `tests/feature-002-studio-state.test.js`, `tests/feature-003-004-sync-export.test.js`, `tests/feature-005-layout-nav.test.js`)

## Current State

All v1.0 deliverables plus `FEATURE-005` are implemented modularly under `src/` with zero backend, zero external AI APIs, and zero build step:
- Recursive Oak Tree (`oak` with `parentId: null` → `PAGE` Acorns → 4 `VIEW` Acorns → content Acorns) with `parentId` and `children[]` tracked on every non-root node.
- Strict 1:1 Leaf ACORN rule (`x: 0, y: 0, width: parent.width, height: parent.height`) and nested Container Acorn `layout` (`freeform`, `flex-row`, `flex-col`, `grid`) + child `sizing` (`fixed`, `fill`, `percent`, `cqi`, `dvh`) with live reflow on canvas/inspector resize.
- Tabbed Right Panel (`Properties` with collapsible Layout & Units, Typography & Color, Box & Effects, HTML Attributes & Sync; `Navigation` tab managing `project.navigation` menus, orientation, sticky, mobile `⋯` / `☰` / bottom-tabs, CTA, and 1-level dropdowns).
- Modern CSS compiler (`staticExporter.js`, `previewBuilder.js`, `Responsive Map`) emitting `display: flex`, `display: grid`, `container-type: inline-size`, `rem`, `clamp()`, `cqi`, `dvh`, `min()`, CSS Anchor Positioning (`anchor-name` / `position-anchor` with fallback), and semantic `<nav>`.

## Blockers / Open Questions
_None._

## Session Handoff
> Use `git log -n 5 --oneline` and `git diff --stat` for detailed file history; keep this section concise.
- **Last outcome:** Completed and verified `FEATURE-005` (nested Acorn layout/sizing live reflow, tabbed `Properties | Navigation` right panel, modern CSS compiler, and dedicated Navigation system; `23/23` tests passing).
- **Test status:** `export PATH="/opt/homebrew/bin:$PATH" && node --test tests/*.test.js && for f in src/**/*.js; do node --check "$f"; done` passed (23/23) on 2026-12-03.
- **Decisions:** Added `reflowContainerChildren()` inside `setAcornBox()` (`src/core/schema.js`) so canvas drag-resize, Inspector inputs, and `VIEW` sync share one layout reflow engine; kept `position: absolute` only for `freeform` artboards.
- **Next action:** Launch via static server (`python3 -m http.server 8080` and open `/src/index.html`) for visual verification or start v1.5 backlog items when requested.

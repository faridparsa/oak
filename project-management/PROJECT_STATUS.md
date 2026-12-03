# Project Status

## Snapshot
- **Project:** oak
- **Overall status:** v1.0 Verified (FEATURE-001 through FEATURE-004 implemented and tested)
- **Current phase:** v1.0 Complete — Ready for interactive browser use or v1.5 planning
- **Current focus:** All v1.0 features verified (`FEATURE-001`, `FEATURE-002`, `FEATURE-003`, `FEATURE-004`)
- **Last updated:** 2026-12-03
- **Last commit:** `5eb55cd` (Container child sync fix commit next)
- **Last test run:** `node --test tests/*.test.js && for f in src/**/*.js; do node --check "$f"; done` — PASS (17/17 tests passed, 0 failed; all JS syntax checks OK) on 2026-12-03

## Progress
- [x] Initial folder and README structure created
- [x] Project-management files created
- [x] Progressive-disclosure `AGENTS.md` and Fast Track workflow configured
- [x] Git repository initialized (`main`)
- [x] Project goal and scope defined (`oak` v1.0)
- [x] Requirements and acceptance criteria documented (`ROADMAP.md`, `TASKS.md`)
- [x] Architecture and technology selected (zero-build vanilla HTML/CSS/ES modules + `IndexedDB` + `node --test`)
- [x] Implementation completed (`FEATURE-001` through `FEATURE-004`)
- [x] Automated tests and verification established (`tests/feature-001-schema.test.js`, `tests/feature-002-studio-state.test.js`, `tests/feature-003-004-sync-export.test.js`)

## Current State

All v1.0 deliverables are implemented modularly under `src/` with zero backend, zero external AI APIs, and zero build step:
- Recursive Oak Tree (`oak` with `parentId: null` → `PAGE` Acorns → 4 `VIEW` Acorns → content Acorns) with `parentId` and `children[]` tracked on every non-root node.
- Strict 1:1 Leaf ACORN rule (`x: 0, y: 0, width: parent.width, height: parent.height`) with direct inline and Inspector editing on the `PAGE` without `FOCUS`ing.
- Studio UI (`src/index.html`), excluding Quiet Q&A and deferred tools (`Crop`, `Eyedropper`, `Freehand Brush`), with `Home` `PAGE` open in `NORMAL VIEW` and `Ruler` `OFF` by default.
- Responsive 4-`VIEW` sync (`Sync`, `Sync current view`, Responsive Map), Zoomable Site Map + Container `FOCUS`/`GO BACK`, Synced Components (+ `Unlink`), Dual Page Linking, live new-tab `PREVIEW`, `IndexedDB` auto-save + `.oak` JSON import/export, and static multi-page HTML/CSS `.zip` export.

## Blockers / Open Questions
_None._

## Session Handoff
> Use `git log -n 5 --oneline` and `git diff --stat` for detailed file history; keep this section concise.
- **Last outcome:** Fixed recursive Container Acorn child resize/reflow during `VIEW` sync (`layoutContainerChildrenForWidth` in `src/core/state.js`) with regression test (`17/17` tests passing).
- **Test status:** `node --test tests/*.test.js` passed (17/17) and `node --check` passed on all `src/**/*.js` files on 2026-12-03.
- **Decisions:** Pure JS CRC-32 Store `.zip` writer (`src/compiler/zipWriter.js`) for offline zero-dependency static site downloads; Quiet Q&A and deferred v1.5 tools excluded from v1.0.
- **Next action:** Launch via static server (`python3 -m http.server 8080` and open `/src/index.html`) for visual verification or start v1.5 backlog items when requested.

# FEATURE-003 — Responsive Sync, Site Map, Focus, Components & Dual Page Linking

## Scope (Fast Track)
- Immediate add/delete sync across all 4 `VIEW`s (`mobile`, `normal`, `wide`, `xwide`) with independent per-`VIEW` visibility.
- `Sync` (from `NORMAL VIEW`), `Sync current view` (from active `VIEW`), and `Responsive Map` 4-viewport analyzer.
- Zoomable `Site Map` (live mini-previews, add/delete `PAGE`s, direct page-to-page Quick Link) + animated `FOCUS` / `GO BACK` for Container Acorns.
- `Components` tab (**Synced** across `PAGE`s by default + `Unlink`) and Inspector `Link to Page Acorn` dropdown.

## Tasks
- [x] Multi-view add/delete sync, `syncAllPagesFromView`, `buildResponsiveSiteAnalysis`, and component sync in `src/core/state.js`.
- [x] Zoomable `Site Map` with direct Quick Link & `FOCUS`/`GO BACK` animations in `src/ui/canvasStage.js`.
- [x] `Responsive Map` modal in `src/ui/modals.js`.
- [x] `tests/feature-003-004-sync-export.test.js` — Automated verification of sync, components, responsive rules, and linking.

## Verification Criteria
- `node --test` passes all `FEATURE-003` assertions with 0 failures.

# FEATURE-001 — Core Oak Recursive Schema, 1:1 Leaf ACORN & Persistence

## Scope (Fast Track)
- Recursive Oak Tree schema (`oak` with `parentId: null` → `PAGE` Acorns → 4 `VIEW` Acorns: `mobile`, `normal`, `wide`, `xwide` → content Acorns; every non-root node tracks `parentId` and `children[]`).
- Default project initialization: one blank `Home` `PAGE` open in `NORMAL` (`normal`) `VIEW`, `rulerEnabled: false`.
- **1:1 Leaf ACORN Rule:** Every HTML element lives inside a Leaf ACORN at `100% × 100%` (`x: 0, y: 0, width: parent.width, height: parent.height`).
- `IndexedDB` debounced auto-save + `.oak` JSON export/import with validation and tree re-linking.

## Tasks
- [x] `src/core/constants.js` — viewport specs, grid size (`16`), and v1.0 HTML element catalog (excluding deferred Crop, Eyedropper, Freehand Brush).
- [x] `src/core/schema.js` — Oak tree builders, `linkAcornTree`, `validateOakProject`, 1:1 Leaf ACORN helpers, and page/container helpers.
- [x] `src/core/oakFile.js` — `.oak` JSON serialize/export and parse/import with validation.
- [x] `src/storage/indexedDbStore.js` — `IndexedDB` auto-save store and debounced saver.
- [x] `tests/feature-001-schema.test.js` — `node --test` unit tests covering tree linking, 1:1 Leaf ACORN invariants, `.oak` roundtrip/validation, and auto-save/IndexedDB store behavior.

## Verification Criteria
- `node --test tests/feature-001-schema.test.js` — **PASS** (6/6 tests passed on 2026-12-03).

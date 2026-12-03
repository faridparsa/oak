# FEATURE-002 — Studio Shell, Left Dock, Device Mockups, Precision Controls, Layers & Inspector

## Scope (Fast Track)
- 4-column studio shell (`src/index.html`, `src/styles/studio.css`, `src/main.js`, `src/ui/*`).
- Left tool dock: `+Acorn` at top + all basic HTML elements (Typography, Boxes/Shapes, Media & Embeds, Forms & Inputs, Button, Link, Table). Deferred tools (`Crop`, `Eyedropper`, `Freehand Brush`) excluded.
- Device mockups (`iPhone`, `iPad`, `MacBook`, `iMac`) + `Expand`/`Collapse` + `MOVE`/`HAND` + zoom/pan.
- Precision controls: 8-handle resize, rotation, `16px` grid + `Alt` bypass, smart alignment guides, keyboard arrow-key nudging (`1px` / `Shift` `16px`), toggleable `px` `Ruler` (`OFF` by default).
- Direct double-click inline editing and Inspector property editing on **1:1 Leaf ACORN**s without `FOCUS`ing.
- Left panel `Layers` (expand/collapse `▸`/`▾`, drag-and-drop priority, `▲`/`▼` buttons, visibility per `VIEW`, lock) + `History` undo/redo.
- Right Inspector (**no Quiet Q&A**): Layering (`Forward`, `Backward`, `To Front`, `To Back`), Position (`Left`, `Top`, `Center`, `Middle`, `Right`, `Bottom`), geometry/opacity, HTML properties, Page Acorn properties, `.oak` JSON import/export + IndexedDB auto-save indicator.

## Tasks
- [x] `src/core/state.js` — Studio state store, history, layer ordering, alignment, arrow-key nudging, smart guide math, grouping, multi-view sync, components, and responsive map analysis.
- [x] `src/styles/studio.css` — Modular dark studio stylesheet.
- [x] `src/ui/renderElement.js` — Shared HTML element visual renderer.
- [x] `src/ui/contextBar.js`, `src/ui/leftPanel.js`, `src/ui/inspector.js`, `src/ui/canvasStage.js`, `src/ui/modals.js`.
- [x] `src/index.html` & `src/main.js` — Studio shell, keyboard shortcuts, `.oak` file I/O, and IndexedDB auto-save wiring.
- [x] `tests/feature-002-studio-state.test.js` — Unit tests for state mutations, nudging, layering, alignment, grouping, history, and HTML shell verification.

## Verification Criteria
- `node --test tests/*.test.js` — **PASS** (16/16 tests passed on 2026-12-03).

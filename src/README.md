# Source Code

## Purpose

Contains the zero-build, local-first **oak** web studio implementation using native HTML, CSS, and ES modules.

## Contents

| Name | Description |
|---|---|
| `index.html` | Main 4-column studio shell (`+Acorn`, HTML element dock, device mockups, Layers/Components/History, Right Inspector). |
| `main.js` | Studio controller, keyboard shortcuts (`1px`/`16px` arrow nudging, `V`/`H`, undo/redo), clipboard paste, `.oak` I/O, and IndexedDB bootstrap. |
| `core/constants.js` | Viewport presets (`mobile`, `normal`, `wide`, `xwide`), `16px` grid constant, and v1.0 HTML element templates. |
| `core/schema.js` | Recursive Oak Tree (`oak` → `PAGE` → 4 `VIEW`s → Acorns), `parentId`/`children[]` linking, validation, and 1:1 Leaf ACORN helpers. |
| `core/oakFile.js` | `.oak` v1 JSON serialization, normalization, and validation on import/export. |
| `core/state.js` | Studio state store, history, smart guides, alignment, layer ordering, multi-view sync, components, and Responsive Map analyzer. |
| `storage/indexedDbStore.js` | Local-first `IndexedDB` persistence (`oak_studio_db`) and debounced auto-saver. |
| `ui/renderElement.js` | Shared DOM renderer for v1.0 HTML element visuals, button variants, table themes, inline SVGs, and escaping. |
| `ui/icons.js` | Shared monochrome 1.8px-stroke SVG icon set (`ICONS`) used across dock, tree, inspector, and toolbars. |
| `ui/colorPalette.js` | Color picking, RGB Mixer, 5-step tint/harmony generator, and `#fly-colors` popover controls. |
| `ui/contextBar.js` | Dynamic context bar for tool hints, rotation, alignment, grouping, and duplication/deletion. |
| `ui/contextMenu.js` | Floating right-click context menus for canvas Acorns, left-tree rows, Site Map PAGE cards, active VIEW canvas, and ruler guides. |
| `ui/imageEditorModal.js` | Offline HTML5 `<canvas>` modal Image Editor (`Crop`, `Resize`, `Rotate/Flip`, `WebP/PNG/JPEG`, flood-fill `BG Remover`, `Spot Heal`, `Auto-Enhance`, filters, CORS guard). |
| `ui/leftPanel.js` | Left panel tabs (`Acorns` expand/collapse + inline rename + drag-and-drop, `Saved Acorns`, `History`). |
| `ui/inspector.js` | Right panel `Properties` tab (collapsible Layout & Units, Typography & Color, Box & Effects, HTML Attributes & Sync). |
| `ui/navigationPanel.js` | Right panel `Navigation` tab for single-source-of-truth menu, dropdown, orientation, and mobile collapse management. |
| `ui/canvasStage.js` | Center stage with device mockups, Expand/Collapse, 8-handle resize, rotation, inline editing, interactive ruler guidelines, Site Map, and Focus/Go Back transitions. |
| `ui/modals.js` | Responsive Map 4-viewport analyzer modal and Static HTML/CSS `.zip` Export modal. |
| `compiler/reconciler.js` | Stage 1 cross-`VIEW` Acorn reconciler (`reconcileProject`) unwrapping 1:1 leaves and tracking `presentIn`. |
| `compiler/irBuilder.js` | Stage 2 typed `OakIR` builder (`buildOakIR`) with token extraction, appearance deduplication, and sparse VIEW diffs. |
| `compiler/cssEmitter.js` | Stage 3a `@layer` CSS emitter (`emitStylesCss`) using logical properties and Baseline 2024–2026 primitives. |
| `compiler/htmlEmitter.js` | Stage 3b semantic HTML5 + progressive-enhancement `oak.js` runtime emitter (`emitPagesAndRuntime`). |
| `compiler/index.js` | Unified 3-stage compiler entrypoint (`compileProject`) shared by preview and static export. |
| `compiler/previewBuilder.js` | Live new-tab `PREVIEW` generator rendering compiled `compileProject()` output inside a sandboxed `<iframe srcdoc>`. |
| `compiler/staticExporter.js` | Packages compiled multi-page HTML, layered `styles.css`, `oak.js`, `assets/`, `sitemap.xml`, and `robots.txt`. |
| `compiler/zipWriter.js` | Zero-dependency PKZIP (CRC-32 Store) binary archive writer. |
| `styles/studio.css` | Dark studio theme, device bezels, rulers, handles, and modal styling. |

## Navigation

- **Back to parent:** [Project Root](../README.md)

## Notes

All modules run directly in modern browsers without a bundler (`python3 -m http.server` + `/src/index.html`) and are tested via `node --test tests/*.test.js`.

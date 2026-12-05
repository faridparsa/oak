# Task Queue

[Back to project root](../README.md)

Move tasks between sections as work changes. Keep tasks small, actionable, and verifiable. Only mark a task Done after relevant tests/checks pass and `Last test run` is recorded in `PROJECT_STATUS.md`.

## In Progress
_None._

## Next
_None — v1.0 core studio and exporter complete._

## Backlog
- [ ] Post-v1.0: Crop, Eyedropper, Freehand Brush (v1.5).

## Blocked
_None._

## Done
- [x] Create initial folder and documentation structure.
- [x] Initialize Git repository (`main`) and populate `README.md`, `ROADMAP.md`, `TASKS.md`, `PROJECT_STATUS.md` for **oak** (Phase 0).
- [x] **FEATURE-001**: Implement core Oak recursive schema, 1:1 Leaf ACORN helpers, IndexedDB auto-save, and `.oak` JSON import/export (`node --test tests/*.test.js` — 16/16 passed).
- [x] **FEATURE-002**: Build modular Studio shell (`src/index.html`, `src/styles/studio.css`, `src/ui/`), left dock (`+Acorn` + basic HTML elements), device mockups + Expand/Collapse, MOVE/HAND, precision controls, arrow-key nudging, Layers panel (expand/collapse + drag-and-drop), and Right Inspector (without Quiet Q&A).
- [x] **FEATURE-003**: Implement responsive 4-VIEW sync (`Sync`, `Sync current view`, Responsive Map), Zoomable Site Map + Container FOCUS/GO BACK, Synced Components (+ Unlink), and dual Page Linking (Inspector + Site Map).
- [x] **FEATURE-004**: Implement live new-tab PREVIEW and static multi-page HTML/CSS `.zip` compiler/exporter.
- [x] **FEATURE-005**: Implement Nested Acorn Layout Rules (`freeform`, `flex-row`, `flex-col`, `grid`, child `sizing`), Tabbed Full Inspector (`Properties` | `Navigation`), Modern CSS Export (`flex`, `grid`, `container-type`, `rem`, `clamp()`, `cqi`, `dvh`, CSS Anchor Positioning), and Dedicated Navigation System (`23/23` tests passing).
- [x] **FEATURE-006**: Implement Preview unsynced `VIEW` fallback & `.oak` import reload parity, inline editable `nav` Acorn, floating right-click context menu (`src/ui/contextMenu.js`), Navigation overhaul (`autoSyncPages`, `>6` badge, `drawer` mobile nav, `scroll-padding-top`, `aria-current`), Tier A capabilities (Lightbox, Masonry, Hover/Reveal, `<form>`, `assets/` `data:` URI bundler, Focal Point & rich text, Global Master `isGlobal`, starter templates & PAGE duplicate, Per-PAGE SEO + `sitemap.xml`), and Tier B widgets (`accordion`, `beforeafter`, `carousel`, `themetoggle`, `product` + Bag Drawer) (`30/30` tests passing).
- [x] **FEATURE-007**: Reorganize `.tool-dock` (remove standalone Link, move Navigation & Widgets above Text), add `#fly-colors` Color Palette & Mixer (`src/ui/colorPalette.js`), add `#fly-buttons` variants (`solid`, `outline`, `ghost`, `pill`, `icon`, `submit`, plus `themetoggle`), add `#fly-table` `8 × 8` hover/drag dimension picker + 5 `tableTheme` presets, add `menu.includeThemeToggle` + `"+ Add Dark Mode Toggle"`, add `convertAcornToEditableContainer()` for composite Acorns across all 4 `VIEW`s, and extend double-click inline editing (`36/36` tests passing).
- [x] **FEATURE-008**: Switch composite widgets (`nav`, `accordion`, `beforeafter`, `carousel`, `product`) to default Container Acorn creation across all 4 `VIEW`s with `widgetRole` compiler support & legacy 1:1 Leaf backwards compatibility, add Site Map `PAGE` right-click context menu & expanded `PAGE` Inspector/compiler settings, and add studio-wide `renderImageField()` + offline HTML5 `<canvas>` modal Image Editor (`41/41` tests passing).
- [x] **FEATURE-009**: Implement Nested Sub-Group Containers (`carousel`, `accordion`, `beforeafter`, real `<select>` child in `product`), in-app widget guides + `appendCompositeItem()`, full Container reconstructability (`setContainerWidgetRole()`, `<select>` options, `button.onClickAction`), 5 new composite widgets (`tabs`, `pricing`, `testimonials`, `countdown`, `alert`), `showViewContextMenu()`, and cross-page per-`VIEW` interactive ruler guidelines (`47/47` tests passing).
- [x] **FEATURE-010**: Implement recursive `renderContainerInnerChildren()` canvas rendering with `carousel`/`tabs` active-item previews, focused Container properties when nothing inside is selected, top-of-Properties `Widget Guide & Items` manager (`preview`, `focus/select`, `up/down`, `rename`, `duplicate`, `visible`, `lock`, `delete`, `+ Add`), and light-blue behavioral widget overflow boundaries (`51/51` tests passing).
- [x] **FEATURE-011**: Fix `syncComponentInstances()` placement preservation, unify studio iconography under `src/ui/icons.js`, add `:hover`/`:focus-visible` visual states & transitions, glassmorphism/filters/gradients/per-side padding, `sticky`/`fixed`/flex-wrap/bounds/`aspectRatio`/grid spans, `project.tokens` `:root` vars, Google Fonts auto `<link>`, semantic tags & `h1`–`h6`, `toggle-modal` triggers, inline `svg` primitive, `#fly-sections` snippets, `prefers-reduced-motion`, SEO `canonicalUrl` + JSON-LD + `robots.txt` + custom code, `runSiteAudit()` in Export modal, and `?` Keyboard Shortcuts modal (`55/55` tests passing).
- [x] **FEATURE-012**: Implement unified 3-stage Oak Compiler (`src/compiler/reconciler.js`, `irBuilder.js`, `cssEmitter.js`, `htmlEmitter.js`, `index.js`) with typed `OakIR` v1, `@layer` CSS cascade layers, Baseline 2024–2026 native primitives (`<details name>`, `<dialog>`, `popover`, CSS Scroll Snap, Anchor Positioning, `animation-timeline: view()`), minimal progressive `oak.js`, and unified `staticExporter.js` + `<iframe srcdoc>` `previewBuilder.js` (`59/59` tests passing).
- [x] **Studio-to-Export E2E Audit & Systemic Parity Fixes**: Build headless Chrome CDP UI-driven E2E harness (`scripts/studio-e2e-audit.mjs`, 138 checks across 3 pages & 5 viewports including `1920px`), fix `previewBuilder.js` `String.prototype.replace` `$'` `srcdoc` bug, add `.oak-tab-panel[hidden] { display: none; }` and `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End` keyboard navigation, remove default `1440px` / `90rem` ceiling & apply `page.background` onto `body`, emit clean kebab-case semantic class names without `oak-acorn` / `oak-container` / unneeded `data-oak-acorn-id`, fix `gridColSpan > 1` width, `menu.sticky` effective positioning, `shadow` / `lineHeight: 1.2` / form / table / `pre-wrap` parity, and `.tm-stage.brush-mode #canvas > *` pointer-events (`61/61` unit tests + `138/138` Chrome E2E checks passing).

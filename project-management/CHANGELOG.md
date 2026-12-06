# Changelog

[Back to project root](../README.md)

Meaningful changes only. Keep entries chronological; do not rewrite old history.

## 2026-12-06

### Fixed (Kestrel Audit Pass 1 & Pass 2)
- **Pass 1 (Studio Canvas, Schema & UX):**
  - Updated `focusSelectedAcorn()` (`src/ui/canvasStage.js`) to push intermediate parent container IDs onto `state.focusStack` when focusing nested grandchild containers (e.g., `Tabs Panel -> Tab 1`).
  - Added `reconcileNavContainerChildren()` (`src/core/schema.js`) preserving `opts.widgetPart`/`opts.navItemId` in `wrapInLeafAcorn()` and reconciling `nav-brand`, `nav-link`, `nav-cta`, and `nav-theme` across all `PAGE`s and `VIEW`s on `syncAutoMenusWithPages()` and `studio.notify("navigation")`.
  - Reflowed focused non-freeform containers on `addHtmlElementAcorn()` and `syncAddAcornToOtherViews()` (`src/core/state.js`), added `"form"` to `SEMANTIC_TAGS` / `SEMANTIC_CONTAINER_TAGS`, bottom-clamped `isGlobal` footers relative to target `VIEW` height in `syncGlobalAcornAcrossPages()`, disabled `#btn-panel-group` unless `selectedIds.length >= 2`, and added `normalizeCssImageUrl()` (`src/ui/renderElement.js`) for raw `data:image/svg+xml` URLs (`tests/feature-014-pass1-studio-fixes.test.js`).
- **Pass 2 (Compiler CSS/HTML, Dark Mode & Sidebar Nav):**
  - Changed horizontal nav `@media (min-width: ${bp + 1}px)` `overflow` from `hidden` to `visible`, unified `.oak-nav-submenu[popover]` anchor rules (`src/compiler/cssEmitter.js`), and added a runtime position guard in `oak.js` (`src/compiler/htmlEmitter.js`) so dropdown popovers stay anchored cleanly beneath triggers.
  - Added `mapThemeAutoColor()` (`src/compiler/irBuilder.js`) plus `--oak-accent-soft` and theme-variable defaults on `.oak-input`, `.oak-table`, `.oak-check`, `.oak-alert`, and page typography (`src/compiler/cssEmitter.js`), moved `#oak-target-backdrop` inside `<main class="oak-page">` with `z-index: 9990` / `9995` modal stacking, and hid `[data-oak-acorn-id]:not(dialog):not(.oak-target-modal-open)` while keeping modal layout geometry (`allowHiddenModal`).
  - Preserved `.oak-countdown` column layout, suppressed Pricing/Testimonials direct-child `inline-size: 100%` / `flex: 1 1 0%` overrides so CSS Grid renders side-by-side on desktop and stacks cleanly on mobile, bound `svg` `block-size`/`max-block-size` inside flow containers, used `min-block-size` without `overflow: clip` on flow Hero containers, and updated `addNavPreset("sidebar")` (`src/core/state.js`) to use a dedicated `nav_sidebar` menu.
- **Visual Verification Polish:**
  - Reconciled legacy nav child ACORNs (`nav-brand`, `nav-link`, `nav-cta`, `nav-theme`) inside `loadProject()` (`src/core/state.js`) and `reconcileNavContainerChildren()` (`src/core/schema.js`) even without explicit `widgetPart` markers, and updated `renderNavMarkup()` (`src/compiler/htmlEmitter.js`) to prefer the authoritative bound menu from `project.navigation` so stale child ACORNs never override active menu brand, links, CTA, or toggles.
  - Added full-page scrollable gradient height computation (`min-block-size: max(100dvh, fullContentHeight)` + `block-size: auto` + `background-size: 100% 100%` on `.page-*` and `background-attachment: fixed; min-block-size: 100dvh;` on `body:has(> .page-*)` + `html { min-block-size: 100%; }`) in `src/compiler/cssEmitter.js`.
  - Added Dark Mode background and descendant text/button contrast rules for `.oak-alert` inside `@layer overrides` (`src/compiler/cssEmitter.js`) so alert titles/copy with inline dark blue colors remain crisp in Dark Mode (`82/82` unit tests + `162/162` Chrome E2E checks passing).

### Fixed (Studio-to-Preview Nav & Sync Parity)
- Fixed `.acorn-group-badge` overlap in `src/ui/canvasStage.js` and `src/styles/studio.css`: removed inline badge positioning so `.acorn-group-badge` sits at `top: -20px; left: 0; opacity: 0; pointer-events: none;` and appears only on `.acorn-group-box.selected` or `:hover`.
- Updated `renderContainerInnerChildren()` in `src/ui/canvasStage.js` to delegate `widgetRole === "nav"` containers directly to `applyHtmlNodeVisual()`, keeping Studio canvas `Top Navbar` live-synced with Navigation Panel edits (`#nav-include-search`, `#nav-add-item`, `#nav-brand`, `#nav-cta-label`) in a 3-column Grid.
- Updated `syncAllPagesFromView()` in `src/core/state.js` to keep horizontal `widgetRole === "nav"` bars compact (`height <= 64px`) instead of stacking children in `MOBILE` VIEW, and replaced flat `y`-sorting with horizontal-band + left-to-right column-cluster ordering (`orderItemsForSync()`) so left-column headings/paragraphs/CTAs stay grouped ahead of adjacent right-column widgets during `Sync`.
- Added 3 unit tests in `tests/feature-013-navigation-v2.test.js` (`69/69` total unit tests passing) and extended `scripts/studio-e2e-audit.mjs` (`151/151` real-Chrome checks passing).

## 2026-12-05

### Added & Refactored (FEATURE-013 — Oak Navigation v2)
- Extended `createDefaultNavigation()` and `ensureProjectNavigation()` (`src/core/schema.js`) with backward-compatible Navigation v2 defaults (`collapseAt: 768`, `includeSearch: false`, `searchPlaceholder: "Search..."`, `mobileCtaPlacement: "header"`) and exposed Breakpoint (`640px`, `768px`, `960px`, `1024px`), `Include Search Bar`, Search Placeholder, and `Mobile CTA Placement` (`header` / `drawer`) controls in `src/ui/navigationPanel.js` while retaining the `> 6` crowding warning.
- Updated `renderNavVisual()` (`src/ui/renderElement.js`) to mirror the 3-column CSS Grid (`auto 1fr auto`) + Flexbox structure (`oak-nav-start`, `oak-nav-center`, `oak-nav-end`), inline desktop search preview, compact mobile search button, `collapseAt`-aware collapsing, and `mobileCtaPlacement` on Studio canvas.
- Refactored `renderNavMarkup()` and `buildOakRuntimeJs()` (`src/compiler/htmlEmitter.js`) to emit a single `<ul class="oak-nav-list">` inside native `<dialog class="oak-nav-drawer">`, `.oak-nav-start`/`.oak-nav-end` slots, `<search class="oak-nav-search">` + compact `.oak-nav-search-btn`, drawer/header CTA handling, `drawer.showModal()` + backdrop/`Escape`/`matchMedia` auto-close above `collapseAt`, and `beforetoggle`/`toggle` `aria-expanded` synchronization on `[popover]` dropdowns.
- Updated `src/compiler/cssEmitter.js` and `src/compiler/irBuilder.js` for hybrid Grid (`auto 1fr auto`) + Flexbox horizontal nav layout (skipping composite `layout` CSS overrides on nav containers), `backdrop-filter: blur(10px)` on `.oak-nav--sticky`, dynamic per-nav `@media (min-width / max-width: collapseAt)` rules with `@starting-style` drawer slide-in and instant `transition: none` desktop snap, and `min-block-size: 44px; min-inline-size: 44px;` interactive touch targets.
- Added `tests/feature-013-navigation-v2.test.js` (`66/66` total unit tests passing; updated `min-inline-size` check in `tests/feature-006-ux-widgets-nav.test.js`) and expanded `scripts/studio-e2e-audit.mjs` (`147/147` real-Chrome checks passing across desktop Grid alignment, mobile `<dialog>` open/`Escape`/`matchMedia` close, search toggle, popover `aria-expanded`, and `44px` tap targets).

### Added & Fixed (Studio-to-Export E2E Audit & Systemic Compiler Parity)
- Added real-browser UI-driven Chrome CDP E2E audit harness `scripts/studio-e2e-audit.mjs` driving Studio strictly via clicks, drags, flyouts, Inspector controls, `FOCUS`/`GO BACK`, Sitemap page creation, 4 `VIEW` pills, `Sync`, live `PREVIEW` `<iframe srcdoc>`, and `.zip` static export across 3 pages and 5 viewports (`390px`, `960px`, `1280px`, `1440px`, `1920px`) — `138/138` checks passing with zero console or runtime errors.
- Fixed `src/compiler/previewBuilder.js` `inlineDocForSrcdoc()` `String.prototype.replace()` `$'` expansion bug (`Subtotal: $'` in `oak.js` injecting trailing HTML inside `<script>`) by using callback replacers so `<iframe srcdoc>` executes `oak.js` reliably without syntax errors.
- Added `.oak-tab-panel[hidden] { display: none; }` (`src/compiler/cssEmitter.js`), roving `tabindex`, and `ArrowRight`/`ArrowLeft`/`ArrowUp`/`ArrowDown`/`Home`/`End` keyboard navigation on `[data-oak-tabs]` (`src/compiler/htmlEmitter.js`), plus updated `dismiss-parent` host lookup cleanly without `.oak-container`.
- Removed the default `1440px` / `90rem` ceiling (`src/core/schema.js`, `src/compiler/reconciler.js`, `src/compiler/cssEmitter.js`) defaulting `page.maxWidth` to `"100%"` and emitting `page.background` onto `body:has(> .page-*)` for full-bleed viewport rendering above `1440px` (verified at `1920px`).
- Replaced `.acorn-<id>` selectors with unique kebab-case semantic class names derived from `node.name` (`allocateInstanceClass()` in `src/compiler/irBuilder.js`), removed redundant `oak-acorn` / `oak-container` classes (using `oak-box-*` for container appearance classes), and restricted `data-oak-acorn-id` attributes strictly to `isModalTarget` elements.
- Fixed Studio-to-Browser parity across `reconciler.js`, `irBuilder.js`, and `cssEmitter.js`: propagated `shadow` on `image`, default `line-height: 1.2` on `heading`, `text-decoration: underline` on `navlink`, default `1px solid` borders on `shape`/`circle`, `white-space: pre-wrap` on `code`, table theme/rounded-corner fidelity, form input/media styling, `overflow: clip` on freeform containers, `menu.sticky` effective sticky geometry + DOM hoisting, and `inline-size: 100%` when `gridColSpan > 1`.
- Fixed `.tm-stage.brush-mode #canvas > * { pointer-events: none !important; }` in `src/styles/studio.css` so active Acorn resize/drag handles no longer intercept clicks when adding elements in `add-acorn` tool mode.
- Updated `tests/feature-012-oak-compiler-ir.test.js` (`61/61` tests passing) and `scripts/benchmark-compiler.mjs` (50/50 = 100% freeform root `<= 1px` parity; exit 0).

## 2026-12-04

### Fixed (Oak Compiler Bounding-Box Parity)
- Ordered freeform DOM nodes visually (`y`, then `x`, with top sticky navs first) in `src/compiler/htmlEmitter.js` and replaced `overflow-x: hidden` with `overflow-x: clip` in `src/compiler/cssEmitter.js` so `position: sticky` headers stay anchored cleanly at `y = 0`.
- Expanded `@layer reset` in `src/compiler/cssEmitter.js` to reset margins across `body, h1, h2, h3, h4, h5, h6, p, pre, figure, blockquote, ul, ol, dl, dd`.
- Clamped freeform boxes and `image` leaves to exact `block-size` in `src/compiler/irBuilder.js`, clipped media containers (`.oak-carousel`, `.oak-beforeafter`, `.oak-product`), fixed `.oak-table` `table-layout: fixed`, and moved `.oak-*` structural defaults into `@layer base` before `.acorn-*` geometry rules so deduplicated classes in `@layer components` never override `display: none`.
- Preserved fallback `normal` grid/coordinate proportions when secondary `VIEW`s are unsynced (`emptyViews`), raising freeform root `<= 1px` parity from 18% (9/50) to 98% (49/50) and cutting mean delta from 163.12px to 23.79px (`60/60` unit tests passing).

### Added & Refactored (FEATURE-012 — Unified 3-Stage Oak Compiler)
- Added `src/compiler/reconciler.js` (`reconcileProject`): Stage 1 reconciler merging all 4 `VIEW` trees (`mobile`, `normal`, `wide`, `xwide`) per `PAGE` by `viewSyncId` (with structural path fallback), unwrapping 1:1 Leaf ACORNs into flat `leaf` nodes, and tracking `presentIn` and `emptyViews`.
- Added `src/compiler/irBuilder.js` (`buildOakIR`): Stage 2 optimizer producing typed `OakIR` (`irVersion: 1`), extracting `:root` tokens + repeated palette/radii/shadows/fonts (`--oak-*`), deduplicating shared appearance styles into `oak-<role>-<n>` semantic classes (`styles.classes` / `classRefs`), and keeping logical spatial geometry (`inline-size`, `block-size`, `inset-inline-start`, `inset-block-start`) + sparse breakpoint diffs in `instanceOverrides`.
- Added `src/compiler/cssEmitter.js` (`emitStylesCss`): Stage 3a layered stylesheet emitter using `@layer reset, tokens, base, components, responsive, overrides;` with deterministic `position: absolute` freeform fidelity, Flex/Grid/`subgrid`/Masonry layouts, `:root[data-theme="dark"]` / `:root.oak-dark`, `interpolate-size: allow-keywords`, Anchor Positioning (`position-try-fallbacks`), CSS Scroll Snap (`::scroll-button()`, `::scroll-marker`), and Scroll-Driven Animations (`animation-timeline: view()`).
- Added `src/compiler/htmlEmitter.js` (`emitPagesAndRuntime`): Stage 3b semantic HTML5 & Baseline 2024–2026 emitter (`<details name="...">`, `<dialog>`, `popover="auto"`, `popovertarget`) plus minimal progressive-enhancement `oak.js`.
- Added `src/compiler/index.js` (`compileProject`) and refactored `src/compiler/staticExporter.js` and `src/compiler/previewBuilder.js` (`<iframe srcdoc>`) behind `compileProject(project)`.
- Added `tests/feature-012-oak-compiler-ir.test.js` (`59/59` total tests passing across all `src/**/*.js` and multi-page sample `.oak` project).

### Added & Fixed (FEATURE-011)
- Fixed `syncComponentInstances()` via `mergeSyncedNode()` (`src/core/state.js`) to share content, role, and non-layout styling while preserving each synced Acorn instance's own `id`, `parentId`, `viewSyncId`, `x`, `y`, `width`, `height`, `zIndex`, `rotation`, `sizing`, `widthPercent`, and `unitMode`, recursively matching existing children by `widgetPart`, `viewSyncId`, or index.
- Unified studio iconography under `src/ui/icons.js` (`ICONS`, 1.8px monochrome stroke SVGs), replacing mismatched emojis and mixed Unicode symbols across `src/index.html` `#tool-dock`, `src/ui/leftPanel.js`, `src/ui/inspector.js`, `src/ui/contextBar.js`, and `src/ui/contextMenu.js`. Added `icons.js` module to `src/ui/`.
- Added visual states (`Normal` / `:hover` / `:focus-visible` overrides + `transitionMs` / `transitionEase`), `backdropBlur`, `filterBlur`, `filterGrayscale`, Container/shape linear gradients (`gradientEnabled`, `gradientStart`, `gradientEnd`, `gradientDir`), and per-side padding (`padTop/Right/Bottom/Left`) across Inspector, Canvas, Preview (`#pv-state-css`), and Static Export (`styles.css`).
- Added positioning (`positionMode`: `flow` / `sticky` / `fixed` + `stickyTop` / `fixedAnchor`), flex `flexWrap`, `minWidth`/`maxWidth`/`minHeight`/`maxHeight`, `aspectRatio`, and grid `gridColSpan`/`gridRowSpan`.
- Added `project.tokens` (`ensureProjectTokens`, `:root` CSS vars, Color Palette swatches & Inspector controls), curated Google Fonts auto `<link>` loading (`CURATED_GOOGLE_FONTS`), and semantic HTML controls (`headingLevel` `h1`–`h6`, `semanticTag`, `ariaLabel`).
- Added `toggle-modal` + `targetAcornId` container modal/drawer runtime trigger (`oak-target-modal-open` + backdrop & `Escape` close), inline `svg` primitive (`SVG_ICON_PRESETS` + XSS-sanitized markup editor), Section Snippets flyout (`#fly-sections`: Hero, Features, FAQ, Footer via `insertSectionSnippet()`), and `@media (prefers-reduced-motion: reduce)`.
- Added SEO `canonicalUrl`, Schema.org JSON-LD (`WebSite`, `Article`, `Product`, `Organization`, `FAQPage`), site/page custom `<head>`/`<body>` injection (`ensureProjectCustomCode`), `robots.txt` export beside `sitemap.xml`, Pre-Export Site Audit (`runSiteAudit()` in Export modal), and Keyboard Shortcuts modal (`#shortcuts-modal`, `#btn-shortcuts`, `?`).
- Added `tests/feature-011-sync-icons-pro-features.test.js` (`55/55` total tests passing; updated `tests/feature-003-004-sync-export.test.js` expected export manifest to include `robots.txt`).

### Added (FEATURE-010)
- Updated `renderContainerInnerChildren()` (`src/ui/canvasStage.js`, `src/styles/studio.css`) to render nested `type === "group"` sub-groups recursively with their styling and inner leaf ACORNs, and added live active-item canvas previews (`_previewIdx || 0`) for `carousel` (active slide + arrows + dots) and `tabs` (interactive tab-bar header + active tab panel).
- Updated `renderInspector()` (`src/ui/inspector.js`) so focusing inside any non-leaf Container with no child selected displays the focused Container's full properties (`Container: <name> Focused`).
- Added open top-of-Properties `Widget Guide & Items` `<details>` manager in Container Properties (`src/ui/inspector.js`, `src/styles/studio.css`) featuring the contextual guide banner, per-item actions (`preview`, `focus/select`, `up/down` reorder, `rename`, `duplicate`, `visible` toggle, `lock` toggle, `delete`), and prominent `+ Add Slide/Item/Tab/Tier/Testimonial` / `+ Add Child ACORN` buttons, backed by `reorderChildItem()`, `duplicateChildItem()`, `deleteChildItem()`, and `toggleChildItemProp()` (`src/core/state.js`) with cross-`VIEW` synchronization.
- Added `isBehavioralOverflowScope()` (`src/ui/canvasStage.js`, `src/styles/studio.css`) switching off-bounds indicators to calm light-blue informational styling (`.is-info`, `ℹ N off-bounds (renders in widget)`) inside behavioral Containers (`carousel`, `tabs`, `accordion`, `pricing`, `testimonials`, `beforeafter`) and `overflow: "hidden" | "auto"` Containers while keeping yellow warnings on `VIEW`s and standard freeform Containers.
- Added `tests/feature-010-canvas-subgroups-inspector.test.js` (`51/51` total tests passing; all `src/**/*.js` syntax checks verified).

### Added (FEATURE-009)
- Refactored repetitive composite widgets (`carousel`, `accordion`, `beforeafter`) in `src/core/state.js`, `src/compiler/previewBuilder.js`, and `src/compiler/staticExporter.js` to use nested item Container sub-groups across all 4 `VIEW`s, and replaced implicit variant arrays inside `product` with a real editable `<select>` child Acorn.
- Added in-app contextual role guides (`WIDGET_ROLE_GUIDE`), `appendCompositeItem()` (`+ Add Slide/Item/Tab/Tier/Testimonial` buttons in Inspector & `contextBar.js`), Container **Behavior / Widget Role** reassignment (`setContainerWidgetRole()`), multi-option `<select>` Dropdown Options editor, and `button.onClickAction` (`none`, `navigate`, `toggle-theme`, `submit-form`, `dismiss-parent`).
- Added 5 new composite widgets (`tabs`, `pricing`, `testimonials`, `countdown`, `alert`) across `src/core/constants.js`, `src/index.html` `#fly-widgets`, `src/ui/leftPanel.js`, `src/core/state.js`, `src/ui/inspector.js`, `src/compiler/previewBuilder.js`, and `src/compiler/staticExporter.js` (including countdown `targetDate` & live interval tick).
- Added `showViewContextMenu()` on empty canvas space (Grid, Snap, Ruler, Clear All Guides, View Properties) and `showGuideContextMenu()` (`src/ui/contextMenu.js`), plus interactive `#ruler-top` / `#ruler-left` horizontal & vertical guideline creation, dragging, deletion, live readout, smart snapping via `computeSmartGuides()`, and cross-page per-`VIEW` persistence in `root.guidesByView` (`src/core/schema.js`, `src/core/oakFile.js`, `src/ui/canvasStage.js`, `src/styles/studio.css`).
- Added `tests/feature-009-nested-widgets-rulers-view.test.js` (`47/47` total tests passing; all `src/**/*.js`, preview `<script>`, and static export `<script>` syntax checks verified).

### Added (FEATURE-008)
- Switched `addHtmlElementAcorn()` and `addNavPreset()` (`src/core/state.js`) to create `nav`, `accordion`, `beforeafter`, `carousel`, and `product` directly as editable Container Acorns (`type: "group"`, `widgetRole`, `isLeafAcorn === false`) pre-populated with real editable child Acorns across all 4 `VIEW`s, with `addAcornInsideContainer()` support and full backwards compatibility for legacy 1:1 Leaf composite Acorns; updated `previewBuilder.js` and `staticExporter.js` to preserve full interactive runtime behavior on `widgetRole` Containers.
- Added `showPageContextMenu()` (`src/ui/contextMenu.js`) on Site Map `PAGE` cards (`src/ui/canvasStage.js`) with `Open Page`, `Rename Page`, `Duplicate Page`, `Set as Home Page` (`setHomePageAcorn`), `Copy Page Style` / `Paste Page Style`, `Export Page HTML` (`getPageFilename`), and `Delete Page`.
- Expanded `makePageAcorn()` / `ensurePageMetadata()` (`src/core/schema.js`, `src/core/oakFile.js`), `inspector.js`, `canvasStage.js`, `previewBuilder.js`, and `staticExporter.js` with `Layout & Structure` (`slug`, `maxWidth`, `padding`, `overflowX`, `smoothScroll`), `Background & Surface` (`color`, gradient, `image`, `size`, `position`, `repeat`, overlay), `Typography Defaults`, and `SEO, Favicon & Meta` (`favicon`, `lang`, `noindex`), plus Container `backgroundImage`.
- Added reusable `renderImageField()` + `bindImageField()` (`src/ui/inspector.js`) across `image`, `PAGE`, `Container`, `beforeafter`, `carousel`, and `product`, and implemented offline HTML5 `<canvas>` modal Image Studio (`src/ui/imageEditorModal.js` with Crop + aspect presets, Resize, Straighten/Rotate/Flip, WebP/PNG/JPEG + Quality KB/MB estimation, flood-fill BG Remover + Restore, Spot Heal, Auto-Enhance, filters/vignette/corners/shadow, and CORS restriction guard).
- Added `tests/feature-008-composite-page-image-editor.test.js` (`41/41` total tests passing; all `src/**/*.js` and `buildPreviewTabHtml()` inline `<script>` syntax checks verified).

### Added (FEATURE-007)
- Reorganized `.tool-dock` (`src/index.html`, `src/styles/studio.css`): removed standalone `[data-add-el="navlink"]` quick button and moved `#fly-nav` and `#fly-widgets` above `#fly-text`.
- Added `#fly-colors` Color Palette & Mixer popover (`src/ui/colorPalette.js`): FG/BG swap, native color picker, hex input, `window.EyeDropper` with fallback status, Apply Fill / Apply Text Color, 2-color RGB Mixer (`0%–100%` slider + live preview), and 5-step auto tints & harmonies.
- Added `#fly-buttons` (`solid`, `outline`, `ghost`, `pill`, `icon`, `submit` + moved `themetoggle`) with `buttonVariant` and `icon` support across `src/core/constants.js`, `src/ui/inspector.js`, `src/ui/renderElement.js`, `src/compiler/previewBuilder.js`, and `src/compiler/staticExporter.js`.
- Added `#fly-table` `8 × 8` interactive hover/drag grid picker (`buildTableData`) and 5 `tableTheme` presets (`minimal`, `striped`, `accent`, `dark`, `bordered`) across canvas, Inspector, `previewBuilder.js`, and `staticExporter.js`.
- Added `convertAcornToEditableContainer(acornOrId)` (`src/core/state.js`, `src/ui/inspector.js`, `src/ui/contextMenu.js`) turning `nav`, `accordion`, `beforeafter`, `carousel`, and `product` Acorns into editable `flex` Container Acorns with child Acorns across all 4 `VIEW`s; added `menu.includeThemeToggle` + `"+ Add Dark Mode Toggle"` in `nav` Inspector/Navigation and extended double-click inline editing (`accordion`, `product`, `button`, `themetoggle`).
- Added `tests/feature-007-toolbox-editability.test.js` (`36/36` total tests passing; all `src/**/*.js` and `buildPreviewTabHtml()` inline `<script>` syntax checks verified).

## 2026-12-03

### Added (FEATURE-006)
- Added floating right-click context menu (`src/ui/contextMenu.js`) on canvas Acorns and `Acorns` left tree rows (`Rename`/`Edit Text`, `Focus Inside`, `Duplicate` + `Cmd/Ctrl+D`, `Group`/`Ungroup`, `Copy Style`/`Paste Style`, `Order`, `Lock`/`Unlock`, `Hide`/`Show`, `Delete`).
- Overhauled Navigation (`src/core/schema.js`, `src/ui/navigationPanel.js`, `src/ui/inspector.js`, `src/compiler/staticExporter.js`, `src/compiler/previewBuilder.js`): added `autoSyncPages`, horizontal `>6` items warning badge (`.nav-warn-badge`), `aria-current="page"` / `.is-active`, click-to-open dropdowns (`Escape`/outside click), `scroll-padding-top: 5rem` on `:root` when sticky, accessible slide-in `drawer` (`>= 44px` tap targets), and direct `nav` Acorn inline `brandLabel` editing + Inspector controls.
- Added Tier A capabilities: Image Lightbox gallery (`onClickAction: "lightbox"`, `caption`), Asymmetrical Masonry layout (`layout.mode: "masonry"`, `column-count` + `break-inside: avoid`), Hover Effects & Scroll Reveal (`IntersectionObserver`), Working Static `<form>` wrapper & inline validation, `assets/` `data:` URI bundler (`Uint8Array` ZIP output), Image Focal Point (`objectPosition`) & safe rich inline text (`formatRichInlineText`), Global Master Header/Footer (`isGlobal`), Duplicate PAGE + starter templates (`Blank`, `Portfolio Gallery`, `Restaurant Menu`, `Contact`), and Per-PAGE SEO metadata + `sitemap.xml`.
- Added Tier B interactive widgets (`accordion`, `beforeafter`, `carousel`, `themetoggle`, `product` + Shopping Bag Drawer) across `#fly-widgets`, `src/ui/renderElement.js`, `src/ui/inspector.js`, `src/compiler/previewBuilder.js`, and `src/compiler/staticExporter.js`.
- Added `tests/feature-006-ux-widgets-nav.test.js` (`30/30` total tests passing; inline `buildPreviewTabHtml()` `<script>` and all `src/**/*.js` syntax verified).

### Fixed (FEATURE-006)
- Updated `previewBuilder.js` `layoutPageAcorns()` to fall back to a page's `normal` VIEW (with a dismissible `#pv-fallback` banner) when a target viewport has zero children, ensuring freshly loaded/imported `.oak` files render immediately in `PREVIEW`.
- Updated `ensureProjectNavigation()` (`src/core/schema.js`) to normalize menu objects in-place so live references remain synchronized during `syncAutoMenusWithPages()`.

### Added (FEATURE-005)
- Added Container Acorn `layout` (`freeform`, `flex-row`, `flex-col`, `grid`, `padding`, `gap`, `alignItems`, `justifyContent`, `gridCols`) and child `sizing` (`widthMode`: `fixed` | `fill` | `percent` | `cqi`, `heightMode`: `fixed` | `fill` | `dvh`) with live recursive `reflowContainerChildren()` in `setAcornBox()`, `makeResizable()`, `makeScopeResizable()`, and `updateAcornProp()`.
- Converted Right Panel into `Properties | Navigation` tabs with collapsible sections (`Layout & Units`, `Typography & Color`, `Box & Effects`, `HTML Attributes & Sync`) and cross-`VIEW` propagation for all non-layout CSS/HTML properties (`src/ui/inspector.js`, `src/core/state.js`).
- Upgraded `staticExporter.js`, `previewBuilder.js`, and `Responsive Map` to emit modern CSS (`display: flex`, `display: grid`, `container-type: inline-size`, `rem`, `clamp()`, `cqi`, `dvh`, `min()`, and CSS Anchor Positioning `anchor-name` / `position-anchor` with `@supports` fallback), reserving `position: absolute` for `freeform` artboards.
- Added Dedicated Navigation System (`project.navigation` single source of truth in `src/core/schema.js`, `Navigation` flyout presets in `#tool-dock`, full `Navigation` editor in `src/ui/navigationPanel.js`, and canvas/preview/static `<nav>` rendering with `⋯` Three-Dots / `☰` Hamburger / Bottom Tab Bar modes and 1-level dropdowns).
- Added `tests/feature-005-layout-nav.test.js` (`23/23` total tests passing).

### Added
- Completed Phase 0 Git initialization (`main`), project overview (`README.md`), roadmap, task queue, and status tracking for **oak**.
- **FEATURE-001:** Recursive Oak Tree schema (`oak` -> `PAGE` -> 4 `VIEW`s -> content Acorns), `parentId`/`children[]` enforcement, 1:1 Leaf ACORN helpers (`100% × 100%`), `.oak` v1 JSON import/export, and `IndexedDB` debounced auto-save (`src/core/`, `src/storage/`).
- **FEATURE-002:** Modular 4-column studio shell (`src/index.html`, `src/styles/studio.css`, `src/ui/`), `+Acorn` + v1.0 HTML element dock, device mockups + Expand/Collapse, `MOVE`/`HAND`, 8-handle resize, rotation, `16px` grid + `Alt` bypass, smart alignment guides, arrow-key nudging (`1px`/`16px`), toggleable `Ruler` (`OFF` by default), `Layers` expand/collapse + drag-and-drop + `History`, and Right Inspector (without Quiet Q&A or deferred Crop/Eyedropper/Freehand Brush).
- **FEATURE-003:** Responsive 4-`VIEW` sync (`Sync`, `Sync current view`, add/delete sync, per-`VIEW` visibility, Responsive Map analyzer), Zoomable Site Map + animated Container `FOCUS`/`GO BACK`, Synced Components (+ `Unlink`), and dual Page Linking (Inspector + Site Map).
- **FEATURE-004:** Live new-tab `PREVIEW`, multi-page semantic HTML + 4-breakpoint CSS compiler (`src/compiler/staticExporter.js`), and zero-dependency PKZIP `.zip` packager (`src/compiler/zipWriter.js`).
- Added automated `node --test` suites in `tests/` (`16/16` passing).

### Fixed
- Added `layoutContainerChildrenForWidth()` in `src/core/state.js` and invoked it from `syncAllPagesFromView()` and `syncAddAcornToOtherViews()` so nested Container Acorns and 1:1 Leaf Acorns recursively stack/clamp on narrowing and scale proportionally on widening without clipping/overflow across `VIEW`s and `PREVIEW` (`17/17` tests passing).
- Fixed Container `FOCUS` mode `VIEW` switching by pushing `viewSyncId || id` onto `focusStack` in `src/ui/canvasStage.js` so `getScopeAcorn()` resolves the corresponding Container Acorn across `Mobile`, `Normal`, `Wide`, and `Extra Wide`.

### Changed
- Polished `#tool-dock` (`src/index.html`, `src/main.js`): removed top `+Acorn` button (kept `+ Acorn` in `Acorns` panel header) and replaced Select (`▶`) and Media (`🖼`) icons with monochrome SVGs.
- Renamed left panel tabs to `Acorns | Saved Acorns | History`, added monochrome SVG type/visibility/lock icons, and added double-click inline Acorn renaming (`src/ui/leftPanel.js`).
- Moved `#btn-preview` into top header next to `Sync` (enabled on `PAGE`, disabled in Container `FOCUS`), added `Normal → Sync → Adjust` workflow cue near `VIEW` pills, and added `#sync-confirm-modal` warning before executing `Sync` or `Sync current view` (`src/ui/modals.js`, `src/main.js`).
- Added cross-`VIEW` non-layout property sync (`syncNonLayoutToOtherViews`, `updateAcornProp`, `updateHtmlProp`, `renameAcorn` in `src/core/state.js`) across Inspector and canvas inline text editing while keeping `x`, `y`, `width`, `height`, `rotation`, `visible` independent per `VIEW` (`19/19` tests passing).

## 2026-11-18

### Changed
- Added root `AGENTS.md` and progressive-disclosure startup routing in `README.md` so AI loads only `PROJECT_STATUS.md`, `TASKS.md`, and `git log` by default.
- Added **Fast Track mode** (default for Antigravity, small apps, and routine features) that keeps `docs/features/FEATURE-NNN-short-name/ROADMAP.md` while skipping duplicate `PROPOSAL.md`, `IMPLEMENTATION_LOG.md`, and `REVIEW.md` files.
- Removed mid-workflow user-notification pauses and relaxed subfolder `README.md` requirements to top-level directories.
- Added `Last commit` and `Last test run` tracking to `project-management/PROJECT_STATUS.md` so Git history and test outputs carry ground-truth state.

## 2026-11-15

### Added
- Initialized root README and nested folder documentation.
- Added project status, roadmap, task queue, and changelog.
- Added source and documentation directories.
- Added mandatory AI-led feature development workflow covering proposal, selection, roadmap, implementation, verification, failure handling, and final review.
- Added feature documentation index and per-feature folder convention.
- Added mandatory Git version-control policy.
- Initialized a Git repository because the project was not already under Git.
- Added a general-purpose .gitignore with common secret, dependency, generated, and temporary-file exclusions.

### Notes
- Project purpose and implementation requirements are not yet defined.
- Git repository is initialized but has no initial commit or remote configured.

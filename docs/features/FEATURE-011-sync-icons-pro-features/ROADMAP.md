# FEATURE-011: Sync ACORN Fix, Unified Monochrome Studio Icons & Pro Website Builder Upgrades

## Overview

Fixes `syncComponentInstances()` so synced Acorns share content, roles, and styling while preserving each instance's independent size, position, rotation, sizing, and unit placement (recursively across nested child Acorns); unifies all studio iconography under a single 1.8px-stroke monochrome SVG module (`src/ui/icons.js`); and ships visual states (`:hover`, `:focus-visible`, transitions), glassmorphism/filters/gradients, positioning (`sticky`, `fixed`), container bounds & wrapping, project design tokens (`:root` vars), curated Google Fonts, semantic HTML (`headingLevel`, `semanticTag`, `ariaLabel`), modal/drawer button triggers (`toggle-modal`), inline `svg` primitive, section snippets (`#fly-sections`), `prefers-reduced-motion`, SEO `canonicalUrl` + JSON-LD + `robots.txt`, custom `<head>`/`<body>` injection, Pre-Export Site Audit (`runSiteAudit`), and `?` keyboard shortcuts modal.

## Tasks & Verification Criteria

1. **Fix Sync ACORNs (`src/core/state.js`)**
   - `syncComponentInstances()` uses `mergeSyncedNode()` to preserve instance `id`, `parentId`, `viewSyncId`, `x`, `y`, `width`, `height`, `zIndex`, `rotation`, `sizing`, `widthPercent`, `unitMode`.
   - Recursively matches existing nested child Acorns by `widgetPart`, `viewSyncId`, or index while keeping existing child placement when present.

2. **Unified Monochrome Studio Icons (`src/ui/icons.js`, `src/index.html`, `src/ui/leftPanel.js`, `src/ui/inspector.js`, `src/ui/contextBar.js`, `src/ui/contextMenu.js`)**
   - Export clean uniform `stroke-width="1.8"` monochrome SVGs (`ICONS`) and replace all dock, tree, toolbar, and inspector emoji/mixed-Unicode glyphs.

3. **Visual States, Glassmorphism, Positioning & Layout Bounds (`src/ui/inspector.js`, `src/ui/renderElement.js`, `src/ui/canvasStage.js`, `src/compiler/previewBuilder.js`, `src/compiler/staticExporter.js`)**
   - Normal / `:hover` / `:focus-visible` state editor with transitions, `backdropBlur`, `filterBlur`, `filterGrayscale`, shape & Container linear gradients, and per-side padding (`padTop/Right/Bottom/Left`).
   - `positionMode` (`flow`, `sticky`, `fixed` + anchors), flex `flexWrap`, `minWidth`/`maxWidth`/`minHeight`/`maxHeight`, `aspectRatio`, and grid `gridColSpan`/`gridRowSpan`.

4. **Design Tokens, Google Fonts, Semantic HTML, SVG Primitive, Modals & Sections (`src/core/constants.js`, `src/core/schema.js`, `src/core/oakFile.js`, `src/core/state.js`, `src/ui/colorPalette.js`)**
   - `project.tokens` mapped to `:root` CSS vars and Color Palette/PAGE Inspector.
   - `headingLevel` (`h1`–`h6`), `semanticTag`, `ariaLabel`, curated Google Fonts auto `<link>`.
   - `toggle-modal` + `targetAcornId`, inline `svg` primitive (`SVG_ICON_PRESETS`), Section Snippets (`hero`, `features`, `faq`, `footer`), `@media (prefers-reduced-motion: reduce)`.

5. **SEO, Custom Code, Pre-Export Audit & Shortcuts Modal (`src/ui/modals.js`, `src/main.js`)**
   - Export `canonicalUrl`, JSON-LD (`WebSite`, `Article`, `Product`, `Organization`, `FAQPage`), site/page `<head>`/`<body>` injection, `robots.txt`, `runSiteAudit(project)` in Export modal, and `#shortcuts-modal` (`?` / `#btn-shortcuts`).
   - Verified via `find src -name '*.js' -exec node --check {} +` and `node --test tests/feature-*.test.js` (`55/55` passing).

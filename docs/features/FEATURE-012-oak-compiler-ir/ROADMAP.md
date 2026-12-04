# FEATURE-012: Unified 3-Stage Oak Compiler (`OakIR`)

## Overview

Replaces duplicated compilation code between `previewBuilder.js` and `staticExporter.js` with a unified 3-stage compiler architecture (`reconcileProject` -> `buildOakIR` -> `emitStylesCss` + `emitPagesAndRuntime`) backed by a Typed UI Intermediate Representation (`OakIR`, `irVersion: 1`).

## Tasks & Verification Criteria

1. **Stage 1 — Cross-VIEW Reconciler (`src/compiler/reconciler.js`)**
   - Matches Acorns across `mobile`, `normal`, `wide`, and `xwide` using `viewSyncId` (with structural path fallback), unwraps 1:1 Leaf Acorns into unified `leaf` nodes, and tracks `presentIn: { mobile, normal, wide, xwide }` plus `emptyViews`.
2. **Stage 2 — Typed UI IR & Optimizer (`src/compiler/irBuilder.js`)**
   - Extracts `project.tokens` and repeated palette/radius/shadow/font tokens into `:root` custom properties (`--oak-*`).
   - Deduplicates shared visual appearance rules into `oak-<role>-<n>` semantic classes in `styles.classes` referenced by `node.classRefs`, separated cleanly from logical spatial geometry in `node.instanceOverrides` with sparse breakpoint diffs (`views.mobile`, `views.wide`, `views.xwide`).
3. **Stage 3 — Layered CSS & Semantic HTML5 / Baseline Emitters (`src/compiler/cssEmitter.js`, `src/compiler/htmlEmitter.js`)**
   - Emits single layered `styles.css` (`@layer reset, tokens, base, components, responsive, overrides;`) preserving deterministic `position: absolute` freeform parity, Flex/Grid/`subgrid`/Masonry layouts, logical properties, `100dvh`, Anchor Positioning + Popover menus, `interpolate-size: allow-keywords` accordions, CSS Scroll Snap + `::scroll-button()`/`::scroll-marker` carousels, and Scroll-Driven Animations (`animation-timeline: view()`).
   - Emits semantic HTML5 pages (`<dialog>`, `<details name="...">`, `popover="auto"`, `popovertarget`) plus progressive-enhancement `oak.js`.
4. **Unified Entrypoint & Adapters (`src/compiler/index.js`, `src/compiler/staticExporter.js`, `src/compiler/previewBuilder.js`)**
   - `compileProject(project)` returns `{ ir, pages, css, js, assets }`.
   - `staticExporter.js` packages HTML + `styles.css` + `oak.js` + `assets/` + `sitemap.xml` + `robots.txt`.
   - `previewBuilder.js` renders exact compiled HTML/CSS/JS inside a sandboxed `<iframe srcdoc>` with viewport switcher and fallback banner.
   - Verified via `node --check` on all `src/**/*.js` and `59/59` passing tests (`tests/feature-*.test.js`).

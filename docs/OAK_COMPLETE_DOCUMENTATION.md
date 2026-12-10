# Oak Studio and the Oak Compiler: system architecture and technical documentation

**Author:** Farid Parsa ([farid.parsa@outlook.com](mailto:farid.parsa@outlook.com))  
**Repository:** [https://github.com/faridparsa/oak](https://github.com/faridparsa/oak) | **Live Demo:** [https://faridparsa.github.io/oak/](https://faridparsa.github.io/oak/)  
**Architecture:** Zero-backend, local-first vanilla ES modules (HTML5, CSS, JavaScript)  
**Verified release:** Oak-Fluid (v1.0): 82/82 unit and integration tests passing; 162/162 real-Chrome Studio-to-Preview-to-Export end-to-end checks passing

## Executive overview

Oak Studio is a local-first visual web authoring environment and three-stage compiler built to test two coupled hypotheses:

1. **Nested visual authoring hypothesis.** A recursive tree architecture (Oak → Page → View → Acorn), governed by a 1:1 Leaf Acorn Rule and FOCUS / GO BACK spatial scoping, makes responsive multi-page web design accessible to non-coders without sacrificing structural expressiveness.
2. **Lossless web compilation hypothesis.** A deterministic three-stage compiler translates that visual canvas into clean, human-readable, standards-compliant HTML5, layered CSS, and minimal progressive-enhancement JavaScript with pixel-accurate parity between the studio canvas, live preview, and exported static sites.

Unlike cloud-locked SaaS builders or framework generators, Oak Studio runs 100% locally in the browser with no backend, no build step, and no external AI API dependencies.

## Part I: The Oak Studio authoring system

### 1.1 Core design principles

Oak Studio follows five design principles:

- **Local-first and zero-build.** Implemented in modular vanilla HTML, CSS, and native ES modules (`src/`). Projects auto-save continuously to browser `IndexedDB` and export or import as portable `.oak` (JSON) files.
- **Universal recursive primitive (the Acorn).** Every structural element in Oak (pages, artboards, sections, groups, and widgets) is an Acorn node with `parentId` and `children[]`.
- **1:1 Leaf Acorn Rule.** Every atomic HTML element (heading, paragraph, button, image, input, SVG) lives inside a Leaf Acorn sized at `100% × 100%` of its parent wrapper. Authors edit text, inputs, and HTML attributes directly on the page without drilling into each element.
- **Scoped container navigation (`FOCUS` / `GO BACK`).** Entering deeper hierarchy levels via FOCUS → and ← GO BACK applies strictly to Container Acorns (groups, sections, flex/grid boxes, and composite widgets) and supports arbitrary nesting depth such as `Tabs Panel → Tab 1`.
- **Four discrete responsive views (`Normal → Sync → Adjust`).** Every page maintains synchronized trees across four breakpoints: Mobile ($\le 640\,\text{px}$), Normal ($641\text{--}1119\,\text{px}$), Wide ($1120\text{--}1359\,\text{px}$), and Extra Wide ($\ge 1360\,\text{px}$). Authors design in Normal, propagate structure via Sync, and fine-tune per-view geometry independently.

### 1.2 The recursive nested hierarchy

```text
Oak (Root, parentId: null, Site Map)
 └── Page Acorn (e.g., Home, About, Catalog, Contact)
      ├── View: Mobile     (≤ 640px)    ──► Content Acorns (Containers & 1:1 Leaves)
      ├── View: Normal     (641–1119px) ──► Content Acorns (Default Authoring View)
      ├── View: Wide       (1120–1359px)──► Content Acorns
      └── View: Extra Wide (≥ 1360px)   ──► Content Acorns
```

1. **Oak (Site Map):** Top-level project canvas displaying all Page Acorns as interactive cards with quick page linking, duplication, starter templates (`Blank`, `Portfolio Gallery`, `Restaurant Menu`, `Contact`), and home-page selection.
2. **Page Acorn:** Stores per-page metadata (`slug`, `maxWidth`, `padding`, `overflowX`, `smoothScroll`), background, gradient, and image styling, typography defaults, custom `<head>`/`<body>` code, and SEO/JSON-LD fields.
3. **View Acorn:** One of the four responsive artboards. Each Acorn carries a persistent `viewSyncId` so structural edits and non-layout properties (copy, colors, fonts, HTML attributes) propagate across views while spatial geometry (`x`, `y`, `width`, `height`, `rotation`, `visible`) stays independent per view.
4. **Container Acorn and Leaf Acorn:**
   - Leaf Acorn (`isLeafAcorn: true`) wraps one atomic HTML primitive (`heading`, `text`, `navlink`, `list`, `quote`, `code`, `shape`, `circle`, `line`, `svg`, `image`, `video`, `audio`, `iframe`, `textbox`, `email`, `password`, `number`, `textarea`, `date`, `checkbox`, `radio`, `select`, `range`, `button`, `table`).
   - Container Acorn (`type: "group"`) holds nested Acorns in Freeform mode (`position: absolute` coordinates) or Flow mode (`flex-row`, `flex-col`, `grid`, `masonry`) with live recursive reflow (`reflowContainerChildren()`).

### 1.3 Composite widgets and studio capabilities

Oak Studio models complex UI widgets as editable nested Container Acorn trees (`widgetRole`), so authors can inspect, style, or FOCUS into individual slides, tabs, cards, or navigation items:

- **Navigation v2 (`widgetRole: "nav"`):** Backed by `project.navigation` as a single source of truth across Horizontal Top Bar and Vertical Sidebar menus. `reconcileNavContainerChildren()` keeps brand, link, call-to-action, and theme-toggle children synchronized across all pages and views. It supports configurable collapse breakpoints (`640px`–`1024px`), `Three-Dots (⋯)`, `Hamburger (☰)`, and `Bottom Tab Bar` mobile modes, `<search>` bar, 1-level dropdown popovers, Dark Mode toggle, and sticky headers.
- **Interactive widgets:** `tabs`, `accordion`, `carousel`, `beforeafter`, `product` (with shopping bag drawer), `pricing`, `testimonials`, `countdown`, `alert`, and `toggle-modal` container triggers.
- **Authoring and design system tools:**
  - 4-Column Studio Shell: Tool Dock, Left Tree (`Acorns | Saved Acorns | History`), Central Canvas with device frame, rulers, smart guides, and `16px` snap grid (`Alt` bypass), and Right Inspector (`Properties | Navigation`).
  - Saved Acorns (synced components): Reusable component instances synchronized via `mergeSyncedNode()` that share content and styling, preserve per-instance geometry, and support one-click Unlink.
  - Global master header and footer (`isGlobal`): Mirrored across all pages and bottom-clamped relative to each view's height.
  - Design tokens and color mixer: Project-wide `:root` CSS variables (`project.tokens`), Color Palette swatches, 2-color RGB Mixer, and 5-step tint/harmony generator.
  - Offline Image Studio: Built-in HTML5 `<canvas>` editor for crop presets, resize, straighten, rotate, flip, WebP/PNG/JPEG compression with size estimation, flood-fill background removal, spot heal, auto-enhance, filters, and SVG data-URI normalization.
  - Visual states and effects: `:hover` and `:focus-visible` overrides, transitions, `backdrop-filter`, CSS filters, linear gradients, scroll-reveal presets, and `@media (prefers-reduced-motion: reduce)` support.

## Part II: Academic grounding and related literature

Oak Studio and the Oak Compiler sit at the intersection of Human-Computer Interaction (UIST, CHI, EICS), Computer Graphics and Layout Optimization (Pacific Graphics / CGF), and Programming Languages and Formal Verification (PLDI, OOPSLA, NAACL).

### 2.1 Nested, multiscale, and containment-based UI systems

1. **Pad++: A Zooming Graphical Interface for Exploring Alternate Interface Physics** (Benjamin B. Bederson and James D. Hollan, *ACM UIST '94*, pp. 17–26, 1994; [PDF](https://achrafkassioui.com/library/Bederson-Hollan-Pad.pdf)). Introduced multiscale zoomable canvases and semantic zooming as an alternative to flat windowing. Oak adapts this navigation model to structured web authoring via its zoomable Site Map and hierarchical FOCUS → / ← GO BACK container scoping.
2. **Modeling Visual Containment for Web Page Layout Optimization** (Kotaro Kikuchi, Mayu Otani, Kota Yamaguchi, and Edgar Simo-Serra, *Computer Graphics Forum / Pacific Graphics*, 2021; [PDF](https://esslab.jp/publications/KikuchiPG2021.pdf)). Formalizes web layouts as rooted layout trees where every child sits visually inside its parent to prevent sibling overlap. Oak enforces explicit structural containment at authoring time through its recursive Acorn hierarchy.
3. **Malleable Overview-Detail Interfaces** (*ACM CHI '25*, 2025; [PDF](https://hci.ucsd.edu/papers/malleable-odi.pdf)). Examines nested overview-detail views across screen sizes and informs how Oak pairs a global Site Map and Layer Tree overview with focused Container Acorn detail editing.

### 2.2 Constraint-based layout and direct-manipulation synthesis

4. **Constraint-Based Document Layout for the Web (CCSS)** (Greg J. Badros, Alan Borning, Kim Marriott, and Peter J. Stuckey, *Multimedia Systems*, 2001; [PDF](http://csis.pace.edu/~marchese/CS835/Lec7/mmJournal.pdf)). Introduced Cassowary-based constraint cascading style sheets combining declarative rules with spatial constraints.
5. **Scout: Rapid Exploration of Interface Layout Alternatives through High-Level Design Constraints** (Amanda Swearngin, Chenglong Wang, Alannah Oleson, James Fogarty, and Amy J. Ko, *ACM CHI '20*, 2020; [PDF](https://faculty.washington.edu/ajko/papers/Swearngin2020Scout.pdf)). Shows how high-level structural constraints (grouping, order, non-overlap) map to low-level spatial bounds.
6. **Programmatic and Direct Manipulation, Together at Last (Sketch-n-Sketch)** (Ravi Chugh, Brian Hempel, Mitchell Spradlin, and Jacob Albers, *ACM PLDI '16*, 2016; [arXiv](https://arxiv.org/abs/1507.02988)). Bridges direct canvas manipulation and clean programmatic output via live synchronization. Oak targets the same dual goal through 1:1 Leaf direct editing and its three-stage compiler.

### 2.3 Formal layout semantics, verification, and benchmarks

7. **Automated Reasoning for Web Page Layout (Cassius)** (Pavel Panchekha and Emina Torlak, *ACM OOPSLA '16*, 2016; [PDF](https://sandcat.cs.washington.edu/papers/Torlak-cassius-oopsla-2016.pdf)). Formalizes CSS box semantics in linear real arithmetic for layout equivalence verification, which motivates Oak's automated Chrome CDP bounding-box parity harness.
8. **Verifying That Web Pages Have Accessible Layout (VizAssert)** (Pavel Panchekha, Adam T. Geller, Michael D. Ernst, Zachary Tatlock, and Shoaib Kamil, *ACM PLDI '18*, 2018; [PDF](https://homes.cs.washington.edu/~mernst/pubs/verify-layout-pldi2018.pdf)). Extends formal layout reasoning to concrete CSS files and relative or accessible units, which informs Oak's Pre-Export Site Audit and contrast checks.
9. **Modular Verification of Web Page Layout** (Pavel Panchekha, Michael D. Ernst, Zachary Tatlock, and Shoaib Kamil, *ACM OOPSLA '19*, 2019; [PDF](https://homes.cs.washington.edu/~mernst/pubs/verify-layout-modular-oopsla2019.pdf)). Shows modular per-component verification of layout invariants.
10. **Spineless Traversal for Layout Invalidation** (Marisa Kirisame, Yuxuan Wang, and Pavel Panchekha, *ACM PLDI '25*, 2025; [arXiv](https://arxiv.org/html/2411.10659v1)). Informs incremental subtree invalidation for live preview and reflow updates.
11. **Design2Code: Benchmarking Multimodal Code Generation for Automated Front-End Engineering** (Chenglei Si, Yanzhe Zhang, Zhengyuan Yang, Ruibo Liu, and Diyi Yang, *NAACL 2025*, 2025; [PDF](https://aclanthology.org/2025.naacl-long.199.pdf)). Defines multi-dimensional visual fidelity metrics (block-match, position, text, color) for evaluating visual-to-HTML systems.

### 2.4 Industry design-to-code systems and modern web standards

- **TeleportHQ UIDL and Component Generators** ([UIDL](https://docs.teleporthq.io/uidl/), [Generators](https://docs.teleporthq.io/component-generators/)): JSON intermediate representation decoupling editor from code emission.
- **Plasmic** ([Technical Overview](https://docs.plasmic.app/learn/technical-overview/)): Slot and variant tree model with sparse breakpoint deltas.
- **Framer** ([Breakpoints](https://www.framer.com/academy/lessons/framer-fundamentals-breakpoints)): Hybrid Stacks and pinned freeform layers.
- **GrapesJS** ([Guide](https://gjs.market/blogs/grapesjs-the-complete-guide-to-the-open-source-web-builder-f)): Component AST separated from a CSS Rule Manager.
- **Builder.io** ([Auto Layout](https://www.builder.io/blog/figma-to-code-auto-layout)): Auto-layout inference over absolute coordinates.
- **StyleX** ([Learn](https://stylexjs.com/docs/learn)): Rule-hashing style deduplication.
- **Lightning CSS** ([lightningcss.dev](https://lightningcss.dev/)): Fast CSS transformation and minification.
- **Chrome for Developers Baseline 2024–2026** ([CSS Layout](https://developer.chrome.com/docs/modern-web-guidance/guides/css/css-layout), [Web at I/O 2025](https://developer.chrome.com/blog/web-at-io25), [`interpolate-size`](https://developer.chrome.com/docs/css-ui/animate-to-height-auto)).

## Part III: The Oak Compiler architecture and empirical evaluation

### 3.1 Motivation: limitations of the legacy single-pass exporter

Oak's Legacy Exporter relied on two separate single-pass emitters (`previewBuilder.js` mutating DOM `element.style`, and `staticExporter.js` emitting HTML and CSS strings solely from the Normal view). That design had four structural flaws:

1. **Preview–export divergence.** Separate code paths for live preview and static export caused layout discrepancies.
2. **Orphaned secondary-View Acorns.** Elements added or reordered in Mobile or Wide were omitted from exported HTML.
3. **Per-node CSS repetition.** Every element emitted a full `.acorn-<id>` declaration block without design tokens, cascade layers, or class deduplication.
4. **Imperative widget script bloat.** Interactive widgets depended on custom JavaScript loops instead of native browser primitives.

### 3.2 Three-stage compilation pipeline (`src/compiler/`)

The redesigned Oak Compiler uses three sequential stages:

1. **Stage 1: Cross-view reconciler (`reconciler.js`).** Merges all four view trees (Mobile, Normal, Wide, Extra Wide) per page via `viewSyncId` (with structural tree-path fallback), unwraps 1:1 Leaf Acorns (`isLeafAcorn()`) into flat semantic nodes, and records `presentIn` and `emptyViews` visibility metadata.
2. **Stage 2: Typed UI intermediate representation (`irBuilder.js`).** Lowers the reconciled AST into `OakIR` (`irVersion: 1`) and hoists palette colors, fonts, radii, and shadows into `:root` `--oak-*` design tokens. It deduplicates identical visual declarations into shared semantic `.oak-<role>-<n>` classes (`classRefs`) and isolates spatial geometry (`inline-size`, `block-size`, `inset-inline-start`, `inset-block-start`) and sparse view diffs inside `instanceOverrides`. Three invariants hold: Freeform containers compile to `position: absolute` to preserve exact canvas coordinates; Flow containers compile to Flexbox/Grid/`subgrid`/Masonry; and Navigation v2 (`widgetRole === "nav"`) compiles to a hybrid 3-column CSS Grid (`auto 1fr auto`) + Flexbox layout with a single `<ul class="oak-nav-list">` inside a native `<dialog class="oak-nav-drawer">`.
3. **Stage 3: Unified backends (`cssEmitter.js`, `htmlEmitter.js`, `index.js`).**
   - Single layered `styles.css`: `@layer reset, tokens, base, components, responsive, overrides;` with logical CSS properties, `100dvh`, full-page scrollable gradients (`min-block-size: max(100dvh, ...)` + `background-attachment: fixed`), and `:root[data-theme='dark']` / `:root.oak-dark` token mapping plus `.oak-alert` contrast overrides.
   - Semantic HTML5 and Baseline 2024–2026 primitives: `<details name="...">` accordions (`interpolate-size: allow-keywords`), `<dialog>` modals, `popover="auto"` dropdowns with `beforetoggle`/`toggle` `aria-expanded` synchronization, CSS Scroll Snap carousels, Scroll-Driven Animations (`animation-timeline: view()`), and a minimal progressive-enhancement `oak.js` runtime.
   - Shared consumers: Both in-studio preview (sandboxed `<iframe srcdoc>`) and static ZIP export (`zipWriter.js`, `sitemap.xml`, `robots.txt`) consume the exact output of `compileProject(project)`.

### 3.3 Empirical verification and benchmark summary

We evaluated three compiler configurations using an automated Node/Chrome CDP/Lighthouse harness (`scripts/benchmark-compiler.mjs`; Node `v26.10.0`, Google Chrome `158.0.8127.108`, Lighthouse `13.7.0`):

- **Legacy Exporter:** Pre-refactor single-pass exporter.
- **Oak-Clamped:** Three-stage compiler with strict freeform height clamping (`block-size`).
- **Oak-Fluid (current release):** Three-stage compiler with Navigation v2, Dark Mode tokens, and anti-clip vertical expansion (`min-block-size` on composite widgets and forms).

We benchmarked five projects: `Default Blank Project` (baseline floor) and four multi-page sites (`Aetheris Abyssal Observatory`, `Artist Portfolio`, `Culinary Bistro`, and `Nebula SaaS`).

| Category                                  | Metric                                           | Verified result (Oak-Fluid vs. Legacy Exporter)                                                                                             |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Output economy (4 multi-page sites)       | HTML bytes (raw)                                 | $-51.11\%$ to $-74.88\%$ (`Aetheris` $-51.11\%$, `Artist` $-61.60\%$, `SaaS` $-68.83\%$, `Bistro` $-74.88\%$)                               |
|                                           | JS bytes (`oak.js` vs. inline)                   | $-43.93\%$ to $-57.95\%$ (`13,481` bytes shared external `oak.js`)                                                                          |
|                                           | Total bundle (raw / gzip-9)                      | $-5.39\%$ to $-47.49\%$ raw; $-10.63\%$ to $-18.57\%$ gzip-9 (`Artist`, `Bistro`, `SaaS`) and $+0.99\%$ (`Aetheris`)                        |
|                                           | Deduplicated `.oak-*` classes                    | 16–62 shared semantic classes (`Aetheris`: 62, `Artist`: 29, `SaaS`: 28, `Bistro`: 16)                                                      |
|                                           | `Default Blank Project` floor                    | $-93.38\%$ HTML (`8,560 → 567`), $+45.29\%$ raw / $+38.4\%$ gzip-9 (`33,720` / `8,210` fixed Baseline floor)                                |
| Visual parity                             | Freeform root $\le 1\,\text{px}$                 | 50/50 (100.0%) in Oak-Clamped (`Aetheris`); 59.15%–79.17% in Oak-Fluid (`Bistro` 79.17%, `SaaS` 75.00%, `Aetheris` 68.00%, `Artist` 59.15%) |
|                                           | Mean pixel delta                                 | 24.79 px in Oak-Clamped; 7.91–84.10 px in Oak-Fluid (`Bistro` 7.91 px, `Aetheris` 57.50 px, `Artist` 66.49 px, `SaaS` 84.10 px)             |
| Automated test suites                     | Unit and integration (`tests/feature-*.test.js`) | 82/82 passing                                                                                                                               |
|                                           | Chrome CDP E2E audit (`studio-e2e-audit.mjs`)    | 162/162 passing ($390\text{--}1920\,\text{px}$)                                                                                             |
| Lighthouse (`index.html`, Mobile/Desktop) | Performance / Best Practices                     | 100/100 Performance and 96/96 Best Practices across all 4 multi-page sites                                                                  |
|                                           | Accessibility / SEO                              | `Aetheris` 98/95 · 100; `Artist` 95/95 · 91; `Bistro` 92/93 · 90; `SaaS` 92/93 · 91                                                         |

### 3.4 Analysis of results

#### 1. Output economy and the feature-growth trade-off

Three design choices drive the 51%–75% HTML reduction and 44%–58% JavaScript reduction:

- **1:1 Leaf unwrapping (`reconciler.js`, `htmlEmitter.js`):** Unwrapping `isLeafAcorn()` nodes removes redundant `.acorn-<id>` wrapper `<div>`s and emits semantic HTML5 landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<details>`, `<dialog>`). On `Aetheris Abyssal Observatory`, raw HTML dropped from `45,570` to `22,279` bytes ($-51.11\%$), and on `Default Blank Project` from `8,560` to `567` bytes ($-93.38\%$).
- **Appearance vs. geometry separation (`irBuilder.js`):** Separating shared visual appearance (`classRefs`) from per-node spatial coordinates (`instanceOverrides`) deduplicates 16–62 shared `.oak-*` semantic classes across multi-page sites instead of repeating per-node rule blocks.
- **Native web primitives and shared runtime:** Replacing imperative JS event loops with `<details name="...">`, `<dialog>`, `popover="auto"`, and `animation-timeline: view()`, together with moving the remaining progressive-enhancement logic into one shared `oak.js` (`13,481` bytes), cut JavaScript by 43.93%–57.95% across all multi-page sites.

Comparing Oak-Clamped to Oak-Fluid shows a clear engineering trade-off. At the Oak-Clamped milestone, `Aetheris Abyssal Observatory` achieved $-15.38\%$ raw and $-7.01\%$ `gzip-9` total bundle reduction. Adding Navigation v2, Dark Mode semantic token mapping (`mapThemeAutoColor()`), and `.oak-alert` `@layer overrides` contrast rules in Oak-Fluid increased CSS by $+11.58\%$ (`43,264 → 48,274` bytes). That moved `gzip-9` on `Aetheris` to $+0.99\%$, while raw bundle size stayed at $-5.39\%$ and `Artist Portfolio`, `Culinary Bistro`, and `Nebula SaaS` still saved 10.63%–18.57% in `gzip-9`.

#### 2. Cross-view bounding-box parity (18% → 100% clamped; 59%–79% fluid)

In the Initial Three-Stage Prototype, only 9/50 (18.0%) freeform root elements and 18/184 (9.78%) total elements on `Aetheris Abyssal Observatory` fell within $\le 1\,\text{px}$ of Studio canvas coordinates (mean delta `163.12 px`, max `1919.30 px`). Element-level attribution isolated five root causes whose fixes raised clamped freeform root parity to 50/50 (100.0%) and cut mean pixel delta by 84.8% (to `24.79 px`) in Oak-Clamped:

1. **Sticky navigation DOM placement:** Sorting freeform siblings by `zIndex` placed `position: sticky` navigation bars last inside `.oak-page` (`overflow-x: hidden`), which pushed their static origin to the bottom of the page (`1919.30 px` error). Sorting freeform DOM siblings visually ($y$, then $x$, sticky navs first) while retaining `z-index` in CSS and switching to `overflow-x: clip` fixed the shift.
2. **Complete `@layer reset`:** Resetting margins on `<pre>`, `<figure>`, `<p>`, and headings (in addition to `body`) removed a systematic `12 px` vertical offset.
3. **Cascade layer ordering and freeform clamping:** Moving base widget defaults into `@layer base` ahead of `@layer components`, `@layer responsive`, and `@layer overrides` stopped base display rules from overriding sparse `display: none` view deltas. Clamping freeform boxes with `block-size` and clipping widget media (`overflow: clip`, `object-fit: cover`) prevented vertical drift.
4. **Unsynced secondary-view scaling:** Passing the effective fallback view key (`"normal"`) into geometry emission stopped percentage coordinates from stretching when Mobile, Wide, or Extra Wide had no custom layout.
5. **Studio-to-browser and full-bleed parity:** Removing the `90rem` (`1440 px`) `.oak-page` width cap (defaulting `page.maxWidth` to `"100%"` with `body:has(> .page-*)` background propagation for `1920 px` full-bleed displays) and matching Studio defaults for image shadows, heading `line-height: 1.2`, link underlines, `1px solid` shape borders, code `white-space: pre-wrap`, multi-column grid spans, and rounded table themes closed the remaining visual gaps.

**Why Oak-Fluid reports 59.15%–79.17% vs. 100% in Oak-Clamped:** Strict `block-size` clamping guarantees pixel parity on a fixed canvas, but risks clipping text or cards when content wraps differently across browsers. In Oak-Fluid, the 16 composite widget and form containers (`carousel`, `testimonials`, `beforeafter`, `product`, `pricing`, and `form`) were switched from clamped `block-size` to `min-block-size` without `overflow: clip` so intrinsic content expands vertically instead of truncating. All remaining freeform root deltas in Oak-Fluid (`34/50 = 68.00%` on `Aetheris`, `42/71 = 59.15%` on `Artist Portfolio`, `38/48 = 79.17%` with `7.91 px` mean delta on `Culinary Bistro`, and `36/48 = 75.00%` on `Nebula SaaS`) stem from this deliberate anti-clip relaxation and fluid text wrapping.

#### 3. Real-browser E2E parity (162/162) and unit/integration suite (82/82)

An automated Chrome CDP harness (`scripts/studio-e2e-audit.mjs`) drives Oak Studio strictly through UI clicks and drags across three pages (`Home`, `Widgets`, `Responsive`) and five viewport widths (`390 px`, `960 px`, `1280 px`, `1440 px`, `1920 px`). All 162/162 Studio-vs.-Preview-vs.-Export checks and 82/82 unit and integration tests pass. Reaching zero parity failures required five fixes:

- **Preview script sanitization (`previewBuilder.js`):** `String.prototype.replace` expanded `$'` inside `oak.js` (`"Subtotal: $'"`) into trailing HTML inside `<script>` and caused a `SyntaxError` in Preview. Switching to a callback replacer fixed all runtime scripts.
- **WAI-ARIA tab visibility and keyboard control:** CSS `display: flex` on `.oak-tab-panel` overrode HTML `[hidden]`. Adding `.oak-tab-panel[hidden] { display: none; }` and roving `tabindex` (`Arrow`/`Home`/`End` navigation) restored accessible tab behavior.
- **Semantic instance class naming:** Replacing raw `.acorn-<id>` selectors with deduplicated kebab-case classes (`allocateInstanceClass()`) and scoping `data-oak-acorn-id` strictly to modal targets (`isModalTarget`) kept exported markup readable.
- **Unified hybrid Grid/Flexbox Navigation v2:** Unifying Studio (`renderNavVisual()`) and Compiler (`renderNavMarkup()`) behind a 3-column CSS Grid (`auto 1fr auto`) + Flexbox layout, a single `<ul class="oak-nav-list">` inside a native `<dialog class="oak-nav-drawer">` (`showModal()`, `@starting-style`, and `matchMedia` auto-close), authoritative `project.navigation` binding via `reconcileNavContainerChildren()`, and $\ge 44\,\text{px}$ touch targets produced identical navigation across all five tested viewports.
- **Multi-widget and Dark Mode hardening:** Grandchild `FOCUS` stack resolution, hidden modal geometry preservation (`allowHiddenModal`), popover viewport-anchor fallback, semantic Dark Mode token mapping (`mapThemeAutoColor()` + `.oak-alert` contrast rules), and full-page scrollable gradients (`min-block-size: max(100dvh, ...)` with `background-attachment: fixed`) eliminated the remaining edge-case regressions.

#### 4. Lighthouse standards audit

Across all four multi-page sites (`index.html`, Mobile and Desktop), compiled output scored 100/100 Performance (`1.5 s` FCP, zero console errors) and 96/96 Best Practices. Accessibility and SEO scored 98/95 and 100 (`Aetheris`), 95/95 and 91 (`Artist Portfolio`), 92/93 and 90 (`Culinary Bistro`), and 92/93 and 91 (`Nebula SaaS`). Automated heading-order and meta-description linting are clear next steps to bring user-authored templates to 100 across all categories.

## Part IV: Research positioning and academic contributions

Oak Studio and the Oak Compiler make two research contributions across Human–Computer Interaction and Compilers / Software Engineering, alongside direct Information Systems and Technology Management implications:

1. **HCI and end-user web authoring (UIST / CHI / EICS):** Shows how a single recursive `Oak → Page → View → Acorn` tree, paired with the 1:1 Leaf Acorn Rule and FOCUS / GO BACK container scoping, unifies freeform visual design, editable composite widgets, and multi-viewport responsiveness without requiring non-coders to manage raw HTML or CSS.
2. **Compilers and layout verification (`paper.tex`, PLDI / OOPSLA / ICSE):** Formalizes the three-stage `Reconciler → OakIR → Layered Baseline Web Output` pipeline. Separating `classRefs` from `instanceOverrides` and pairing Chrome CDP parity testing with Lighthouse audits reconciles pixel-accurate canvas fidelity with modern web standards.
3. **Information Systems and Technology Management implications:** Storing projects as portable `.oak` JSON files and compiling them deterministically to dependency-free static web output in the browser eliminates recurring SaaS platform fees and vendor lock-in for non-technical founders, educators, and small organizations.

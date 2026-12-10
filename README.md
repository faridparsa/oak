# Oak Studio & The Oak Compiler

**Author:** Farid Parsa  
**Live Demo:** [https://faridparsa.github.io/oak/](https://faridparsa.github.io/oak/)  
**Paper & Documentation:** [Research Paper (PDF)](./docs/Parsa_2026_Oak_Studio_and_Compiler.pdf) · [Complete System Documentation](./docs/OAK_COMPLETE_DOCUMENTATION.md)  
**Architecture:** Local-First, Zero-Backend Vanilla ES Modules (HTML5 / CSS / JS)  
**License:** [MIT](./LICENSE)

**Oak Studio** is an experimental, local-first visual web authoring environment and three-stage compiler designed to bridge freeform canvas editing with clean, standards-compliant HTML5, layered CSS, and minimal progressive-enhancement JavaScript.

## Verified Results

- **Automated Tests & E2E:** **82 / 82** unit & integration tests passing (`node --test`); **162 / 162** real-Chrome Studio-to-Preview-to-Export E2E parity checks passing across `390–1920 px`.
- **Cross-VIEW Bounding-Box Parity:** **100% (`50 / 50`)** freeform root parity ($\le 1\,\text{px}$) under **Oak-Clamped**; **59.15%–79.17%** across four multi-**PAGE** sites under intentional anti-clip `min-block-size` expansion in **Oak-Fluid**.
- **Output Economy (`Oak-Fluid` vs. `Legacy`):** **−51.11% to −74.88%** raw HTML, **−43.93% to −57.95%** JS, and **−5.39% to −47.49%** raw bundle size across four multi-**PAGE** sites (`16–62` deduplicated `.oak-*` classes).
- **Lighthouse (`index.html`):** **100 / 100 Performance** and **96 / 96 Best Practices** across all four multi-**PAGE** sites (**100 SEO** and **98 / 95 Accessibility** on `Aetheris Abyssal Observatory`).

## Core Concepts

- **Recursive Tree (`Oak → PAGE → VIEW → ACORN`):** Every element in Oak—from the top-level Site Map down to **PAGE**s, responsive **VIEW**s (**MOBILE**, **NORMAL**, **WIDE**, **EXTRA WIDE**), containers, and atomic elements—is represented as a recursive **ACORN** node.
- **1:1 Leaf ACORN Rule:** Every atomic HTML element lives inside a Leaf ACORN sized at `100% × 100%` of its parent wrapper so text, inputs, and attributes are edited directly on the **PAGE**, while **FOCUS → / ← GO BACK** spatial scoping is reserved for **Container ACORN**s.
- **Three-Stage Oak Compiler (`src/compiler/`):**
  1. **Stage 1 (`reconciler.js`):** Reconciles all four responsive **VIEW** trees per **PAGE** via `viewSyncId`, unwraps 1:1 Leaf ACORNs, and emits `presentIn` visibility metadata.
  2. **Stage 2 (`irBuilder.js`):** Lowers the unified AST into a typed `OakIR`, hoisting `--oak-*` design tokens, deduplicating shared semantic `.oak-*` classes (`classRefs`), and isolating per-instance geometry and sparse **VIEW** diffs (`instanceOverrides`).
  3. **Stage 3 (`cssEmitter.js`, `htmlEmitter.js`, `index.js`):** Targets both the in-studio sandboxed **PREVIEW** `<iframe>` (`previewBuilder.js`) and static `.zip` HTML5/CSS/JS export (`staticExporter.js`) using `@layer`, logical CSS properties, `<details name="...">` accordions, `<dialog>` modals/drawers, Popover API dropdowns, and CSS Scroll-Driven Animations.

## Repository Structure

```text
src/
  compiler/    # 3-stage compiler (reconciler, irBuilder, cssEmitter, htmlEmitter, index, previewBuilder, staticExporter)
  core/        # Schema, state management, Navigation v2, design tokens, .oak serialization
  storage/     # IndexedDB auto-save & local project persistence
  styles/      # Studio shell & canvas stylesheets
  ui/          # Studio canvas, inspector, tool dock, and offline image studio
  index.html   # Studio entry point
  main.js      # Studio bootstrap & event wiring
tests/         # Unit and integration tests (node --test)
scripts/       # Chrome CDP E2E audit (studio-e2e-audit.mjs) & 5-project compiler benchmark (benchmark-compiler.mjs)
```

## Quick Start

Try Oak Studio directly in your browser at **[https://faridparsa.github.io/oak/](https://faridparsa.github.io/oak/)**, or serve the repository root locally:

```bash
python3 -m http.server 8080
# Open http://localhost:8080/src/index.html
```

## Verification & Benchmarks

- **Unit & Integration Tests:**
  ```bash
  node --test tests/feature-*.test.js
  ```
- **Real-Browser Studio-to-Preview-to-Export E2E Audit:**
  ```bash
  node scripts/studio-e2e-audit.mjs
  ```
- **5-Project Compiler Benchmark** (`Default Blank Project`, `Aetheris Abyssal Observatory`, `Artist Portfolio`, `Culinary Bistro`, and `Nebula SaaS`):
  ```bash
  node scripts/benchmark-compiler.mjs
  ```

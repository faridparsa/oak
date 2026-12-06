# Oak Studio & The Oak Compiler

**Author:** Farid Parsa  
**Architecture:** Local-First, Zero-Backend Vanilla ES Modules (HTML5 / CSS / JS)

**Oak Studio** is an experimental, local-first visual web authoring environment and three-stage compiler designed to bridge freeform canvas editing with clean, standards-compliant HTML5, layered CSS, and minimal progressive-enhancement JavaScript.

## Core Concepts

- **Recursive Tree (`Oak → PAGE → VIEW → ACORN`):** Every element in Oak—from the top-level Site Map down to **PAGE**s, responsive **VIEW**s (**MOBILE**, **NORMAL**, **WIDE**, **EXTRA WIDE**), containers, and atomic elements—is represented as a recursive **ACORN** node.
- **1:1 Leaf ACORN Rule:** Every atomic HTML element lives inside a Leaf ACORN sized at `100% × 100%` of its parent wrapper so text, inputs, and attributes are edited directly on the **PAGE**, while **FOCUS → / ← GO BACK** spatial scoping is reserved for **Container ACORN**s.
- **Three-Stage Oak Compiler (`src/compiler/`):**
  1. **Stage 1 (`reconciler.js`):** Reconciles all four responsive **VIEW** trees per **PAGE** via `viewSyncId`, unwraps 1:1 Leaf ACORNs, and emits `presentIn` visibility metadata.
  2. **Stage 2 (`irBuilder.js`):** Lowers the unified AST into a typed `OakIR`, hoisting `--oak-*` design tokens, deduplicating shared semantic `.oak-*` classes (`classRefs`), and isolating per-instance geometry and sparse **VIEW** diffs (`instanceOverrides`).
  3. **Stage 3 (`cssEmitter.js`, `htmlEmitter.js`, `index.js`):** Targets both the in-studio sandboxed **PREVIEW** `<iframe>` and static `.zip` HTML5/CSS/JS export using `@layer`, logical CSS properties, `<details name="...">` accordions, `<dialog>` modals/drawers, Popover API dropdowns, and CSS Scroll-Driven Animations.

## Repository Structure

```text
src/
  compiler/    # Three-stage Oak Compiler (reconciler, irBuilder, cssEmitter, htmlEmitter, index)
  core/        # Schema, state management, navigation v2, design tokens, .oak serialization
  ui/          # Studio canvas, inspector, tool dock, image studio, preview builder
  index.html   # Studio entry point
tests/         # Unit and integration tests (node --test)
scripts/       # Chrome CDP E2E audit (studio-e2e-audit.mjs) and compiler benchmark harness
```

## Quick Start

Serve the repository root with any static HTTP server and open `/src/index.html`:

```bash
python3 -m http.server 8080
# Open http://localhost:8080/src/index.html
```

## Verification

- **Unit & Integration Tests (82/82 passing):**
  ```bash
  node --test tests/feature-*.test.js
  ```
- **Real-Browser Studio-to-Preview-to-Export E2E Audit (162/162 passing):**
  ```bash
  node scripts/studio-e2e-audit.mjs
  ```
- **Multi-Site Compiler Benchmark (`Output Economy`, `Bounding-Box Parity`, `Lighthouse`):**
  ```bash
  node scripts/benchmark-compiler.mjs
  ```

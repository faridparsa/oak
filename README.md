# Oak Studio

Oak Studio is a local-first visual web authoring environment and three-stage static site compiler. It lets authors design multi-page sites on a responsive canvas and compile them to static HTML5, layered CSS, and vanilla JavaScript with zero backend or build toolchain. Built in vanilla ES modules with IndexedDB persistence, it runs directly in any modern browser at [faridparsa.github.io/oak](https://faridparsa.github.io/oak/).

## Architecture

- Recursive tree model: every project follows an `Oak → PAGE → VIEW → ACORN` hierarchy. Each PAGE holds four responsive VIEWs (MOBILE, NORMAL, WIDE, EXTRA WIDE) composed of nested ACORN nodes.
- 1:1 Leaf ACORN rule: atomic HTML elements sit inside a Leaf ACORN sized to 100% of its parent wrapper. Authors edit text, inputs, and attributes directly on the PAGE, while FOCUS and GO BACK navigation scopes into Container ACORNs.
- Authoring and export parity: the in-studio PREVIEW iframe and the static `.zip` exporter call the same compiler pipeline so layout geometry and interactive states match across environments.

## Compiler pipeline

| Stage | Module | Role |
| :--- | :--- | :--- |
| Reconciler | `src/compiler/reconciler.js` | Merges the four VIEW trees per PAGE via `viewSyncId`, unwraps 1:1 Leaf ACORNs, and computes `presentIn` visibility. |
| IR builder | `src/compiler/irBuilder.js` | Builds a typed `OakIR`, hoists `--oak-*` design tokens, deduplicates shared `.oak-*` classes, and isolates sparse VIEW diffs. |
| CSS emitter | `src/compiler/cssEmitter.js` | Emits `@layer`-ordered CSS with logical properties, responsive media queries, and dark-mode overrides. |
| HTML emitter | `src/compiler/htmlEmitter.js` | Outputs semantic HTML5 using native `<details>` accordions, `<dialog>` modals, and Popover API menus. |
| Packager | `src/compiler/previewBuilder.js`, `src/compiler/staticExporter.js` | Builds the sandboxed PREVIEW document or packages a static `.zip` bundle with `oak.js`, `robots.txt`, and `sitemap.xml`. |

## Verified benchmarks

All checks run against the current compiler (`Oak-Fluid`) using Node `v26.10.0`, Google Chrome `158.0.8127.108`, and Lighthouse `13.7.0`.

- Unit and integration tests: 82/82 passing (`node --test tests/feature-*.test.js`).
- Browser E2E audit: 162/162 Studio-to-Preview-to-Export checks passing across `390–1920 px` (`node scripts/studio-e2e-audit.mjs`).
- Cross-VIEW bounding-box parity: 100% (50/50 freeform roots within `1 px`) under strict `Oak-Clamped` height clamping, and 59.15%–79.17% across four multi-PAGE sites under anti-clip `min-block-size` expansion in `Oak-Fluid`.

| Project | HTML delta | JS delta | Raw bundle delta | Shared `.oak-*` | Lighthouse (Perf / A11y / BP / SEO) |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Default Blank (1-PAGE) | -93.38% | +68.22% | +45.29% | 0 | — |
| Aetheris Observatory (3-PAGE) | -51.11% | -43.93% | -5.39% | 62 | 100 / 98–95 / 96 / 100 |
| Artist Portfolio (4-PAGE) | -61.60% | -57.95% | -10.55% | 29 | 100 / 95 / 96 / 91 |
| Culinary Bistro (3-PAGE) | -74.88% | -43.93% | -33.14% | 16 | 100 / 92–93 / 96 / 90 |
| Nebula SaaS (3-PAGE) | -68.83% | -43.93% | -47.49% | 28 | 100 / 92–93 / 96 / 91 |

## Quick start

Open the hosted app at [faridparsa.github.io/oak](https://faridparsa.github.io/oak/), or serve the repository locally over HTTP:

```bash
python3 -m http.server 8080
# Open http://localhost:8080/src/index.html
```

Run the test suite, browser E2E audit, or 5-project compiler benchmark with Node:

```bash
node --test tests/feature-*.test.js
node scripts/studio-e2e-audit.mjs
node scripts/benchmark-compiler.mjs
```

## Documentation

- [Research Paper (PDF)](docs/Parsa_2026_Oak_Studio_and_Compiler.pdf)—compiler architecture, `OakIR` formalization, and multi-site evaluation.
- [Complete System Documentation](docs/OAK_COMPLETE_DOCUMENTATION.md)—design rationale, recursive ACORN model, and benchmark methodology.

## License

MIT License. See [LICENSE](LICENSE).

# Oak Studio

[Live Studio](https://faridparsa.github.io/oak/) · [Research Paper (Zenodo DOI: 10.5281/zenodo.25047878)](https://doi.org/10.5281/zenodo.25047878) · [PDF (in repo)](docs/Parsa_2026_Oak_Studio_and_Compiler.pdf) · [System Documentation](docs/OAK_COMPLETE_DOCUMENTATION.md)

Oak Studio is a local-first visual web authoring environment and three-stage static site compiler. Authors design multi-page sites on a responsive canvas and compile them to static HTML5, layered CSS, and vanilla JavaScript with zero backend or build toolchain. Built in vanilla ES modules with IndexedDB persistence, it runs directly in any modern browser at [faridparsa.github.io/oak](https://faridparsa.github.io/oak/).

## Research context

Visual website builders face two linked problems: giving non-coders a clear spatial model for responsive multi-page design without exposing raw DOM nesting, and compiling that canvas into clean, standards-compliant HTML, CSS, and JavaScript with pixel-accurate fidelity. Single-pass visual exporters often drift between editor preview and static export, duplicate markup across breakpoints, and emit verbose per-node styles.

Oak Studio addresses both problems with one recursive authoring primitive (`Oak → PAGE → VIEW → ACORN`) paired with a deterministic three-stage compiler (`reconciler.js` → typed `OakIR` → `@layer` CSS and semantic HTML5). Both the in-studio preview frame and the static `.zip` exporter call the same pipeline.

## Architecture

- Recursive tree model: every project follows an `Oak → PAGE → VIEW → ACORN` hierarchy. Each PAGE holds four responsive VIEWs (MOBILE, NORMAL, WIDE, EXTRA WIDE) composed of nested ACORN nodes.
- 1:1 Leaf ACORN rule: atomic HTML elements sit inside a Leaf ACORN sized to 100% of its parent wrapper. Authors edit text, inputs, and attributes directly on the PAGE, while FOCUS and GO BACK navigation scopes into Container ACORNs.
- Authoring and export parity: the in-studio PREVIEW iframe and the static `.zip` exporter call the same compiler pipeline so layout geometry and interactive states match across environments.

## Compiler pipeline

| Stage | Module | Role |
| :--- | :--- | :--- |
| Reconciler | `src/compiler/reconciler.js` | Merges the four VIEW trees per PAGE via `viewSyncId`, unwraps 1:1 Leaf Acorns, and computes `presentIn` visibility. |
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

## Quick start and reproducing the evaluation

Open the hosted app at [faridparsa.github.io/oak](https://faridparsa.github.io/oak/), or serve the repository locally over HTTP:

```bash
python3 -m http.server 8080
# Open http://localhost:8080/src/index.html
```

Reproduce the unit tests, Chrome E2E parity audit, and 5-project compiler benchmark locally with Node:

```bash
node --test tests/feature-*.test.js
node scripts/studio-e2e-audit.mjs
node scripts/benchmark-compiler.mjs
```

## Research paper and citation

- [Zenodo Preprint (DOI: 10.5281/zenodo.25047878)](https://doi.org/10.5281/zenodo.25047878)—archival preprint under CC BY 4.0.
- [Research Paper (PDF)](docs/Parsa_2026_Oak_Studio_and_Compiler.pdf)—compiler architecture, `OakIR` formalization, and multi-site evaluation.
- [Complete System Documentation](docs/OAK_COMPLETE_DOCUMENTATION.md)—design rationale, recursive ACORN model, and benchmark methodology.

```bibtex
@misc{parsa2026oak,
  author       = {Parsa, Farid},
  title        = {{Oak Studio and the Oak Compiler: A recursive nested canvas and lossless multi-viewport compilation pipeline for local-first web authoring}},
  year         = {2026},
  month        = dec,
  publisher    = {Zenodo},
  version      = {1.0},
  doi          = {10.5281/zenodo.25047878},
  url          = {https://doi.org/10.5281/zenodo.25047878}
}
```

## License

MIT License. See [LICENSE](LICENSE).

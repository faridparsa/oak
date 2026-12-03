# FEATURE-004 — Live New-Tab PREVIEW & Static Multi-Page HTML/CSS .zip Compiler

## Scope (Fast Track)
- Live new-tab `PREVIEW` (`100%` width, live resize reflow, page switcher pills, interactive links/forms).
- Deterministic multi-page static HTML + responsive CSS compiler across `390px`, `960px`, `1280px`, `1440px`.
- Zero-dependency `.zip` packager (`index.html`, `<page>.html`, `styles.css`).

## Tasks
- [x] `src/compiler/previewBuilder.js` — Standalone live preview HTML builder.
- [x] `src/compiler/staticExporter.js` — Semantic multi-page HTML + 4-breakpoint CSS compiler.
- [x] `src/compiler/zipWriter.js` — Pure JS PKZIP CRC-32 archive builder.
- [x] `tests/feature-003-004-sync-export.test.js` — Automated verification of preview, HTML/CSS compilation, and `.zip` archive integrity.

## Verification Criteria
- `node --test` passes all `FEATURE-004` assertions and generated `.zip` passes archive verification.

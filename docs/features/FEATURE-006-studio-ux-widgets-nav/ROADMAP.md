# FEATURE-006 — Studio UX, Context Menu, Nav Overhaul, Tier A Capabilities & Interactive Widgets

## Scope (Fast Track)
- [x] **Bug Fixes:** `previewBuilder.js` unsynced VIEW fallback to `normal` with dismissible notice + immediate PREVIEW after `Import .oak`; directly editable `nav` Acorn (`brandLabel` inline double-click + full `nav` controls in `Properties`).
- [x] **Right-Click Context Menu:** Floating menu (`src/ui/contextMenu.js`) on canvas Acorns and `Acorns` left tree (`Rename`/`Edit Text`, `Focus Inside`, `Duplicate`/`Cmd+D`, `Group`/`Ungroup`, `Copy Style`/`Paste Style`, `Order`, `Lock`/`Unlock`, `Hide`/`Show`, `Delete`).
- [x] **Navigation Overhaul:** `autoSyncPages`, `>6` item horizontal warning badge, `aria-current="page"` / `.is-active`, click-to-open dropdowns (`Escape`/outside click), `scroll-padding-top: 5rem` for sticky headers, and accessible slide-in mobile `drawer` (`>= 44px` tap targets).
- [x] **Tier A Capabilities:** Image Lightbox gallery, Asymmetrical Masonry Grid (`layout.mode: "masonry"`), Hover Effects & Scroll Reveal (`IntersectionObserver`), Working Static `<form>` export, `assets/` `data:` URI bundler, Image Focal Point (`objectPosition`) & safe rich inline text (`**bold**`, `*italic*`, `[label](url)`), Global Master Header/Footer (`isGlobal`), Duplicate PAGE + starter templates (`Blank`, `Portfolio Gallery`, `Restaurant Menu`, `Contact`), and Per-PAGE SEO + `sitemap.xml`.
- [x] **Tier B Widgets & Commerce:** `accordion`, `beforeafter`, `carousel`, `themetoggle`, and `product` (with interactive Bag Drawer).

## Verification Criteria
- [x] `node --test tests/feature-*.test.js` passes 100% (`30/30`), all `src/**/*.js` pass `/opt/homebrew/bin/node --check`, and the `<script>` inside `buildPreviewTabHtml()` passes `node --check`.

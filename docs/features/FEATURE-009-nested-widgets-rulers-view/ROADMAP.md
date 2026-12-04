# FEATURE-009: Nested Widget Groups, Full Reconstructability, 5 New Widgets, VIEW Right-Click Menu, and Interactive Ruler Guidelines

## Status
Implemented & Verified

## Scope
1. **Nested Sub-Group Rule for Repetitive Composite Acorns**
   - `carousel`: nested `Slide` Container Acorns (`image` + `heading` + `text`) across all 4 `VIEW`s; compiled cleanly in `previewBuilder.js` & `staticExporter.js`.
   - `accordion`: nested `Item` Container Acorns (`heading` + `text`) exported inside semantic `<details><summary>...</summary>...</details>`.
   - `beforeafter`: nested `Before` & `After` Container Acorns (`image` + label `text`) driving interactive before/after sliders.
   - `product`: replaced implicit variant strings with a real editable `<select>` child Acorn (reading `select.options`).
2. **In-App Instructions & Dynamic Item Addition**
   - Contextual `WIDGET_ROLE_GUIDE` instruction box + `+ Add Slide/Item/Tab/Tier/Testimonial` (`appendCompositeItem()`) buttons in Inspector and contextBar.
3. **Full Reconstructability from Base Acorns**
   - Container **Behavior / Widget Role** selector (`setContainerWidgetRole()`) in `inspector.js`.
   - Multi-option `<select>` Dropdown Options editor + compiler rendering.
   - Base `button` `onClickAction` (`none`, `navigate`, `toggle-theme`, `submit-form`, `dismiss-parent`) across Inspector, preview, and static export.
4. **5 New Composite Widgets**
   - Added `tabs`, `pricing`, `testimonials`, `countdown`, and `alert` across `constants.js`, `index.html` `#fly-widgets`, `leftPanel.js`, `state.js`, `inspector.js`, `previewBuilder.js`, and `staticExporter.js`.
5. **VIEW Right-Click Menu & Interactive Ruler Guidelines**
   - `showViewContextMenu()` on empty space of `#canvas` (Grid, Snap, Ruler toggles, Clear All Guides, View Properties).
   - Drag horizontal/vertical guide lines from `#ruler-top` / `#ruler-left` with live px readout, drag-move/remove, right-click `showGuideContextMenu()`, snapping in move/resize via `computeSmartGuides()`, and cross-page per-VIEW persistence in `root.guidesByView`.

## Verification Criteria
- `node --test tests/feature-*.test.js` passes all tests including `tests/feature-009-nested-widgets-rulers-view.test.js`.
- `find src -name '*.js' -exec node --check {} +` passes with zero errors, and generated preview & static export `<script>` blocks pass `node --check`.

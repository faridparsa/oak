# FEATURE-007 — Left Toolbox Reorganization, Color Mixer Palette, Buttons & Table Pickers, and Full Composite Acorn Editability

## Scope (Fast Track)
- [x] **Left Toolbox Cleanup & Reordering:** Remove standalone Link (`navlink`) button from `.tool-dock`; move Navigation (`#fly-nav`) and Interactive Widgets (`#fly-widgets`) above Text & Typography (`#fly-text`).
- [x] **Color Picking & Mixing Palette (`src/ui/colorPalette.js`):** Interactive `#fly-colors` popover anchored to `.swatch-box` with FG/BG swap, native/hex pickers, `EyeDropper` support with graceful fallback, Apply Fill / Apply Text Color, 2-color RGB Mixer with ratio slider (`0%–100%`), and 5-step auto tints/harmonies.
- [x] **Buttons Category (`#fly-buttons`) & Variants:** Move `themetoggle` into `#fly-buttons`, support `buttonVariant` (`solid`, `outline`, `ghost`, `pill`, `icon`, `submit`) and optional `icon` across studio canvas, Inspector, `previewBuilder.js`, and `staticExporter.js`.
- [x] **Table Grid Picker & Themes (`#fly-table`):** Interactive `8 × 8` hover/drag grid picker inside `#fly-table`, pre-built `buildTableData(rows, cols)`, and 5 selectable `tableTheme` presets (`minimal`, `striped`, `accent`, `dark`, `bordered`) across canvas, Inspector, `previewBuilder.js`, and `staticExporter.js`.
- [x] **Composite Acorn Editability:** `convertAcornToEditableContainer(acornOrId)` converting `nav`, `accordion`, `beforeafter`, `carousel`, and `product` into real `flex-row`/`flex-col` Container Acorns with child Acorns (including `themetoggle` when enabled); `menu.includeThemeToggle` + `"+ Add Dark Mode Toggle"` in `Properties` and `Navigation`; double-click inline editing on `accordion`, `product`, `button`, and `themetoggle`.

## Verification Criteria
- [x] `node --test tests/feature-*.test.js` passes 100% (`36/36`), including `tests/feature-007-toolbox-editability.test.js`.
- [x] All `.js` files in `src/` pass `/opt/homebrew/bin/node --check`.

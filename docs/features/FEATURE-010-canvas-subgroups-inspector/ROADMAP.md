# FEATURE-010: Recursive Canvas Sub-Group Rendering, Focused Container Properties, Top-of-Properties Widget Item Manager, and Light-Blue Widget Overflow Indicators

## Status
Implemented & Verified

## Scope
1. **Recursive Canvas Rendering & Carousel / Tabs Active Preview (`src/ui/canvasStage.js`, `src/styles/studio.css`)**
   - Updated `renderContainerInnerChildren()` to render nested `type === "group"` sub-groups recursively (fill, border, radius, opacity, background image, and inner leaf ACORNs).
   - Added specialized canvas previews for `carousel` (active slide via `_previewIdx || 0`, subtle arrows, dot strip) and `tabs` (interactive tab-bar header with active tab highlighted + active tab panel content).
2. **Focused Container Properties When Nothing Inside Is Selected (`src/ui/inspector.js`)**
   - Updated `renderInspector()` so when `!layer` and `studio.getCurrentScopeAcorn()` is a non-leaf Container (`sc.type === "group" && !isLeafAcorn(sc)`), it renders `Container: <name> (Focused)` full properties including `Widget Guide & Items`, `Layout & Units`, `Typography & Color`, `Box & Effects`, and `HTML Attributes & Sync`.
3. **Top-of-Properties "Widget Guide & Items" Manager (`src/ui/inspector.js`, `src/core/state.js`, `src/styles/studio.css`)**
   - Added open `<details id="insp-widget-items-sec">` at the top of Container Properties showing `WIDGET_ROLE_GUIDE[role]`, child item rows (`preview`, `open/focus`, `up/down` reorder, `rename`, `duplicate`, `visible` toggle, `lock` toggle, `delete`), and prominent `+ Add Slide/Item/Tab/Tier/Testimonial` or `+ Add Child ACORN` buttons backed by `reorderChildItem()`, `duplicateChildItem()`, `deleteChildItem()`, and `toggleChildItemProp()`.
4. **Light-Blue "Renders in Widget" Overflow Boundary (`src/ui/canvasStage.js`, `src/styles/studio.css`)**
   - Added `isBehavioralOverflowScope()` so behavioral Containers (`carousel`, `tabs`, `accordion`, `pricing`, `testimonials`, `beforeafter`) and `overflow: "hidden" | "auto"` Containers render `.acorn-overflow-boundary.is-info`, `.acorn-overflow-item.acorn-overflow-info`, and `#overflow-alert-badge.is-info` in light blue (`#38bdf8`) labeled `ℹ N off-bounds (renders in widget)`, keeping yellow `⚠ N outside view` on VIEWs and standard freeform Containers.

## Verification Criteria
- `node --test tests/feature-*.test.js` passes all tests including `tests/feature-010-canvas-subgroups-inspector.test.js`.
- `find src -name '*.js' -exec node --check {} +` passes with zero errors.

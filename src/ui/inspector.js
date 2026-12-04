import {
  DEFAULT_CHILD_SIZING,
  DEFAULT_CONTAINER_LAYOUT,
  DEFAULT_VIEW_HEIGHT,
  MEDIA_SRC_TYPES,
  PLACEHOLDER_INPUT_TYPES,
  TEXT_PROP_TYPES,
  UNIT_MODES,
  VIEWPORTS
} from "../core/constants.js";
import { getLeafHtmlChild, isLeafAcorn } from "../core/schema.js";
import { escapeHtml } from "./renderElement.js";

const SVG = {
  forward: `<svg viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"/></svg>`,
  backward: `<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>`,
  toFront: `<svg viewBox="0 0 24 24"><line x1="5" y1="5" x2="19" y2="5"/><polyline points="17 14 12 9 7 14"/><line x1="12" y1="9" x2="12" y2="20"/></svg>`,
  toBack: `<svg viewBox="0 0 24 24"><line x1="5" y1="19" x2="19" y2="19"/><polyline points="17 10 12 15 7 10"/><line x1="12" y1="15" x2="12" y2="4"/></svg>`,
  alignLeft: `<svg viewBox="0 0 24 24"><line x1="4" y1="4" x2="4" y2="20"/><rect x="8" y="6" width="12" height="5" rx="1"/><rect x="8" y="13" width="8" height="5" rx="1"/></svg>`,
  alignTop: `<svg viewBox="0 0 24 24"><line x1="4" y1="4" x2="20" y2="4"/><rect x="6" y="8" width="5" height="12" rx="1"/><rect x="13" y="8" width="5" height="8" rx="1"/></svg>`,
  alignCenter: `<svg viewBox="0 0 24 24"><line x1="12" y1="3" x2="12" y2="21"/><rect x="5" y="6" width="14" height="5" rx="1"/><rect x="7" y="13" width="10" height="5" rx="1"/></svg>`,
  alignMiddle: `<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12"/><rect x="6" y="5" width="5" height="14" rx="1"/><rect x="13" y="7" width="5" height="10" rx="1"/></svg>`,
  alignRight: `<svg viewBox="0 0 24 24"><line x1="20" y1="4" x2="20" y2="20"/><rect x="4" y="6" width="12" height="5" rx="1"/><rect x="8" y="13" width="8" height="5" rx="1"/></svg>`,
  alignBottom: `<svg viewBox="0 0 24 24"><line x1="4" y1="20" x2="20" y2="20"/><rect x="6" y="4" width="5" height="12" rx="1"/><rect x="13" y="8" width="5" height="8" rx="1"/></svg>`
};

/**
 * Render Right Panel Properties Tab with collapsible sections:
 * Layout & Units, Typography & Color, Box & Effects, HTML Attributes & Sync.
 * Quiet Q&A is intentionally omitted per oak v1.0 architecture rules.
 */
export function renderInspector(studio, layer, onRender) {
  const box = document.getElementById("inspector");
  if (!box) return;
  const { state } = studio;

  if (state.selectedIds.length > 1) {
    box.innerHTML = `
      <div class="panel-header"><h3>${state.selectedIds.length} Acorns Selected</h3></div>
      <p style="color:var(--text-muted);margin:0;">Use the top Context Bar to align or group these Acorns into a Container folder.</p>
    `;
    return;
  }

  if (!layer) {
    const sc = studio.getCurrentScopeAcorn();
    const pg = studio.getCurrentPageAcorn();
    if (sc && sc.type === "view" && pg) {
      const vw = VIEWPORTS[state.currentViewport].width;
      box.innerHTML = `
        <div class="panel-header"><h3>Page Acorn: ${escapeHtml(pg.name)} (${escapeHtml(sc.name)})</h3></div>
        <div class="prop-grid">
          <div class="prop-field" style="grid-column:span 2;"><label>Page Name</label><input id="insp-page-name" value="${escapeHtml(pg.name)}"></div>
          <div class="prop-field"><label>Width (VIEW)</label><input type="number" value="${vw}" disabled title="Page width follows VIEW"></div>
          <div class="prop-field"><label>Height (Vertical)</label><input id="insp-view-height" type="number" min="240" value="${sc.height || DEFAULT_VIEW_HEIGHT}"></div>
        </div>
        <button class="btn" id="insp-del-page" style="width:100%;margin-bottom:8px;color:#f87171;">Delete Page Acorn</button>
        <p style="color:var(--text-dim);margin:0;font-size:11px;">Each PAGE Acorn holds 4 VIEW Acorns (Mobile, Normal, Wide, Extra Wide) and can be resized vertically.</p>
      `;
      box.querySelector("#insp-page-name").oninput = (e) => {
        pg.name = e.target.value;
        studio.notify("page-rename");
        onRender({ skipInspector: true });
      };
      box.querySelector("#insp-view-height").oninput = (e) => {
        sc.height = Math.max(240, Number(e.target.value) || DEFAULT_VIEW_HEIGHT);
        studio.notify("view-height");
        onRender({ skipInspector: true });
      };
      box.querySelector("#insp-del-page").onclick = () => {
        studio.deletePageAcorn(pg.id);
        onRender();
      };
      return;
    }

    box.innerHTML = `
      <div class="panel-header"><h3>Properties</h3></div>
      <p style="color:var(--text-dim);margin:0;">Select an Acorn (Shift+Click for multi-select), click a tool on the left dock, or press Cmd+V to paste an image.</p>
    `;
    return;
  }

  const leafChild = getLeafHtmlChild(layer);
  const htmlTarget = leafChild || layer;
  const isContainer = layer.type === "group" && !leafChild;
  const layout = isContainer ? { ...DEFAULT_CONTAINER_LAYOUT, ...(layer.layout || {}) } : null;
  const sizing = { ...DEFAULT_CHILD_SIZING, ...(layer.sizing || {}) };
  const unitMode = layer.unitMode || "px";
  const boxTarget = leafChild || layer;

  const containerLayoutHtml = isContainer
    ? `
      <div class="prop-grid" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border);">
        <div class="prop-field">
          <label>Container Layout</label>
          <select id="insp-layout-mode">
            <option value="freeform" ${layout.mode === "freeform" ? "selected" : ""}>Freeform (Absolute)</option>
            <option value="flex-row" ${layout.mode === "flex-row" ? "selected" : ""}>Flex Row</option>
            <option value="flex-col" ${layout.mode === "flex-col" ? "selected" : ""}>Flex Column</option>
            <option value="grid" ${layout.mode === "grid" ? "selected" : ""}>CSS Grid</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Grid Columns</label>
          <input id="insp-layout-cols" type="number" min="1" max="12" value="${layout.gridCols ?? 2}" ${layout.mode !== "grid" ? "disabled" : ""}>
        </div>
        <div class="prop-field"><label>Padding (px)</label><input id="insp-layout-pad" type="number" min="0" max="96" value="${layout.padding ?? 12}"></div>
        <div class="prop-field"><label>Gap (px)</label><input id="insp-layout-gap" type="number" min="0" max="96" value="${layout.gap ?? 12}"></div>
        <div class="prop-field">
          <label>Align Items</label>
          <select id="insp-layout-align">
            <option value="stretch" ${layout.alignItems === "stretch" ? "selected" : ""}>Stretch</option>
            <option value="flex-start" ${layout.alignItems === "flex-start" ? "selected" : ""}>Start</option>
            <option value="center" ${layout.alignItems === "center" ? "selected" : ""}>Center</option>
            <option value="flex-end" ${layout.alignItems === "flex-end" ? "selected" : ""}>End</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Justify</label>
          <select id="insp-layout-justify">
            <option value="flex-start" ${layout.justifyContent === "flex-start" ? "selected" : ""}>Start</option>
            <option value="center" ${layout.justifyContent === "center" ? "selected" : ""}>Center</option>
            <option value="flex-end" ${layout.justifyContent === "flex-end" ? "selected" : ""}>End</option>
            <option value="space-between" ${layout.justifyContent === "space-between" ? "selected" : ""}>Space Between</option>
          </select>
        </div>
      </div>`
    : "";

  const isTextLike = TEXT_PROP_TYPES.has(htmlTarget.type) || PLACEHOLDER_INPUT_TYPES.has(htmlTarget.type) || htmlTarget.type === "nav";
  const typographyHtml = isTextLike
    ? `
      <div class="prop-grid">
        ${TEXT_PROP_TYPES.has(htmlTarget.type)
          ? `<div class="prop-field" style="grid-column:span 2;"><label>Text</label><input id="insp-html-text" value="${escapeHtml(htmlTarget.text || "")}"></div>`
          : ""}
        ${PLACEHOLDER_INPUT_TYPES.has(htmlTarget.type)
          ? `<div class="prop-field" style="grid-column:span 2;"><label>Placeholder</label><input id="insp-html-ph" value="${escapeHtml(htmlTarget.placeholder || "")}"></div>`
          : ""}
        <div class="prop-field">
          <label>Font Family</label>
          <select id="insp-font-family">
            <option value="" ${!htmlTarget.fontFamily ? "selected" : ""}>System Sans</option>
            <option value="Inter, sans-serif" ${htmlTarget.fontFamily === "Inter, sans-serif" ? "selected" : ""}>Inter</option>
            <option value="Georgia, serif" ${htmlTarget.fontFamily === "Georgia, serif" ? "selected" : ""}>Georgia Serif</option>
            <option value="ui-monospace, Menlo, monospace" ${htmlTarget.fontFamily === "ui-monospace, Menlo, monospace" ? "selected" : ""}>Monospace</option>
          </select>
        </div>
        <div class="prop-field"><label>Font Size</label><input id="insp-html-fs" type="number" min="8" max="120" value="${htmlTarget.fontSize || 16}"></div>
        <div class="prop-field">
          <label>Font Weight</label>
          <select id="insp-font-weight">
            ${["400", "500", "600", "700", "800"].map(w => `<option value="${w}" ${String(htmlTarget.fontWeight || "400") === w ? "selected" : ""}>${w}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>Text Align</label>
          <select id="insp-text-align">
            ${["left", "center", "right"].map(a => `<option value="${a}" ${(htmlTarget.textAlign || "left") === a ? "selected" : ""}>${a}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field"><label>Line Height</label><input id="insp-line-height" type="number" step="0.05" min="0.8" max="3" value="${htmlTarget.lineHeight || 1.3}"></div>
        <div class="prop-field"><label>Letter Spacing</label><input id="insp-letter-spacing" type="number" step="0.2" min="-2" max="16" value="${htmlTarget.letterSpacing || 0}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Text Color</label><input id="insp-html-color" type="color" value="${htmlTarget.color || "#18181b"}"></div>
      </div>`
    : `<p style="color:var(--text-dim);margin:0;font-size:11px;">No text properties for this Acorn type.</p>`;

  let attrsHtml = "";
  if (MEDIA_SRC_TYPES.has(htmlTarget.type)) {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Source URL</label><input id="insp-html-src" value="${escapeHtml(htmlTarget.src || "")}" placeholder="https://..."></div>
      </div>`;
  }
  if (htmlTarget.type === "image") {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field"><label>Alt Text</label><input id="insp-img-alt" value="${escapeHtml(htmlTarget.alt || "")}" placeholder="Describe image"></div>
        <div class="prop-field">
          <label>Object Fit</label>
          <select id="insp-img-fit">
            ${["cover", "contain", "fill"].map(f => `<option value="${f}" ${(htmlTarget.objectFit || "cover") === f ? "selected" : ""}>${f}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field"><label>Brightness (${htmlTarget.brightness ?? 100}%)</label><input id="insp-img-bright" type="range" min="50" max="150" value="${htmlTarget.brightness ?? 100}"></div>
        <div class="prop-field"><label>Contrast (${htmlTarget.contrast ?? 100}%)</label><input id="insp-img-contrast" type="range" min="50" max="150" value="${htmlTarget.contrast ?? 100}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Saturate (${htmlTarget.saturate ?? 100}%)</label><input id="insp-img-sat" type="range" min="0" max="200" value="${htmlTarget.saturate ?? 100}"></div>
      </div>`;
  }
  if (["navlink", "button"].includes(htmlTarget.type)) {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field"><label>External href</label><input id="insp-attr-href" value="${escapeHtml(htmlTarget.href || "")}" placeholder="https://..."></div>
        <div class="prop-field">
          <label>Target</label>
          <select id="insp-attr-target">
            <option value="_self" ${(htmlTarget.target || "_self") === "_self" ? "selected" : ""}>Same Tab (_self)</option>
            <option value="_blank" ${htmlTarget.target === "_blank" ? "selected" : ""}>New Tab (_blank)</option>
          </select>
        </div>
      </div>`;
  }
  if (["textbox", "email", "password", "number", "textarea", "select", "checkbox", "radio", "date", "range"].includes(htmlTarget.type)) {
    attrsHtml += `
      <div class="prop-grid" style="margin-bottom:8px;">
        <label class="prop-check"><input type="checkbox" id="insp-attr-required" ${htmlTarget.required ? "checked" : ""}> Required</label>
        <label class="prop-check"><input type="checkbox" id="insp-attr-disabled" ${htmlTarget.disabled ? "checked" : ""}> Disabled</label>
      </div>`;
  }
  if (htmlTarget.type === "table") {
    const colsStr = (htmlTarget.columns || ["Col 1", "Col 2", "Col 3"]).join(", ");
    const rowsStr = (htmlTarget.rows || [["Cell", "Cell", "Cell"]]).map(r => r.join(", ")).join("\n");
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Columns (comma separated)</label><input id="insp-tbl-cols" value="${escapeHtml(colsStr)}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Rows (one line per row)</label><textarea id="insp-tbl-rows" rows="3">${escapeHtml(rowsStr)}</textarea></div>
      </div>`;
  }
  if (htmlTarget.type === "nav") {
    const menus = studio.state.navigation.menus || [];
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;">
          <label>Bound Menu</label>
          <select id="insp-nav-menuid">
            ${menus.map(m => `<option value="${m.id}" ${(htmlTarget.menuId || studio.state.navigation.activeMenuId) === m.id ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <button class="btn" id="insp-open-nav-tab" style="width:100%;margin-bottom:8px;">Edit Menu in Navigation Tab &rarr;</button>`;
  }

  box.innerHTML = `
    <div class="panel-header"><h3>${escapeHtml(layer.name)}${leafChild ? ' <span class="doc-badge" style="font-size:9px;">1:1 Leaf</span>' : ""}</h3></div>

    <details class="insp-section" open>
      <summary>Layout &amp; Units</summary>
      <div class="attr-group" style="border:none;margin-bottom:6px;padding-bottom:0;">
        <div class="attr-title">Layering</div>
        <div class="icon-row cols-4">
          <button class="icon-action" data-order="forward" title="Bring Forward">${SVG.forward}<span>Forward</span></button>
          <button class="icon-action" data-order="backward" title="Send Backward">${SVG.backward}<span>Backward</span></button>
          <button class="icon-action" data-order="front" title="Bring to Front">${SVG.toFront}<span>To Front</span></button>
          <button class="icon-action" data-order="back" title="Send to Back">${SVG.toBack}<span>To Back</span></button>
        </div>
      </div>
      <div class="attr-group" style="border:none;margin-bottom:6px;padding-bottom:0;">
        <div class="attr-title">Alignment</div>
        <div class="icon-row cols-6">
          <button class="icon-action" data-align="left" title="Align Left">${SVG.alignLeft}<span>Left</span></button>
          <button class="icon-action" data-align="top" title="Align Top">${SVG.alignTop}<span>Top</span></button>
          <button class="icon-action" data-align="center" title="Align Center">${SVG.alignCenter}<span>Center</span></button>
          <button class="icon-action" data-align="middle" title="Align Middle">${SVG.alignMiddle}<span>Middle</span></button>
          <button class="icon-action" data-align="right" title="Align Right">${SVG.alignRight}<span>Right</span></button>
          <button class="icon-action" data-align="bottom" title="Align Bottom">${SVG.alignBottom}<span>Bottom</span></button>
        </div>
      </div>
      <div class="prop-grid">
        <div class="prop-field"><label>Acorn Name</label><input id="insp-name" value="${escapeHtml(layer.name)}"></div>
        <div class="prop-field"><label>Rotation (&deg;)</label><input id="insp-rot" type="number" value="${layer.rotation || 0}"></div>
        <div class="prop-field"><label>X</label><input id="insp-x" type="number" value="${layer.x || 0}"></div>
        <div class="prop-field"><label>Y</label><input id="insp-y" type="number" value="${layer.y || 0}"></div>
        <div class="prop-field"><label>W</label><input id="insp-w" type="number" min="16" value="${layer.width || 120}"></div>
        <div class="prop-field"><label>H</label><input id="insp-h" type="number" min="4" value="${layer.height || 32}"></div>
        <div class="prop-field">
          <label>Size Unit Mode</label>
          <select id="insp-unit-mode">
            ${UNIT_MODES.map(u => `<option value="${u}" ${unitMode === u ? "selected" : ""}>${u}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>Width Sizing</label>
          <select id="insp-sizing-w">
            <option value="fixed" ${sizing.widthMode === "fixed" ? "selected" : ""}>Fixed</option>
            <option value="fill" ${sizing.widthMode === "fill" ? "selected" : ""}>Fill Container</option>
            <option value="percent" ${sizing.widthMode === "percent" ? "selected" : ""}>Percent (%)</option>
            <option value="cqi" ${sizing.widthMode === "cqi" ? "selected" : ""}>Container (cqi)</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Height Sizing</label>
          <select id="insp-sizing-h">
            <option value="fixed" ${sizing.heightMode === "fixed" ? "selected" : ""}>Fixed</option>
            <option value="fill" ${sizing.heightMode === "fill" ? "selected" : ""}>Fill Container</option>
            <option value="dvh" ${sizing.heightMode === "dvh" ? "selected" : ""}>Viewport (dvh)</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Width % / cqi</label>
          <input id="insp-width-pct" type="number" min="5" max="100" value="${layer.widthPercent || 50}" ${!["percent", "cqi"].includes(sizing.widthMode) ? "disabled" : ""}>
        </div>
      </div>
      ${containerLayoutHtml}
    </details>

    <details class="insp-section" open>
      <summary>Typography &amp; Color</summary>
      ${typographyHtml}
    </details>

    <details class="insp-section" open>
      <summary>Box &amp; Effects</summary>
      <div class="prop-grid">
        <div class="prop-field"><label>Fill</label><input id="insp-box-fill" type="color" value="${boxTarget.fill || "#ffffff"}"></div>
        <div class="prop-field"><label>Border Color</label><input id="insp-border-color" type="color" value="${boxTarget.borderColor || boxTarget.stroke || "#cbd5e1"}"></div>
        <div class="prop-field"><label>Border Width (px)</label><input id="insp-border-width" type="number" min="0" max="24" value="${boxTarget.borderWidth || 0}"></div>
        <div class="prop-field"><label>Border Radius (px)</label><input id="insp-box-radius" type="number" min="0" max="100" value="${boxTarget.radius || 0}"></div>
        <div class="prop-field">
          <label>Box Shadow</label>
          <select id="insp-box-shadow">
            <option value="none" ${(boxTarget.boxShadow || "none") === "none" ? "selected" : ""}>None</option>
            <option value="sm" ${boxTarget.boxShadow === "sm" ? "selected" : ""}>Small</option>
            <option value="md" ${boxTarget.boxShadow === "md" ? "selected" : ""}>Medium</option>
            <option value="lg" ${boxTarget.boxShadow === "lg" ? "selected" : ""}>Large</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Overflow</label>
          <select id="insp-overflow">
            <option value="visible" ${(layer.overflow || "visible") === "visible" ? "selected" : ""}>Visible</option>
            <option value="hidden" ${layer.overflow === "hidden" ? "selected" : ""}>Hidden</option>
            <option value="auto" ${layer.overflow === "auto" ? "selected" : ""}>Auto Scroll</option>
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Opacity (${Math.round((layer.opacity ?? 1) * 100)}%)</label><input id="insp-opacity" type="range" min="0.1" max="1" step="0.05" value="${layer.opacity ?? 1}"></div>
      </div>
    </details>

    <details class="insp-section" open>
      <summary>HTML Attributes &amp; Sync</summary>
      ${attrsHtml}
      <div class="prop-field" style="margin-bottom:6px;">
        <label>Link to Page Acorn</label>
        <select id="insp-link-to">
          <option value="">None</option>
          ${state.pages.map(p => `<option value="${p.id}" ${layer.linkTo === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
        </select>
      </div>
      ${layer.syncId
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;"><span class="doc-badge" style="color:#93c5fd;border-color:var(--accent);">Synced across pages</span><button class="btn" id="insp-unlink-btn">Unlink</button></div>`
        : `<button class="btn" id="insp-save-comp-btn" style="width:100%;margin-bottom:6px;">Save to Saved Acorns (Synced)</button>`
      }
      <button class="btn" id="insp-vis-btn" style="width:100%;">${layer.visible !== false ? "Hide in " + state.currentViewport : "Show in " + state.currentViewport}</button>
    </details>
  `;

  const updateProp = (key, val, skipSelf = false) => {
    studio.updateAcornProp(layer, key, val);
    onRender({ skipInspector: skipSelf });
  };
  const updateHtmlProp = (key, val, skipSelf = false) => {
    studio.updateHtmlProp(layer, key, val);
    onRender({ skipInspector: skipSelf });
  };

  box.querySelectorAll("[data-order]").forEach(btn => {
    btn.onclick = () => { studio.moveLayerOrder(layer.id, btn.dataset.order); onRender(); };
  });
  box.querySelectorAll("[data-align]").forEach(btn => {
    btn.onclick = () => { studio.alignSingleLayer(btn.dataset.align); onRender(); };
  });

  box.querySelector("#insp-name").oninput = (e) => updateProp("name", e.target.value, true);
  box.querySelector("#insp-rot").oninput = (e) => updateProp("rotation", Number(e.target.value) || 0, true);
  box.querySelector("#insp-x").oninput = (e) => updateProp("x", Math.max(0, Number(e.target.value) || 0), true);
  box.querySelector("#insp-y").oninput = (e) => updateProp("y", Math.max(0, Number(e.target.value) || 0), true);
  box.querySelector("#insp-w").oninput = (e) => updateProp("width", Math.max(16, Number(e.target.value) || 16), true);
  box.querySelector("#insp-h").oninput = (e) => updateProp("height", Math.max(4, Number(e.target.value) || 4), true);
  box.querySelector("#insp-unit-mode").onchange = (e) => updateProp("unitMode", e.target.value, true);
  box.querySelector("#insp-sizing-w").onchange = (e) => {
    studio.updateChildSizing(layer, { widthMode: e.target.value });
    onRender();
  };
  box.querySelector("#insp-sizing-h").onchange = (e) => {
    studio.updateChildSizing(layer, { heightMode: e.target.value });
    onRender();
  };
  box.querySelector("#insp-width-pct").oninput = (e) => {
    studio.updateChildSizing(layer, {}, Number(e.target.value) || 50);
    onRender({ skipInspector: true });
  };
  box.querySelector("#insp-opacity").oninput = (e) => updateProp("opacity", Number(e.target.value), true);

  if (isContainer) {
    box.querySelector("#insp-layout-mode").onchange = (e) => { studio.updateContainerLayout(layer, { mode: e.target.value }); onRender(); };
    box.querySelector("#insp-layout-cols").oninput = (e) => { studio.updateContainerLayout(layer, { gridCols: Math.max(1, Number(e.target.value) || 2) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-pad").oninput = (e) => { studio.updateContainerLayout(layer, { padding: Math.max(0, Number(e.target.value) || 0) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-gap").oninput = (e) => { studio.updateContainerLayout(layer, { gap: Math.max(0, Number(e.target.value) || 0) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-align").onchange = (e) => { studio.updateContainerLayout(layer, { alignItems: e.target.value }); onRender(); };
    box.querySelector("#insp-layout-justify").onchange = (e) => { studio.updateContainerLayout(layer, { justifyContent: e.target.value }); onRender(); };
  }

  const bindHtml = (sel, prop, transform = v => v, eventName = "oninput") => {
    const el = box.querySelector(sel);
    if (el) el[eventName] = (e) => updateHtmlProp(prop, transform(e.target.value), true);
  };
  bindHtml("#insp-html-text", "text");
  bindHtml("#insp-html-ph", "placeholder");
  bindHtml("#insp-font-family", "fontFamily", v => v, "onchange");
  bindHtml("#insp-html-fs", "fontSize", v => Math.max(8, Number(v) || 14));
  bindHtml("#insp-font-weight", "fontWeight", v => v, "onchange");
  bindHtml("#insp-text-align", "textAlign", v => v, "onchange");
  bindHtml("#insp-line-height", "lineHeight", v => Number(v) || 1.3);
  bindHtml("#insp-letter-spacing", "letterSpacing", v => Number(v) || 0);
  bindHtml("#insp-html-color", "color");

  bindHtml("#insp-box-fill", "fill");
  bindHtml("#insp-border-color", "borderColor");
  bindHtml("#insp-border-width", "borderWidth", v => Math.max(0, Number(v) || 0));
  bindHtml("#insp-box-radius", "radius", v => Math.max(0, Number(v) || 0));
  bindHtml("#insp-box-shadow", "boxShadow", v => v, "onchange");
  box.querySelector("#insp-overflow").onchange = (e) => updateProp("overflow", e.target.value, true);

  bindHtml("#insp-html-src", "src");
  bindHtml("#insp-img-alt", "alt");
  bindHtml("#insp-img-fit", "objectFit", v => v, "onchange");
  bindHtml("#insp-img-bright", "brightness", v => Number(v));
  bindHtml("#insp-img-contrast", "contrast", v => Number(v));
  bindHtml("#insp-img-sat", "saturate", v => Number(v));
  bindHtml("#insp-attr-href", "href");
  bindHtml("#insp-attr-target", "target", v => v, "onchange");

  const reqChk = box.querySelector("#insp-attr-required");
  if (reqChk) reqChk.onchange = (e) => updateHtmlProp("required", Boolean(e.target.checked), true);
  const disChk = box.querySelector("#insp-attr-disabled");
  if (disChk) disChk.onchange = (e) => updateHtmlProp("disabled", Boolean(e.target.checked), true);

  const tblCols = box.querySelector("#insp-tbl-cols");
  if (tblCols) tblCols.oninput = (e) => updateHtmlProp("columns", e.target.value.split(",").map(s => s.trim()).filter(Boolean), true);
  const tblRows = box.querySelector("#insp-tbl-rows");
  if (tblRows) tblRows.oninput = (e) => updateHtmlProp("rows", e.target.value.split("\n").map(line => line.split(",").map(c => c.trim())), true);

  const navSel = box.querySelector("#insp-nav-menuid");
  if (navSel) navSel.onchange = (e) => updateHtmlProp("menuId", e.target.value, true);
  const openNavBtn = box.querySelector("#insp-open-nav-tab");
  if (openNavBtn) {
    openNavBtn.onclick = () => {
      studio.state.rightTab = "navigation";
      onRender();
    };
  }

  box.querySelector("#insp-link-to").onchange = (e) => {
    studio.updateAcornProp(layer, "linkTo", e.target.value || "");
    studio.recordHistory(`Linked ${layer.name}`);
    onRender();
  };

  const unlinkBtn = box.querySelector("#insp-unlink-btn");
  if (unlinkBtn) unlinkBtn.onclick = () => { studio.unlinkSelectedAcorn(); onRender(); };
  const saveCompBtn = box.querySelector("#insp-save-comp-btn");
  if (saveCompBtn) saveCompBtn.onclick = () => { studio.saveSelectedAsComponent(); onRender(); };
  box.querySelector("#insp-vis-btn").onclick = () => {
    layer.visible = layer.visible === false;
    studio.recordHistory(`Toggled ${layer.name} in ${state.currentViewport}`);
    onRender();
  };
}

import {
  DEFAULT_VIEW_HEIGHT,
  FILL_PROP_TYPES,
  MEDIA_SRC_TYPES,
  PLACEHOLDER_INPUT_TYPES,
  TEXT_PROP_TYPES,
  VIEWPORTS
} from "../core/constants.js";
import { getLeafHtmlChild, setAcornBox } from "../core/schema.js";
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
 * Render Right Inspector (Properties, Layering, Position, HTML Props, Page Link, Sync).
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

  let extraHtml = "";
  if (TEXT_PROP_TYPES.has(htmlTarget.type)) {
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Text</label><input id="insp-html-text" value="${escapeHtml(htmlTarget.text || "")}"></div>
        <div class="prop-field"><label>Font Size</label><input id="insp-html-fs" type="number" min="8" max="120" value="${htmlTarget.fontSize || 16}"></div>
        <div class="prop-field"><label>Color</label><input id="insp-html-color" type="color" value="${htmlTarget.color || "#18181b"}"></div>
      </div>`;
  }
  if (PLACEHOLDER_INPUT_TYPES.has(htmlTarget.type)) {
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Placeholder</label><input id="insp-html-ph" value="${escapeHtml(htmlTarget.placeholder || "")}"></div>
        <div class="prop-field"><label>Radius</label><input id="insp-html-radius" type="range" min="0" max="24" value="${htmlTarget.radius ?? 7}"></div>
      </div>`;
  }
  if (MEDIA_SRC_TYPES.has(htmlTarget.type)) {
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Source URL</label><input id="insp-html-src" value="${escapeHtml(htmlTarget.src || "")}" placeholder="https://..."></div>
      </div>`;
  }
  if (FILL_PROP_TYPES.has(htmlTarget.type)) {
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field"><label>Fill</label><input id="insp-html-fill" type="color" value="${htmlTarget.fill || "#e2e8f0"}"></div>
        <div class="prop-field"><label>Radius</label><input id="insp-html-radius" type="range" min="0" max="40" value="${htmlTarget.radius || 0}"></div>
      </div>`;
  }
  if (htmlTarget.type === "image") {
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field"><label>Brightness (${htmlTarget.brightness ?? 100}%)</label><input id="insp-img-bright" type="range" min="50" max="150" value="${htmlTarget.brightness ?? 100}"></div>
        <div class="prop-field"><label>Contrast (${htmlTarget.contrast ?? 100}%)</label><input id="insp-img-contrast" type="range" min="50" max="150" value="${htmlTarget.contrast ?? 100}"></div>
        <div class="prop-field"><label>Saturate (${htmlTarget.saturate ?? 100}%)</label><input id="insp-img-sat" type="range" min="0" max="200" value="${htmlTarget.saturate ?? 100}"></div>
        <div class="prop-field"><label>Radius (${htmlTarget.radius ?? 0}px)</label><input id="insp-html-radius" type="range" min="0" max="40" value="${htmlTarget.radius ?? 0}"></div>
      </div>`;
  }
  if (htmlTarget.type === "table") {
    const colsStr = (htmlTarget.columns || ["Col 1", "Col 2", "Col 3"]).join(", ");
    const rowsStr = (htmlTarget.rows || [["Cell", "Cell", "Cell"]]).map(r => r.join(", ")).join("\n");
    extraHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Columns (comma separated)</label><input id="insp-tbl-cols" value="${escapeHtml(colsStr)}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Rows (one line per row)</label><textarea id="insp-tbl-rows" rows="3">${escapeHtml(rowsStr)}</textarea></div>
      </div>`;
  }

  box.innerHTML = `
    <div class="panel-header"><h3>${escapeHtml(layer.name)}${leafChild ? ' <span class="doc-badge" style="font-size:9px;">1:1 Leaf</span>' : ""}</h3></div>
    <div class="attr-group">
      <div class="attr-title">Layering</div>
      <div class="icon-row cols-4">
        <button class="icon-action" data-order="forward" title="Bring Forward">${SVG.forward}<span>Forward</span></button>
        <button class="icon-action" data-order="backward" title="Send Backward">${SVG.backward}<span>Backward</span></button>
        <button class="icon-action" data-order="front" title="Bring to Front">${SVG.toFront}<span>To Front</span></button>
        <button class="icon-action" data-order="back" title="Send to Back">${SVG.toBack}<span>To Back</span></button>
      </div>
    </div>
    <div class="attr-group">
      <div class="attr-title">Position</div>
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
      <div class="prop-field" style="grid-column:span 2;"><label>Opacity (${Math.round((layer.opacity ?? 1) * 100)}%)</label><input id="insp-opacity" type="range" min="0.1" max="1" step="0.05" value="${layer.opacity ?? 1}"></div>
    </div>
    ${extraHtml}
    <div class="attr-group" style="margin-top:8px;border-top:1px solid var(--border);padding-top:8px;">
      <div class="attr-title">Navigation &amp; Sync</div>
      <div class="prop-field" style="margin-bottom:6px;">
        <label>Link to Page Acorn</label>
        <select id="insp-link-to">
          <option value="">None</option>
          ${state.pages.map(p => `<option value="${p.id}" ${layer.linkTo === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
        </select>
      </div>
      ${layer.syncId
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span class="doc-badge" style="color:#93c5fd;border-color:var(--accent);">Synced across pages</span><button class="btn" id="insp-unlink-btn">Unlink</button></div>`
        : `<button class="btn" id="insp-save-comp-btn" style="width:100%;">Save to Components (Synced)</button>`
      }
    </div>
    <div style="display:flex;gap:6px;margin-top:4px;">
      <button class="btn" id="insp-vis-btn" style="flex:1;">${layer.visible !== false ? "Hide in " + state.currentViewport : "Show in " + state.currentViewport}</button>
    </div>
  `;

  const updateProp = (key, val, skipSelf = false) => {
    setAcornBox(layer, { [key]: val });
    if (layer.syncId) studio.syncComponentInstances(layer);
    studio.notify("prop");
    onRender({ skipInspector: skipSelf });
  };
  const updateHtmlProp = (key, val, skipSelf = false) => {
    htmlTarget[key] = val;
    if (layer.syncId) studio.syncComponentInstances(layer);
    studio.notify("html-prop");
    onRender({ skipInspector: skipSelf });
  };

  box.querySelectorAll("[data-order]").forEach(btn => {
    btn.onclick = () => {
      studio.moveLayerOrder(layer.id, btn.dataset.order);
      onRender();
    };
  });
  box.querySelectorAll("[data-align]").forEach(btn => {
    btn.onclick = () => {
      studio.alignSingleLayer(btn.dataset.align);
      onRender();
    };
  });

  box.querySelector("#insp-name").oninput = (e) => updateProp("name", e.target.value, true);
  box.querySelector("#insp-rot").oninput = (e) => updateProp("rotation", Number(e.target.value) || 0, true);
  box.querySelector("#insp-x").oninput = (e) => updateProp("x", Math.max(0, Number(e.target.value) || 0), true);
  box.querySelector("#insp-y").oninput = (e) => updateProp("y", Math.max(0, Number(e.target.value) || 0), true);
  box.querySelector("#insp-w").oninput = (e) => updateProp("width", Math.max(16, Number(e.target.value) || 16), true);
  box.querySelector("#insp-h").oninput = (e) => updateProp("height", Math.max(4, Number(e.target.value) || 4), true);
  box.querySelector("#insp-opacity").oninput = (e) => updateProp("opacity", Number(e.target.value), true);

  const bindHtml = (sel, prop, transform = v => v) => {
    const el = box.querySelector(sel);
    if (el) el.oninput = (e) => updateHtmlProp(prop, transform(e.target.value), true);
  };
  bindHtml("#insp-html-text", "text");
  bindHtml("#insp-html-fs", "fontSize", v => Math.max(8, Number(v) || 14));
  bindHtml("#insp-html-color", "color");
  bindHtml("#insp-html-ph", "placeholder");
  bindHtml("#insp-html-src", "src");
  bindHtml("#insp-html-fill", "fill");
  bindHtml("#insp-html-radius", "radius", v => Number(v) || 0);
  bindHtml("#insp-img-bright", "brightness", v => Number(v));
  bindHtml("#insp-img-contrast", "contrast", v => Number(v));
  bindHtml("#insp-img-sat", "saturate", v => Number(v));

  const tblCols = box.querySelector("#insp-tbl-cols");
  if (tblCols) {
    tblCols.oninput = (e) => updateHtmlProp("columns", e.target.value.split(",").map(s => s.trim()).filter(Boolean), true);
  }
  const tblRows = box.querySelector("#insp-tbl-rows");
  if (tblRows) {
    tblRows.oninput = (e) => updateHtmlProp("rows", e.target.value.split("\n").map(line => line.split(",").map(c => c.trim())), true);
  }

  box.querySelector("#insp-link-to").onchange = (e) => {
    layer.linkTo = e.target.value || "";
    if (layer.syncId) studio.syncComponentInstances(layer);
    studio.recordHistory(`Linked ${layer.name}`);
    onRender();
  };

  const unlinkBtn = box.querySelector("#insp-unlink-btn");
  if (unlinkBtn) {
    unlinkBtn.onclick = () => {
      studio.unlinkSelectedAcorn();
      onRender();
    };
  }
  const saveCompBtn = box.querySelector("#insp-save-comp-btn");
  if (saveCompBtn) {
    saveCompBtn.onclick = () => {
      studio.saveSelectedAsComponent();
      onRender();
    };
  }
  box.querySelector("#insp-vis-btn").onclick = () => {
    layer.visible = layer.visible === false;
    studio.recordHistory(`Toggled ${layer.name} in ${state.currentViewport}`);
    onRender();
  };
}

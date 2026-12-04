import {
  ASPECT_RATIOS,
  BUTTON_ON_CLICK_ACTIONS,
  BUTTON_VARIANTS,
  COMPOSITE_EDITABLE_TYPES,
  CURATED_GOOGLE_FONTS,
  DEFAULT_CHILD_SIZING,
  DEFAULT_CONTAINER_LAYOUT,
  DEFAULT_VIEW_HEIGHT,
  HEADING_LEVELS,
  JSON_LD_PRESETS,
  MEDIA_SRC_TYPES,
  PLACEHOLDER_INPUT_TYPES,
  POSITION_MODES,
  REPETITIVE_WIDGET_ADD_LABELS,
  SEMANTIC_TAGS,
  SVG_ICON_PRESETS,
  TABLE_THEMES,
  TEXT_PROP_TYPES,
  UNIT_MODES,
  VIEWPORTS,
  WIDGET_ROLE_GUIDE,
  WIDGET_ROLE_LABELS
} from "../core/constants.js";
import {
  ensurePageMetadata,
  ensureProjectCustomCode,
  ensureProjectTokens,
  getLeafHtmlChild,
  getViewAcorn,
  isLeafAcorn,
  syncAutoMenusWithPages
} from "../core/schema.js";
import { ICONS } from "./icons.js";
import { openImageEditorModal } from "./imageEditorModal.js";
import { escapeHtml } from "./renderElement.js";

let inspBoxStateMode = "normal";

function buildFontOptionsHtml(selectedVal = "") {
  const cur = String(selectedVal || "");
  const base = [
    ["", "System Sans"],
    ["Georgia, serif", "Georgia Serif"],
    ["ui-monospace, Menlo, monospace", "Monospace"],
    ...CURATED_GOOGLE_FONTS.map(f => [`'${f}', sans-serif`, `${f} (Google Font)`])
  ];
  return base.map(([val, lbl]) =>
    `<option value="${escapeHtml(val)}" ${cur === val || cur === fMatch(val) ? "selected" : ""}>${escapeHtml(lbl)}</option>`
  ).join("");
}

function fMatch(val) {
  return val.replace(/^'|',.*$/g, "");
}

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

function parseObjectPosition(posStr) {
  const parts = String(posStr || "50% 50%").trim().split(/\s+/);
  const x = parseInt(parts[0], 10);
  const y = parseInt(parts[1], 10);
  return { x: Number.isFinite(x) ? x : 50, y: Number.isFinite(y) ? y : 50 };
}

/**
 * Reusable image control with Link / URL input, Upload / Replace button, and Edit Image modal button.
 */
function renderImageField({ id, label, value = "", placeholder = "https://... or data URI" }) {
  return `
    <div class="prop-field img-field-wrap" style="grid-column:span 2;">
      <label>${escapeHtml(label)}</label>
      <input id="${id}-url" value="${escapeHtml(value || "")}" placeholder="${escapeHtml(placeholder)}">
      <div class="img-field-actions">
        <button type="button" class="btn" id="${id}-upload" style="flex:1;padding:3px 6px;font-size:10.5px;">Upload / Replace</button>
        <button type="button" class="btn primary" id="${id}-edit" style="flex:1;padding:3px 6px;font-size:10.5px;">Edit Image</button>
      </div>
      <input type="file" id="${id}-file" accept="image/*" style="display:none">
    </div>`;
}

function bindImageField(rootEl, id, title, onSave, opts = {}) {
  const urlInp = rootEl.querySelector(`#${id}-url`);
  const fileInp = rootEl.querySelector(`#${id}-file`);
  const upBtn = rootEl.querySelector(`#${id}-upload`);
  const editBtn = rootEl.querySelector(`#${id}-edit`);
  if (!urlInp) return;

  urlInp.oninput = (e) => onSave(e.target.value, undefined, true);
  if (upBtn && fileInp) {
    upBtn.onclick = () => fileInp.click();
    fileInp.onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        urlInp.value = reader.result;
        onSave(reader.result, undefined, false);
      };
      reader.readAsDataURL(f);
      e.target.value = "";
    };
  }
  if (editBtn) {
    editBtn.onclick = () => {
      openImageEditorModal({
        src: urlInp.value,
        title,
        radius: opts.radius ?? 0,
        boxShadow: opts.boxShadow ?? "none",
        onApply: (editedDataUri, effects) => {
          urlInp.value = editedDataUri;
          onSave(editedDataUri, effects, false);
        }
      });
    };
  }
}

/**
 * Render Right Panel Properties Tab with collapsible sections:
 * Layout & Units, Typography & Color, Box & Effects, HTML Attributes & Sync.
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

  let isFocusedContainer = false;
  if (!layer) {
    const sc = studio.getCurrentScopeAcorn();
    const pg = studio.getCurrentPageAcorn();
    if (sc && sc.type === "group" && !isLeafAcorn(sc)) {
      isFocusedContainer = true;
      layer = sc;
    } else if (sc && sc.type === "view" && pg) {
      const vw = VIEWPORTS[state.currentViewport].width;
      ensurePageMetadata(pg);
      const bg = pg.background;
      const typ = pg.typography;
      const seo = pg.seo;
      const bgPos = parseObjectPosition(bg.position);
      const isHome = state.pages[0]?.id === pg.id;

      box.innerHTML = `
        <div class="panel-header"><h3>Page Acorn: ${escapeHtml(pg.name)} (${escapeHtml(sc.name)})</h3></div>

        <details class="insp-section" open>
          <summary>Layout &amp; Structure</summary>
          <div class="prop-grid">
            <div class="prop-field" style="grid-column:span 2;"><label>Page Name</label><input id="insp-page-name" value="${escapeHtml(pg.name)}"></div>
            <div class="prop-field" style="grid-column:span 2;"><label>Slug / Export Filename</label><input id="insp-page-slug" value="${escapeHtml(pg.slug || "")}" placeholder="Auto from page name"></div>
            <div class="prop-field"><label>Width (VIEW)</label><input type="number" value="${vw}" disabled title="Page width follows VIEW"></div>
            <div class="prop-field"><label>Height (Vertical)</label><input id="insp-view-height" type="number" min="240" value="${sc.height || DEFAULT_VIEW_HEIGHT}"></div>
            <div class="prop-field">
              <label>Max Content Width</label>
              <select id="insp-page-maxw">
                ${["960px", "1200px", "1440px", "100%"].map(w => `<option value="${w}" ${pg.maxWidth === w ? "selected" : ""}>${w}</option>`).join("")}
              </select>
            </div>
            <div class="prop-field"><label>Page Padding (px)</label><input id="insp-page-pad" type="number" min="0" max="128" value="${pg.padding || 0}"></div>
            <div class="prop-field">
              <label>Overflow X</label>
              <select id="insp-page-ovx">
                <option value="hidden" ${pg.overflowX === "hidden" ? "selected" : ""}>Hidden</option>
                <option value="visible" ${pg.overflowX === "visible" ? "selected" : ""}>Visible</option>
              </select>
            </div>
            <label class="prop-check" style="margin-top:14px;"><input type="checkbox" id="insp-page-smooth" ${pg.smoothScroll ? "checked" : ""}> Smooth Scroll</label>
          </div>
        </details>

        <details class="insp-section" open>
          <summary>Background &amp; Surface</summary>
          <div class="prop-grid">
            <div class="prop-field"><label>Bg Color</label><input id="insp-pg-bgcol" type="color" value="${bg.color || "#ffffff"}"></div>
            <label class="prop-check" style="margin-top:14px;"><input type="checkbox" id="insp-pg-grad-on" ${bg.gradientEnabled ? "checked" : ""}> Gradient Fill</label>
            <div class="prop-field"><label>Grad Start</label><input id="insp-pg-grad-start" type="color" value="${bg.gradientStart || "#f8fafc"}"></div>
            <div class="prop-field"><label>Grad End</label><input id="insp-pg-grad-end" type="color" value="${bg.gradientEnd || "#e0e7ff"}"></div>
            <div class="prop-field" style="grid-column:span 2;">
              <label>Gradient Direction</label>
              <select id="insp-pg-grad-dir">
                ${["135deg", "180deg", "90deg", "45deg", "0deg"].map(d => `<option value="${d}" ${bg.gradientDir === d ? "selected" : ""}>${d}</option>`).join("")}
              </select>
            </div>
            ${renderImageField({ id: "insp-pg-bg-img", label: "Background Image", value: bg.image })}
            <div class="prop-field">
              <label>Bg Size</label>
              <select id="insp-pg-bg-size">
                ${["cover", "contain", "auto"].map(s => `<option value="${s}" ${bg.size === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            <div class="prop-field">
              <label>Bg Repeat</label>
              <select id="insp-pg-bg-rep">
                ${["no-repeat", "repeat", "repeat-x", "repeat-y"].map(r => `<option value="${r}" ${bg.repeat === r ? "selected" : ""}>${r}</option>`).join("")}
              </select>
            </div>
            <div class="prop-field"><label>Focal X (${bgPos.x}%)</label><input id="insp-pg-bg-fx" type="range" min="0" max="100" value="${bgPos.x}"></div>
            <div class="prop-field"><label>Focal Y (${bgPos.y}%)</label><input id="insp-pg-bg-fy" type="range" min="0" max="100" value="${bgPos.y}"></div>
            <div class="prop-field"><label>Overlay Color</label><input id="insp-pg-ov-col" type="color" value="${bg.overlayColor || "#000000"}"></div>
            <div class="prop-field"><label>Overlay (${Math.round((bg.overlayOpacity || 0) * 100)}%)</label><input id="insp-pg-ov-op" type="range" min="0" max="0.9" step="0.05" value="${bg.overlayOpacity || 0}"></div>
          </div>
        </details>

        <details class="insp-section" open>
          <summary>Typography Defaults</summary>
          <div class="prop-grid">
            <div class="prop-field">
              <label>Font Family</label>
              <select id="insp-pg-ff">
                ${buildFontOptionsHtml(typ.fontFamily)}
              </select>
            </div>
            <div class="prop-field"><label>Base Size (px)</label><input id="insp-pg-fs" type="number" min="12" max="28" value="${typ.fontSize || 16}"></div>
            <div class="prop-field"><label>Text Color</label><input id="insp-pg-txt" type="color" value="${typ.color || "#18181b"}"></div>
            <div class="prop-field"><label>Heading Color</label><input id="insp-pg-hd" type="color" value="${typ.headingColor || "#09090b"}"></div>
            <div class="prop-field" style="grid-column:span 2;"><label>Link Color</label><input id="insp-pg-lnk" type="color" value="${typ.linkColor || "#2563eb"}"></div>
          </div>
        </details>

        <details class="insp-section" open>
          <summary>SEO, Favicon &amp; Meta</summary>
          <div class="prop-grid">
            <div class="prop-field" style="grid-column:span 2;"><label>SEO Title</label><input id="insp-seo-title" value="${escapeHtml(seo.title || pg.name)}"></div>
            <div class="prop-field" style="grid-column:span 2;"><label>Meta Description</label><textarea id="insp-seo-desc" rows="2" placeholder="Describe this page...">${escapeHtml(seo.description || "")}</textarea></div>
            ${renderImageField({ id: "insp-seo-og", label: "OG Share Image", value: seo.ogImage })}
            ${renderImageField({ id: "insp-seo-fav", label: "Favicon", value: seo.favicon })}
            <div class="prop-field" style="grid-column:span 2;"><label>Canonical URL</label><input id="insp-seo-canon" value="${escapeHtml(seo.canonicalUrl || "")}" placeholder="https://example.com/page"></div>
            <div class="prop-field">
              <label>JSON-LD Schema</label>
              <select id="insp-seo-jsonld">
                ${JSON_LD_PRESETS.map(j => `<option value="${escapeHtml(j)}" ${(seo.jsonLdType || "") === j ? "selected" : ""}>${j || "None"}</option>`).join("")}
              </select>
            </div>
            <div class="prop-field"><label>Language</label><input id="insp-seo-lang" value="${escapeHtml(seo.lang || "en")}" placeholder="en"></div>
            <label class="prop-check" style="margin-top:4px;grid-column:span 2;"><input type="checkbox" id="insp-seo-noindex" ${seo.noindex ? "checked" : ""}> noindex</label>
          </div>
        </details>

        <details class="insp-section">
          <summary>Design Tokens &amp; Custom Code</summary>
          <div class="prop-grid">
            ${(() => {
              const tk = ensureProjectTokens(studio.state.project);
              const pgCode = pg.customCode || { head: "", body: "" };
              const siteCode = ensureProjectCustomCode(studio.state.project);
              return `
                <div class="prop-field"><label>Primary Token</label><input id="insp-tok-primary" type="color" value="${tk.primary}"></div>
                <div class="prop-field"><label>Accent Token</label><input id="insp-tok-accent" type="color" value="${tk.accent}"></div>
                <div class="prop-field"><label>Surface Token</label><input id="insp-tok-surface" type="color" value="${tk.surface}"></div>
                <div class="prop-field"><label>Text Token</label><input id="insp-tok-text" type="color" value="${tk.text}"></div>
                <div class="prop-field"><label>Heading Font</label><select id="insp-tok-hfont">${CURATED_GOOGLE_FONTS.map(f => `<option value="${f}" ${tk.headingFont === f ? "selected" : ""}>${f}</option>`).join("")}</select></div>
                <div class="prop-field"><label>Body Font</label><select id="insp-tok-bfont">${CURATED_GOOGLE_FONTS.map(f => `<option value="${f}" ${tk.bodyFont === f ? "selected" : ""}>${f}</option>`).join("")}</select></div>
                <div class="prop-field" style="grid-column:span 2;"><label>Page Custom &lt;head&gt;</label><textarea id="insp-pg-head-code" rows="2" placeholder="<meta ...> or <style>...">${escapeHtml(pgCode.head)}</textarea></div>
                <div class="prop-field" style="grid-column:span 2;"><label>Page Custom &lt;body&gt;</label><textarea id="insp-pg-body-code" rows="2" placeholder="<script>...</script>">${escapeHtml(pgCode.body)}</textarea></div>
                <div class="prop-field" style="grid-column:span 2;"><label>Site-Wide Custom &lt;head&gt;</label><textarea id="insp-site-head-code" rows="2" placeholder="Shared analytics / meta">${escapeHtml(siteCode.head)}</textarea></div>
                <div class="prop-field" style="grid-column:span 2;"><label>Site-Wide Custom &lt;body&gt;</label><textarea id="insp-site-body-code" rows="2">${escapeHtml(siteCode.body)}</textarea></div>
              `;
            })()}
          </div>
        </details>

        <div style="display:flex;gap:6px;margin-bottom:6px;">
          <button class="btn" id="insp-set-home" style="flex:1;" ${isHome ? "disabled" : ""}>${isHome ? "Home Page" : "Set as Home"}</button>
          <button class="btn" id="insp-dup-page" style="flex:1;">Duplicate</button>
          <button class="btn" id="insp-del-page" style="flex:1;color:#f87171;" ${state.pages.length <= 1 ? "disabled" : ""}>Delete</button>
        </div>
      `;

      box.querySelector("#insp-page-name").oninput = (e) => { studio.renamePageAcorn(pg.id, e.target.value); onRender({ skipInspector: true }); };
      box.querySelector("#insp-page-slug").oninput = (e) => { pg.slug = e.target.value.trim(); studio.notify("page-slug"); };
      box.querySelector("#insp-view-height").oninput = (e) => { sc.height = Math.max(240, Number(e.target.value) || DEFAULT_VIEW_HEIGHT); studio.notify("view-height"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-page-maxw").onchange = (e) => { pg.maxWidth = e.target.value; studio.notify("page-layout"); };
      box.querySelector("#insp-page-pad").oninput = (e) => { pg.padding = Math.max(0, Number(e.target.value) || 0); studio.notify("page-layout"); };
      box.querySelector("#insp-page-ovx").onchange = (e) => { pg.overflowX = e.target.value; studio.notify("page-layout"); };
      box.querySelector("#insp-page-smooth").onchange = (e) => { pg.smoothScroll = Boolean(e.target.checked); studio.notify("page-layout"); };

      box.querySelector("#insp-pg-bgcol").oninput = (e) => { bg.color = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-grad-on").onchange = (e) => { bg.gradientEnabled = Boolean(e.target.checked); studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-grad-start").oninput = (e) => { bg.gradientStart = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-grad-end").oninput = (e) => { bg.gradientEnd = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-grad-dir").onchange = (e) => { bg.gradientDir = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      bindImageField(box, "insp-pg-bg-img", `${pg.name} Background`, (val, _, skipSelf) => {
        bg.image = val;
        studio.notify("page-bg");
        onRender({ skipInspector: skipSelf });
      });
      box.querySelector("#insp-pg-bg-size").onchange = (e) => { bg.size = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-bg-rep").onchange = (e) => { bg.repeat = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      const pfx = box.querySelector("#insp-pg-bg-fx");
      const pfy = box.querySelector("#insp-pg-bg-fy");
      const syncPgPos = () => { bg.position = `${pfx.value}% ${pfy.value}%`; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      pfx.oninput = syncPgPos;
      pfy.oninput = syncPgPos;
      box.querySelector("#insp-pg-ov-col").oninput = (e) => { bg.overlayColor = e.target.value; studio.notify("page-bg"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-ov-op").oninput = (e) => { bg.overlayOpacity = Number(e.target.value); studio.notify("page-bg"); onRender({ skipInspector: true }); };

      box.querySelector("#insp-pg-ff").onchange = (e) => { typ.fontFamily = e.target.value; studio.notify("page-typ"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-fs").oninput = (e) => { typ.fontSize = Math.max(12, Number(e.target.value) || 16); studio.notify("page-typ"); };
      box.querySelector("#insp-pg-txt").oninput = (e) => { typ.color = e.target.value; studio.notify("page-typ"); onRender({ skipInspector: true }); };
      box.querySelector("#insp-pg-hd").oninput = (e) => { typ.headingColor = e.target.value; studio.notify("page-typ"); };
      box.querySelector("#insp-pg-lnk").oninput = (e) => { typ.linkColor = e.target.value; studio.notify("page-typ"); };

      box.querySelector("#insp-seo-title").oninput = (e) => { seo.title = e.target.value; studio.notify("seo"); };
      box.querySelector("#insp-seo-desc").oninput = (e) => { seo.description = e.target.value; studio.notify("seo"); };
      bindImageField(box, "insp-seo-og", `${pg.name} OG Image`, (val, _, skipSelf) => {
        seo.ogImage = val;
        studio.notify("seo");
        if (!skipSelf) renderInspector(studio, null, onRender);
      });
      bindImageField(box, "insp-seo-fav", `${pg.name} Favicon`, (val, _, skipSelf) => {
        seo.favicon = val;
        studio.notify("seo");
        if (!skipSelf) renderInspector(studio, null, onRender);
      });
      box.querySelector("#insp-seo-canon").oninput = (e) => { seo.canonicalUrl = e.target.value; studio.notify("seo"); };
      box.querySelector("#insp-seo-jsonld").onchange = (e) => { seo.jsonLdType = e.target.value; studio.notify("seo"); };
      box.querySelector("#insp-seo-lang").oninput = (e) => { seo.lang = e.target.value || "en"; studio.notify("seo"); };
      box.querySelector("#insp-seo-noindex").onchange = (e) => { seo.noindex = Boolean(e.target.checked); studio.notify("seo"); };

      const tk = ensureProjectTokens(studio.state.project);
      const siteCode = ensureProjectCustomCode(studio.state.project);
      box.querySelector("#insp-tok-primary").oninput = (e) => studio.updateProjectToken("primary", e.target.value);
      box.querySelector("#insp-tok-accent").oninput = (e) => studio.updateProjectToken("accent", e.target.value);
      box.querySelector("#insp-tok-surface").oninput = (e) => studio.updateProjectToken("surface", e.target.value);
      box.querySelector("#insp-tok-text").oninput = (e) => studio.updateProjectToken("text", e.target.value);
      box.querySelector("#insp-tok-hfont").onchange = (e) => studio.updateProjectToken("headingFont", e.target.value);
      box.querySelector("#insp-tok-bfont").onchange = (e) => studio.updateProjectToken("bodyFont", e.target.value);
      box.querySelector("#insp-pg-head-code").oninput = (e) => { pg.customCode.head = e.target.value; studio.notify("custom-code"); };
      box.querySelector("#insp-pg-body-code").oninput = (e) => { pg.customCode.body = e.target.value; studio.notify("custom-code"); };
      box.querySelector("#insp-site-head-code").oninput = (e) => studio.updateProjectCustomCode("head", e.target.value);
      box.querySelector("#insp-site-body-code").oninput = (e) => studio.updateProjectCustomCode("body", e.target.value);

      box.querySelector("#insp-set-home").onclick = () => { studio.setHomePageAcorn(pg.id); onRender(); };
      box.querySelector("#insp-dup-page").onclick = () => { studio.duplicatePageAcorn(pg.id); onRender(); };
      box.querySelector("#insp-del-page").onclick = () => { studio.deletePageAcorn(pg.id); onRender(); };
      return;
    } else {
      box.innerHTML = `
        <div class="panel-header"><h3>Properties</h3></div>
        <p style="color:var(--text-dim);margin:0;">Select an Acorn (Shift+Click for multi-select), click a tool on the left dock, or press Cmd+V to paste an image.</p>
      `;
      return;
    }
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
            <option value="masonry" ${layout.mode === "masonry" ? "selected" : ""}>Masonry Grid</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Columns (Grid/Masonry)</label>
          <input id="insp-layout-cols" type="number" min="1" max="12" value="${layout.gridCols ?? 2}" ${!["grid", "masonry"].includes(layout.mode) ? "disabled" : ""}>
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
        <div class="prop-field">
          <label>Flex Wrap</label>
          <select id="insp-layout-wrap">
            <option value="wrap" ${(layout.flexWrap || "wrap") === "wrap" ? "selected" : ""}>Wrap</option>
            <option value="nowrap" ${layout.flexWrap === "nowrap" ? "selected" : ""}>No Wrap</option>
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;">
          <label>Per-Side Padding (T / R / B / L px)</label>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
            <input id="insp-pad-t" type="number" min="0" placeholder="T" value="${layer.padTop ?? ""}">
            <input id="insp-pad-r" type="number" min="0" placeholder="R" value="${layer.padRight ?? ""}">
            <input id="insp-pad-b" type="number" min="0" placeholder="B" value="${layer.padBottom ?? ""}">
            <input id="insp-pad-l" type="number" min="0" placeholder="L" value="${layer.padLeft ?? ""}">
          </div>
        </div>
      </div>`
    : "";

  const isTextLike = TEXT_PROP_TYPES.has(htmlTarget.type) || PLACEHOLDER_INPUT_TYPES.has(htmlTarget.type) || ["nav", "themetoggle"].includes(htmlTarget.type);
  const typographyHtml = isTextLike
    ? `
      <div class="prop-grid">
        ${TEXT_PROP_TYPES.has(htmlTarget.type) || htmlTarget.type === "themetoggle"
          ? `<div class="prop-field" style="grid-column:span 2;"><label>Text${["text", "quote"].includes(htmlTarget.type) ? " (supports **bold**, *italic*, [link](url))" : ""}</label><input id="insp-html-text" value="${escapeHtml(htmlTarget.text || "")}"></div>`
          : ""}
        ${PLACEHOLDER_INPUT_TYPES.has(htmlTarget.type)
          ? `<div class="prop-field" style="grid-column:span 2;"><label>Placeholder</label><input id="insp-html-ph" value="${escapeHtml(htmlTarget.placeholder || "")}"></div>`
          : ""}
        <div class="prop-field">
          <label>Font Family</label>
          <select id="insp-font-family">
            ${buildFontOptionsHtml(htmlTarget.fontFamily)}
          </select>
        </div>
        ${htmlTarget.type === "heading" ? `
        <div class="prop-field">
          <label>Heading Level</label>
          <select id="insp-heading-lvl">
            ${HEADING_LEVELS.map(h => `<option value="${h}" ${(htmlTarget.headingLevel || "h1") === h ? "selected" : ""}>${h.toUpperCase()}</option>`).join("")}
          </select>
        </div>` : ""}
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
  if (htmlTarget.type === "image") {
    const pos = parseObjectPosition(htmlTarget.objectPosition);
    attrsHtml += `
      <div class="prop-grid">
        ${renderImageField({ id: "insp-img-src", label: "Image Source", value: htmlTarget.src || "" })}
        <div class="prop-field"><label>Alt Text</label><input id="insp-img-alt" value="${escapeHtml(htmlTarget.alt || "")}" placeholder="Describe image"></div>
        <div class="prop-field">
          <label>Object Fit</label>
          <select id="insp-img-fit">
            ${["cover", "contain", "fill"].map(f => `<option value="${f}" ${(htmlTarget.objectFit || "cover") === f ? "selected" : ""}>${f}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field"><label>Focal X (${pos.x}%)</label><input id="insp-img-fx" type="range" min="0" max="100" value="${pos.x}"></div>
        <div class="prop-field"><label>Focal Y (${pos.y}%)</label><input id="insp-img-fy" type="range" min="0" max="100" value="${pos.y}"></div>
        <div class="prop-field">
          <label>On Click</label>
          <select id="insp-img-click">
            <option value="none" ${(htmlTarget.onClickAction || "none") === "none" ? "selected" : ""}>None</option>
            <option value="link" ${htmlTarget.onClickAction === "link" ? "selected" : ""}>Follow Link</option>
            <option value="lightbox" ${htmlTarget.onClickAction === "lightbox" ? "selected" : ""}>Open Lightbox</option>
          </select>
        </div>
        <div class="prop-field"><label>Caption</label><input id="insp-img-caption" value="${escapeHtml(htmlTarget.caption || "")}" placeholder="Artwork caption"></div>
        <div class="prop-field"><label>Brightness (${htmlTarget.brightness ?? 100}%)</label><input id="insp-img-bright" type="range" min="50" max="150" value="${htmlTarget.brightness ?? 100}"></div>
        <div class="prop-field"><label>Contrast (${htmlTarget.contrast ?? 100}%)</label><input id="insp-img-contrast" type="range" min="50" max="150" value="${htmlTarget.contrast ?? 100}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Saturate (${htmlTarget.saturate ?? 100}%)</label><input id="insp-img-sat" type="range" min="0" max="200" value="${htmlTarget.saturate ?? 100}"></div>
      </div>`;
  } else if (MEDIA_SRC_TYPES.has(htmlTarget.type)) {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Source URL</label><input id="insp-html-src" value="${escapeHtml(htmlTarget.src || "")}" placeholder="https://..."></div>
      </div>`;
  }
  if (htmlTarget.type === "button") {
    const curAct = htmlTarget.onClickAction || "none";
    const actLabels = {
      none: "None (Default Toast)",
      navigate: "Navigate to Link",
      "toggle-theme": "Toggle Dark / Light Theme",
      "submit-form": "Submit Parent Form",
      "dismiss-parent": "Dismiss Parent Banner",
      "toggle-modal": "Open / Close Target Modal Container"
    };
    const modalCandidates = [];
    const curPage = studio.getCurrentPageAcorn();
    const curView = curPage ? getViewAcorn(curPage, state.currentViewport) : null;
    const walkModals = (list) => {
      for (const n of list || []) {
        if (n.type === "group" && !isLeafAcorn(n)) {
          modalCandidates.push(n);
          walkModals(n.children);
        }
      }
    };
    walkModals(curView?.children);
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field">
          <label>Button Variant</label>
          <select id="insp-btn-variant">
            ${BUTTON_VARIANTS.map(v => `<option value="${v}" ${(htmlTarget.buttonVariant || "solid") === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>Icon Prefix</label>
          <input id="insp-btn-icon" value="${escapeHtml(htmlTarget.icon || "")}" placeholder="e.g. *">
        </div>
        <div class="prop-field" style="grid-column:span 2;">
          <label>On Click Behavior</label>
          <select id="insp-btn-action">
            ${BUTTON_ON_CLICK_ACTIONS.map(a => `<option value="${a}" ${curAct === a ? "selected" : ""}>${escapeHtml(actLabels[a] || a)}</option>`).join("")}
          </select>
        </div>
        ${curAct === "toggle-modal" ? `
        <div class="prop-field" style="grid-column:span 2;">
          <label>Target Modal Container</label>
          <select id="insp-btn-target-modal">
            <option value="">Select Container...</option>
            ${modalCandidates.map(c => `<option value="${c.id}" ${(htmlTarget.targetAcornId || "") === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
          </select>
        </div>` : ""}
      </div>`;
  }
  if (htmlTarget.type === "svg") {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;">
          <label>SVG Icon Preset</label>
          <select id="insp-svg-preset">
            ${Object.entries(SVG_ICON_PRESETS).map(([k, p]) => `<option value="${k}" ${(htmlTarget.svgPreset || "sparkle") === k ? "selected" : ""}>${escapeHtml(p.label)}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Inline SVG Markup</label><textarea id="insp-svg-markup" rows="3">${escapeHtml(htmlTarget.svgMarkup || "")}</textarea></div>
      </div>`;
  }
  if (htmlTarget.type === "select") {
    const optsText = (htmlTarget.options || ["Option 1", "Option 2", "Option 3"]).join("\n");
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;">
          <label>Dropdown Options (one per line or comma separated)</label>
          <textarea id="insp-sel-opts" rows="3">${escapeHtml(optsText)}</textarea>
        </div>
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
        <div class="prop-field" style="grid-column:span 2;"><label>Download File URL / data: URI</label><input id="insp-attr-dl" value="${escapeHtml(htmlTarget.downloadUrl || "")}" placeholder="data:application/pdf;base64,... or URL"></div>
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
        <div class="prop-field" style="grid-column:span 2;">
          <label>Table Theme</label>
          <select id="insp-tbl-theme">
            ${TABLE_THEMES.map(t => `<option value="${t}" ${(htmlTarget.tableTheme || "minimal") === t ? "selected" : ""}>${t}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Columns (comma separated)</label><input id="insp-tbl-cols" value="${escapeHtml(colsStr)}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Rows (one line per row)</label><textarea id="insp-tbl-rows" rows="3">${escapeHtml(rowsStr)}</textarea></div>
      </div>`;
  }
  if (htmlTarget.type === "nav" || (isContainer && layer.widgetRole === "nav")) {
    const menus = studio.state.navigation.menus || [];
    const activeMenu = menus.find(m => m.id === (htmlTarget.menuId || layer.menuId || studio.state.navigation.activeMenuId)) || menus[0];
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;">
          <label>Bound Menu</label>
          <select id="insp-nav-menuid">
            ${menus.map(m => `<option value="${m.id}" ${activeMenu?.id === m.id ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Brand Label</label><input id="insp-nav-brand" value="${escapeHtml(activeMenu?.brandLabel || "")}"></div>
        <div class="prop-field">
          <label>Orientation</label>
          <select id="insp-nav-orient">
            <option value="horizontal" ${activeMenu?.orientation === "horizontal" ? "selected" : ""}>Horizontal</option>
            <option value="vertical" ${activeMenu?.orientation === "vertical" ? "selected" : ""}>Vertical</option>
          </select>
        </div>
        <div class="prop-field">
          <label>Mobile Collapse</label>
          <select id="insp-nav-mobile">
            <option value="drawer" ${activeMenu?.mobileMode === "drawer" ? "selected" : ""}>Slide-in Drawer (&equiv;)</option>
            <option value="dots" ${activeMenu?.mobileMode === "dots" ? "selected" : ""}>Three-Dots (&ctdot;)</option>
            <option value="bottom-tabs" ${activeMenu?.mobileMode === "bottom-tabs" ? "selected" : ""}>Bottom Tabs</option>
          </select>
        </div>
        <label class="prop-check"><input type="checkbox" id="insp-nav-sticky" ${activeMenu?.sticky ? "checked" : ""}> Sticky</label>
        <label class="prop-check"><input type="checkbox" id="insp-nav-autosync" ${activeMenu?.autoSyncPages ? "checked" : ""}> Auto-sync Pages</label>
        <label class="prop-check" style="grid-column:span 2;"><input type="checkbox" id="insp-nav-theme-toggle" ${activeMenu?.includeThemeToggle ? "checked" : ""}> Include Theme Toggle</label>
        <div class="prop-field"><label>CTA Label</label><input id="insp-nav-cta-lbl" value="${escapeHtml(activeMenu?.cta?.label || "")}"></div>
        <div class="prop-field">
          <label>CTA Page Link</label>
          <select id="insp-nav-cta-link">
            <option value="">None</option>
            ${state.pages.map(p => `<option value="${p.id}" ${activeMenu?.cta?.linkTo === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">
        <button class="btn" id="insp-nav-add-theme" style="width:100%;">+ Add Dark Mode Toggle</button>
        <button class="btn" id="insp-open-nav-tab" style="width:100%;">Edit Menu Links in Navigation Tab &rarr;</button>
      </div>`;
  }
  if (htmlTarget.type === "accordion") {
    const itemsText = (htmlTarget.items || []).map(it => `${it.title} | ${it.body}`).join("\n");
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Accordion Items (Title | Body per line)</label><textarea id="insp-acc-items" rows="4">${escapeHtml(itemsText)}</textarea></div>
      </div>`;
  }
  if (htmlTarget.type === "beforeafter") {
    attrsHtml += `
      <div class="prop-grid">
        ${renderImageField({ id: "insp-ba-before", label: "Before Image", value: htmlTarget.beforeSrc || "" })}
        ${renderImageField({ id: "insp-ba-after", label: "After Image", value: htmlTarget.afterSrc || "" })}
        <div class="prop-field"><label>Before Label</label><input id="insp-ba-blbl" value="${escapeHtml(htmlTarget.beforeLabel || "Before")}"></div>
        <div class="prop-field"><label>After Label</label><input id="insp-ba-albl" value="${escapeHtml(htmlTarget.afterLabel || "After")}"></div>
      </div>`;
  }
  if (htmlTarget.type === "carousel") {
    const slidesText = (htmlTarget.slides || []).map(s => `${s.title || ""} | ${s.caption || ""} | ${s.src || ""}`).join("\n");
    attrsHtml += `
      <div class="prop-grid">
        ${renderImageField({ id: "insp-car-s1", label: "Slide 1 Image", value: htmlTarget.slides?.[0]?.src || "" })}
        <div class="prop-field" style="grid-column:span 2;"><label>Slides (Title | Caption | ImageURL per line)</label><textarea id="insp-car-slides" rows="4">${escapeHtml(slidesText)}</textarea></div>
      </div>`;
  }
  if (htmlTarget.type === "product") {
    attrsHtml += `
      <div class="prop-grid">
        <div class="prop-field" style="grid-column:span 2;"><label>Product Title</label><input id="insp-prod-title" value="${escapeHtml(htmlTarget.title || "")}"></div>
        <div class="prop-field"><label>Price</label><input id="insp-prod-price" type="number" min="0" step="0.01" value="${htmlTarget.price ?? 48}"></div>
        <div class="prop-field"><label>Currency</label><input id="insp-prod-curr" value="${escapeHtml(htmlTarget.currency || "$")}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Variants (comma separated)</label><input id="insp-prod-vars" value="${escapeHtml((htmlTarget.variants || []).join(", "))}"></div>
        ${renderImageField({ id: "insp-prod-src", label: "Product Image", value: htmlTarget.src || "" })}
        <div class="prop-field" style="grid-column:span 2;"><label>External Checkout URL (optional)</label><input id="insp-prod-url" value="${escapeHtml(htmlTarget.checkoutUrl || "")}" placeholder="https://..."></div>
      </div>`;
  }
  let widgetItemsSectionHtml = "";
  if (isContainer) {
    const role = layer.widgetRole || "";
    const roleGuide = WIDGET_ROLE_GUIDE[role] || "";
    const addLabel = REPETITIVE_WIDGET_ADD_LABELS[role] || "";
    const children = layer.children || [];
    const canPreview = role === "carousel" || role === "tabs";
    const activePreviewIdx = canPreview ? Math.max(0, Math.min(children.length - 1, Number(layer._previewIdx) || 0)) : -1;

    if (role || children.length > 0) {
      const itemsHtml = children.map((ch, idx) => {
        const isSubGrp = ch.type === "group" && !isLeafAcorn(ch);
        const isAct = idx === activePreviewIdx;
        const isVis = ch.visible !== false;
        const isLck = Boolean(ch.locked);
        return `
          <div class="insp-item-row${isAct ? " is-active-preview" : ""}" data-item-row="${ch.id}">
            <span class="insp-item-name" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}</span>
            <div class="insp-item-actions">
              ${canPreview ? `<button type="button" class="insp-item-btn${isAct ? " is-on" : ""}" data-item-act="preview" data-item-id="${ch.id}" data-item-idx="${idx}" title="Preview on canvas">${ICONS.previewDot}</button>` : ""}
              <button type="button" class="insp-item-btn" data-item-act="open" data-item-id="${ch.id}" title="${isSubGrp ? "Focus Inside" : "Select Acorn"}">${ICONS.focusOpen}</button>
              <button type="button" class="insp-item-btn" data-item-act="up" data-item-id="${ch.id}" ${idx === 0 ? "disabled" : ""} title="Move Up">${ICONS.arrowUp}</button>
              <button type="button" class="insp-item-btn" data-item-act="down" data-item-id="${ch.id}" ${idx === children.length - 1 ? "disabled" : ""} title="Move Down">${ICONS.arrowDown}</button>
              <button type="button" class="insp-item-btn" data-item-act="rename" data-item-id="${ch.id}" title="Rename">${ICONS.edit}</button>
              <button type="button" class="insp-item-btn" data-item-act="duplicate" data-item-id="${ch.id}" title="Duplicate">${ICONS.duplicate}</button>
              <button type="button" class="insp-item-btn${isVis ? " is-on" : ""}" data-item-act="visible" data-item-id="${ch.id}" title="${isVis ? "Hide Item" : "Show Item"}">${isVis ? ICONS.eyeOpen : ICONS.eyeClosed}</button>
              <button type="button" class="insp-item-btn${isLck ? " is-on" : ""}" data-item-act="lock" data-item-id="${ch.id}" title="${isLck ? "Unlock Item" : "Lock Item"}">${isLck ? ICONS.lockClosed : ICONS.lockOpen}</button>
              <button type="button" class="insp-item-btn danger" data-item-act="delete" data-item-id="${ch.id}" title="Delete">${ICONS.trash}</button>
            </div>
          </div>`;
      }).join("");

      widgetItemsSectionHtml = `
        <details class="insp-section" open id="insp-widget-items-sec">
          <summary>Widget Guide &amp; Items (${children.length})</summary>
          ${roleGuide ? `<div class="insp-widget-guide">${escapeHtml(roleGuide)}</div>` : `<div class="insp-widget-guide">Manage, reorder, or focus inside the child Acorns inside this Container.</div>`}
          <div class="insp-items-list">${itemsHtml || `<p style="color:var(--text-dim);margin:0;font-size:11px;">No child Acorns yet.</p>`}</div>
          ${addLabel
            ? `<button type="button" class="btn primary" id="insp-add-widget-item" style="width:100%;">${escapeHtml(addLabel)}</button>`
            : `<button type="button" class="btn" id="insp-add-child-acorn" style="width:100%;">+ Add Child ACORN</button>`
          }
        </details>`;
    }

    attrsHtml += `
      <div class="prop-grid" style="padding-top:6px;border-top:1px solid var(--border);">
        <div class="prop-field">
          <label>Container Behavior / Widget Role</label>
          <select id="insp-widget-role">
            ${Object.entries(WIDGET_ROLE_LABELS).map(([k, lbl]) => `<option value="${k}" ${role === k ? "selected" : ""}>${escapeHtml(lbl)}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>Semantic HTML Tag</label>
          <select id="insp-semantic-tag">
            ${SEMANTIC_TAGS.map(t => `<option value="${t}" ${(layer.semanticTag || "") === t ? "selected" : ""}>&lt;${t}&gt;</option>`).join("")}
          </select>
        </div>
        ${role === "countdown" ? `<div class="prop-field" style="grid-column:span 2;"><label>Countdown Target Date/Time</label><input id="insp-cd-target" type="datetime-local" value="${escapeHtml((layer.targetDate || "2027-01-01T00:00").slice(0, 16))}"></div>` : ""}
        ${renderImageField({ id: "insp-cont-bg", label: "Container Background Image", value: layer.backgroundImage || "" })}
        <div class="prop-field"><label>Form Action URL</label><input id="insp-form-action" value="${escapeHtml(layer.formAction || "")}" placeholder="Leave empty for inline handler"></div>
        <div class="prop-field">
          <label>Form Method</label>
          <select id="insp-form-method">
            <option value="POST" ${(layer.formMethod || "POST") === "POST" ? "selected" : ""}>POST</option>
            <option value="GET" ${layer.formMethod === "GET" ? "selected" : ""}>GET</option>
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Form Success Message</label><input id="insp-form-msg" value="${escapeHtml(layer.formSuccessMsg || "Thank you! Submission received.")}"></div>
      </div>`;
  }

  const canConvertComposite = Boolean(leafChild && COMPOSITE_EDITABLE_TYPES.has(leafChild.type));
  const canGlobal = isContainer || htmlTarget.type === "nav";
  const panelHeaderHtml = isFocusedContainer
    ? `Container: ${escapeHtml(layer.name)} <span class="doc-badge" style="font-size:9px;">Focused</span>`
    : `${escapeHtml(layer.name)}${leafChild ? ' <span class="doc-badge" style="font-size:9px;">1:1 Leaf</span>' : ""}`;

  box.innerHTML = `
    <div class="panel-header"><h3>${panelHeaderHtml}</h3></div>
    ${widgetItemsSectionHtml}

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
        <div class="prop-field">
          <label>Aspect Ratio</label>
          <select id="insp-aspect-ratio">
            ${ASPECT_RATIOS.map(ar => `<option value="${ar}" ${(layer.aspectRatio || "auto") === ar ? "selected" : ""}>${ar}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>CSS Position</label>
          <select id="insp-pos-mode">
            ${POSITION_MODES.map(pm => `<option value="${pm}" ${(layer.positionMode || "flow") === pm ? "selected" : ""}>${pm}</option>`).join("")}
          </select>
        </div>
        ${(layer.positionMode === "sticky") ? `<div class="prop-field"><label>Sticky Top (px)</label><input id="insp-sticky-top" type="number" value="${layer.stickyTop ?? 0}"></div>` : ""}
        ${(layer.positionMode === "fixed") ? `<div class="prop-field"><label>Fixed Corner</label><select id="insp-fixed-anchor">${["bottom-right", "bottom-left", "top-right", "top-left"].map(a => `<option value="${a}" ${(layer.fixedAnchor || "bottom-right") === a ? "selected" : ""}>${a}</option>`).join("")}</select></div>` : ""}
        <div class="prop-field" style="grid-column:span 2;">
          <label>Min/Max Bounds (minW / maxW / minH / maxH)</label>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
            <input id="insp-min-w" type="number" min="0" placeholder="minW" value="${layer.minWidth ?? ""}">
            <input id="insp-max-w" type="number" min="0" placeholder="maxW" value="${layer.maxWidth ?? ""}">
            <input id="insp-min-h" type="number" min="0" placeholder="minH" value="${layer.minHeight ?? ""}">
            <input id="insp-max-h" type="number" min="0" placeholder="maxH" value="${layer.maxHeight ?? ""}">
          </div>
        </div>
        <div class="prop-field"><label>Grid Col Span</label><input id="insp-grid-cspan" type="number" min="1" max="12" value="${layer.gridColSpan ?? 1}"></div>
        <div class="prop-field"><label>Grid Row Span</label><input id="insp-grid-rspan" type="number" min="1" max="12" value="${layer.gridRowSpan ?? 1}"></div>
      </div>
      ${containerLayoutHtml}
    </details>

    <details class="insp-section" open>
      <summary>Typography &amp; Color</summary>
      ${typographyHtml}
    </details>

    <details class="insp-section" open>
      <summary>Box &amp; Effects</summary>
      ${(() => {
        const stObj = inspBoxStateMode === "hover" ? (layer.hoverState || {}) : inspBoxStateMode === "focus" ? (layer.focusState || {}) : null;
        const curFill = stObj ? (stObj.fill || boxTarget.fill || "#ffffff") : (boxTarget.fill || "#ffffff");
        const curBorder = stObj ? (stObj.borderColor || boxTarget.borderColor || "#cbd5e1") : (boxTarget.borderColor || boxTarget.stroke || "#cbd5e1");
        const curText = stObj ? (stObj.color || htmlTarget.color || "#18181b") : (htmlTarget.color || "#18181b");
        const curShadow = stObj ? (stObj.boxShadow || boxTarget.boxShadow || "none") : (boxTarget.boxShadow || "none");
        return `
      <div style="display:flex;gap:4px;margin-bottom:8px;">
        <button type="button" class="btn ${inspBoxStateMode === "normal" ? "active" : ""}" data-state-mode="normal" style="flex:1;padding:3px 6px;font-size:10.5px;">Normal</button>
        <button type="button" class="btn ${inspBoxStateMode === "hover" ? "active" : ""}" data-state-mode="hover" style="flex:1;padding:3px 6px;font-size:10.5px;">:hover</button>
        <button type="button" class="btn ${inspBoxStateMode === "focus" ? "active" : ""}" data-state-mode="focus" style="flex:1;padding:3px 6px;font-size:10.5px;">:focus</button>
      </div>
      <div class="prop-grid">
        <div class="prop-field"><label>${inspBoxStateMode === "normal" ? "Fill" : `${inspBoxStateMode} Fill`}</label><input id="${inspBoxStateMode === "normal" ? "insp-box-fill" : "insp-st-fill"}" type="color" value="${curFill}"></div>
        <div class="prop-field"><label>${inspBoxStateMode === "normal" ? "Border Color" : `${inspBoxStateMode} Border`}</label><input id="${inspBoxStateMode === "normal" ? "insp-border-color" : "insp-st-border"}" type="color" value="${curBorder}"></div>
        ${inspBoxStateMode !== "normal" ? `
        <div class="prop-field"><label>${inspBoxStateMode} Text Color</label><input id="insp-st-color" type="color" value="${curText}"></div>
        <div class="prop-field"><label>${inspBoxStateMode} Shadow</label><select id="insp-st-shadow">${["none", "sm", "md", "lg"].map(s => `<option value="${s}" ${curShadow === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        <div class="prop-field"><label>Scale</label><input id="insp-st-scale" type="number" step="0.02" min="0.5" max="1.5" value="${stObj.scale ?? 1}"></div>
        <div class="prop-field"><label>Translate Y (px)</label><input id="insp-st-ty" type="number" min="-40" max="40" value="${stObj.translateY ?? 0}"></div>
        <div class="prop-field"><label>Transition (ms)</label><input id="insp-trans-ms" type="number" min="0" max="2000" step="20" value="${layer.transitionMs ?? 200}"></div>
        <div class="prop-field"><label>Easing</label><select id="insp-trans-ease">${["ease", "ease-in-out", "linear", "cubic-bezier(0.22,1,0.36,1)"].map(es => `<option value="${es}" ${(layer.transitionEase || "ease") === es ? "selected" : ""}>${es.startsWith("cubic") ? "Spring" : es}</option>`).join("")}</select></div>
        ` : `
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
        <div class="prop-field"><label>Backdrop Blur (px)</label><input id="insp-backdrop-blur" type="number" min="0" max="40" value="${layer.backdropBlur || 0}"></div>
        <div class="prop-field"><label>CSS Blur (px)</label><input id="insp-filter-blur" type="number" min="0" max="20" value="${layer.filterBlur || 0}"></div>
        <div class="prop-field"><label>Grayscale (%)</label><input id="insp-filter-gray" type="number" min="0" max="100" value="${layer.filterGrayscale || 0}"></div>
        ${(isContainer || ["shape", "circle"].includes(htmlTarget.type)) ? `
        <label class="prop-check" style="margin-top:14px;"><input type="checkbox" id="insp-grad-on" ${boxTarget.gradientEnabled ? "checked" : ""}> Gradient Fill</label>
        <div class="prop-field"><label>Grad Start</label><input id="insp-grad-start" type="color" value="${boxTarget.gradientStart || "#2563eb"}"></div>
        <div class="prop-field"><label>Grad End</label><input id="insp-grad-end" type="color" value="${boxTarget.gradientEnd || "#8b5cf6"}"></div>
        <div class="prop-field" style="grid-column:span 2;"><label>Gradient Dir</label><select id="insp-grad-dir">${["135deg", "180deg", "90deg", "45deg", "0deg"].map(d => `<option value="${d}" ${(boxTarget.gradientDir || "135deg") === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
        ` : ""}
        `}
        <div class="prop-field">
          <label>Hover Effect</label>
          <select id="insp-hover-fx">
            ${["none", "lift", "zoom", "fade", "border"].map(h => `<option value="${h}" ${(layer.hoverEffect || "none") === h ? "selected" : ""}>${h}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field">
          <label>Scroll Reveal</label>
          <select id="insp-scroll-rev">
            ${["none", "fade-up", "fade-in", "slide-left"].map(s => `<option value="${s}" ${(layer.scrollReveal || "none") === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="prop-field" style="grid-column:span 2;"><label>Opacity (${Math.round((layer.opacity ?? 1) * 100)}%)</label><input id="insp-opacity" type="range" min="0.1" max="1" step="0.05" value="${layer.opacity ?? 1}"></div>
      </div>`;
      })()}
    </details>

    <details class="insp-section" open>
      <summary>HTML Attributes &amp; Sync</summary>
      ${attrsHtml}
      <div class="prop-field" style="margin-bottom:6px;"><label>ARIA Label (Accessibility)</label><input id="insp-aria-label" value="${escapeHtml(htmlTarget.ariaLabel || layer.ariaLabel || "")}" placeholder="Optional screen-reader label"></div>
      ${canConvertComposite ? `<button class="btn primary" id="insp-convert-container" style="width:100%;margin-bottom:8px;">Convert to Editable Container</button>` : ""}
      ${canGlobal ? `<label class="prop-check" style="margin-bottom:8px;"><input type="checkbox" id="insp-is-global" ${layer.isGlobal ? "checked" : ""}> Global Master Acorn (Sync across all Pages)</label>` : ""}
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
  box.querySelector("#insp-sizing-w").onchange = (e) => { studio.updateChildSizing(layer, { widthMode: e.target.value }); onRender(); };
  box.querySelector("#insp-sizing-h").onchange = (e) => { studio.updateChildSizing(layer, { heightMode: e.target.value }); onRender(); };
  box.querySelector("#insp-width-pct").oninput = (e) => { studio.updateChildSizing(layer, {}, Number(e.target.value) || 50); onRender({ skipInspector: true }); };
  box.querySelector("#insp-aspect-ratio").onchange = (e) => updateProp("aspectRatio", e.target.value, true);
  box.querySelector("#insp-pos-mode").onchange = (e) => updateProp("positionMode", e.target.value, false);
  const stTop = box.querySelector("#insp-sticky-top");
  if (stTop) stTop.oninput = (e) => updateProp("stickyTop", Number(e.target.value) || 0, true);
  const fxAnc = box.querySelector("#insp-fixed-anchor");
  if (fxAnc) fxAnc.onchange = (e) => updateProp("fixedAnchor", e.target.value, true);
  const parseOptNum = (v) => (v === "" ? undefined : Math.max(0, Number(v) || 0));
  box.querySelector("#insp-min-w").oninput = (e) => updateProp("minWidth", parseOptNum(e.target.value), true);
  box.querySelector("#insp-max-w").oninput = (e) => updateProp("maxWidth", parseOptNum(e.target.value), true);
  box.querySelector("#insp-min-h").oninput = (e) => updateProp("minHeight", parseOptNum(e.target.value), true);
  box.querySelector("#insp-max-h").oninput = (e) => updateProp("maxHeight", parseOptNum(e.target.value), true);
  box.querySelector("#insp-grid-cspan").oninput = (e) => updateProp("gridColSpan", Math.max(1, Number(e.target.value) || 1), true);
  box.querySelector("#insp-grid-rspan").oninput = (e) => updateProp("gridRowSpan", Math.max(1, Number(e.target.value) || 1), true);
  box.querySelector("#insp-opacity").oninput = (e) => updateProp("opacity", Number(e.target.value), true);
  box.querySelector("#insp-hover-fx").onchange = (e) => updateProp("hoverEffect", e.target.value, true);
  box.querySelector("#insp-scroll-rev").onchange = (e) => updateProp("scrollReveal", e.target.value, true);

  box.querySelectorAll("[data-state-mode]").forEach(btn => {
    btn.onclick = () => { inspBoxStateMode = btn.dataset.stateMode; onRender(); };
  });
  if (inspBoxStateMode !== "normal") {
    const stateKey = inspBoxStateMode === "hover" ? "hoverState" : "focusState";
    const patchState = (k, v) => {
      const next = { ...(layer[stateKey] || {}), [k]: v };
      updateProp(stateKey, next, true);
    };
    const stF = box.querySelector("#insp-st-fill"); if (stF) stF.oninput = (e) => patchState("fill", e.target.value);
    const stB = box.querySelector("#insp-st-border"); if (stB) stB.oninput = (e) => patchState("borderColor", e.target.value);
    const stC = box.querySelector("#insp-st-color"); if (stC) stC.oninput = (e) => patchState("color", e.target.value);
    const stS = box.querySelector("#insp-st-shadow"); if (stS) stS.onchange = (e) => patchState("boxShadow", e.target.value);
    const stSc = box.querySelector("#insp-st-scale"); if (stSc) stSc.oninput = (e) => patchState("scale", Number(e.target.value) || 1);
    const stTy = box.querySelector("#insp-st-ty"); if (stTy) stTy.oninput = (e) => patchState("translateY", Number(e.target.value) || 0);
    const tMs = box.querySelector("#insp-trans-ms"); if (tMs) tMs.oninput = (e) => updateProp("transitionMs", Math.max(0, Number(e.target.value) || 0), true);
    const tEase = box.querySelector("#insp-trans-ease"); if (tEase) tEase.onchange = (e) => updateProp("transitionEase", e.target.value, true);
  }

  if (isContainer) {
    box.querySelector("#insp-layout-mode").onchange = (e) => { studio.updateContainerLayout(layer, { mode: e.target.value }); onRender(); };
    box.querySelector("#insp-layout-cols").oninput = (e) => { studio.updateContainerLayout(layer, { gridCols: Math.max(1, Number(e.target.value) || 2) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-pad").oninput = (e) => { studio.updateContainerLayout(layer, { padding: Math.max(0, Number(e.target.value) || 0) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-gap").oninput = (e) => { studio.updateContainerLayout(layer, { gap: Math.max(0, Number(e.target.value) || 0) }); onRender({ skipInspector: true }); };
    box.querySelector("#insp-layout-align").onchange = (e) => { studio.updateContainerLayout(layer, { alignItems: e.target.value }); onRender(); };
    box.querySelector("#insp-layout-justify").onchange = (e) => { studio.updateContainerLayout(layer, { justifyContent: e.target.value }); onRender(); };
    box.querySelector("#insp-layout-wrap").onchange = (e) => { studio.updateContainerLayout(layer, { flexWrap: e.target.value }); onRender(); };
    [["#insp-pad-t", "padTop"], ["#insp-pad-r", "padRight"], ["#insp-pad-b", "padBottom"], ["#insp-pad-l", "padLeft"]].forEach(([sel, pk]) => {
      const pEl = box.querySelector(sel);
      if (pEl) pEl.oninput = (e) => updateProp(pk, parseOptNum(e.target.value), true);
    });
    const semTag = box.querySelector("#insp-semantic-tag");
    if (semTag) semTag.onchange = (e) => updateProp("semanticTag", e.target.value, true);
    box.querySelector("#insp-form-action").oninput = (e) => updateProp("formAction", e.target.value, true);
    box.querySelector("#insp-form-method").onchange = (e) => updateProp("formMethod", e.target.value, true);
    box.querySelector("#insp-form-msg").oninput = (e) => updateProp("formSuccessMsg", e.target.value, true);
  }

  const bindHtml = (sel, prop, transform = v => v, eventName = "oninput") => {
    const el = box.querySelector(sel);
    if (el) el[eventName] = (e) => updateHtmlProp(prop, transform(e.target.value), true);
  };
  bindHtml("#insp-html-text", "text");
  bindHtml("#insp-html-ph", "placeholder");
  bindHtml("#insp-font-family", "fontFamily", v => v, "onchange");
  bindHtml("#insp-heading-lvl", "headingLevel", v => v, "onchange");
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
  const ovEl = box.querySelector("#insp-overflow");
  if (ovEl) ovEl.onchange = (e) => updateProp("overflow", e.target.value, true);
  const bBlurEl = box.querySelector("#insp-backdrop-blur");
  if (bBlurEl) bBlurEl.oninput = (e) => updateProp("backdropBlur", Math.max(0, Number(e.target.value) || 0), true);
  const fBlurEl = box.querySelector("#insp-filter-blur");
  if (fBlurEl) fBlurEl.oninput = (e) => updateProp("filterBlur", Math.max(0, Number(e.target.value) || 0), true);
  const fGrayEl = box.querySelector("#insp-filter-gray");
  if (fGrayEl) fGrayEl.oninput = (e) => updateProp("filterGrayscale", Math.max(0, Math.min(100, Number(e.target.value) || 0)), true);
  const gradOn = box.querySelector("#insp-grad-on");
  if (gradOn) gradOn.onchange = (e) => updateHtmlProp("gradientEnabled", Boolean(e.target.checked), false);
  bindHtml("#insp-grad-start", "gradientStart");
  bindHtml("#insp-grad-end", "gradientEnd");
  bindHtml("#insp-grad-dir", "gradientDir", v => v, "onchange");
  bindHtml("#insp-aria-label", "ariaLabel");
  const svgPre = box.querySelector("#insp-svg-preset");
  if (svgPre) {
    svgPre.onchange = (e) => {
      const p = SVG_ICON_PRESETS[e.target.value];
      updateHtmlProp("svgPreset", e.target.value, true);
      if (p) updateHtmlProp("svgMarkup", p.markup, false);
    };
  }
  bindHtml("#insp-svg-markup", "svgMarkup");
  bindHtml("#insp-btn-target-modal", "targetAcornId", v => v, "onchange");

  bindHtml("#insp-html-src", "src");
  bindImageField(box, "insp-img-src", `${layer.name}`, (val, effects, skipSelf) => {
    studio.updateHtmlProp(layer, "src", val);
    if (effects?.radius !== undefined) studio.updateHtmlProp(layer, "radius", effects.radius);
    if (effects?.boxShadow !== undefined) studio.updateHtmlProp(layer, "boxShadow", effects.boxShadow);
    onRender({ skipInspector: skipSelf });
  }, { radius: htmlTarget.radius ?? 0, boxShadow: htmlTarget.boxShadow ?? "none" });
  bindHtml("#insp-img-alt", "alt");
  bindHtml("#insp-img-fit", "objectFit", v => v, "onchange");
  bindHtml("#insp-img-click", "onClickAction", v => v, "onchange");
  bindHtml("#insp-img-caption", "caption");
  bindHtml("#insp-img-bright", "brightness", v => Number(v));
  bindHtml("#insp-img-contrast", "contrast", v => Number(v));
  bindHtml("#insp-img-sat", "saturate", v => Number(v));

  const fxEl = box.querySelector("#insp-img-fx");
  const fyEl = box.querySelector("#insp-img-fy");
  if (fxEl && fyEl) {
    const syncFocal = () => {
      updateHtmlProp("objectPosition", `${fxEl.value}% ${fyEl.value}%`, true);
    };
    fxEl.oninput = syncFocal;
    fyEl.oninput = syncFocal;
  }

  if (isContainer) {
    const roleEl = box.querySelector("#insp-widget-role");
    if (roleEl) roleEl.onchange = (e) => { studio.setContainerWidgetRole(layer.id, e.target.value); onRender(); };
    const addWidgetBtn = box.querySelector("#insp-add-widget-item");
    if (addWidgetBtn) addWidgetBtn.onclick = () => { studio.appendCompositeItem(layer.id); onRender(); };
    const addChildBtn = box.querySelector("#insp-add-child-acorn");
    if (addChildBtn) addChildBtn.onclick = () => { studio.addAcornInsideContainer(layer.id, "text"); onRender(); };
    box.querySelectorAll("[data-item-act]").forEach(btn => {
      btn.onclick = () => {
        const act = btn.dataset.itemAct;
        const itemId = btn.dataset.itemId;
        if (act === "preview") {
          layer._previewIdx = Number(btn.dataset.itemIdx) || 0;
          onRender();
          return;
        }
        if (act === "open") {
          const child = (layer.children || []).find(c => c.id === itemId);
          if (!child) return;
          const layerKey = layer.viewSyncId || layer.id;
          if (!isFocusedContainer && !state.focusStack.includes(layerKey) && !state.focusStack.includes(layer.id)) {
            state.focusStack.push(layerKey);
          }
          if (child.type === "group" && !isLeafAcorn(child)) {
            state.focusStack.push(child.viewSyncId || child.id);
            state.selectedIds = [];
          } else {
            state.selectedIds = [child.id];
          }
          onRender();
          return;
        }
        if (act === "up") studio.reorderChildItem(layer.id, itemId, -1);
        else if (act === "down") studio.reorderChildItem(layer.id, itemId, 1);
        else if (act === "rename") {
          const child = (layer.children || []).find(c => c.id === itemId);
          const next = typeof prompt === "function" ? prompt("Rename Item:", child?.name || "") : null;
          if (next && next.trim()) studio.renameAcorn(itemId, next.trim());
        } else if (act === "duplicate") studio.duplicateChildItem(layer.id, itemId);
        else if (act === "visible") studio.toggleChildItemProp(layer.id, itemId, "visible");
        else if (act === "lock") studio.toggleChildItemProp(layer.id, itemId, "locked");
        else if (act === "delete") studio.deleteChildItem(layer.id, itemId);
        onRender();
      };
    });
    const cdTarget = box.querySelector("#insp-cd-target");
    if (cdTarget) cdTarget.oninput = (e) => updateProp("targetDate", e.target.value, true);
    bindImageField(box, "insp-cont-bg", `${layer.name} Background`, (val, _, skipSelf) => {
      studio.updateAcornProp(layer, "backgroundImage", val);
      onRender({ skipInspector: skipSelf });
    });
  }

  bindHtml("#insp-btn-variant", "buttonVariant", v => v, "onchange");
  bindHtml("#insp-btn-icon", "icon");
  const btnActEl = box.querySelector("#insp-btn-action");
  if (btnActEl) btnActEl.onchange = (e) => { updateHtmlProp("onClickAction", e.target.value, false); };
  const selOpts = box.querySelector("#insp-sel-opts");
  if (selOpts) {
    selOpts.oninput = (e) => {
      const parsed = e.target.value
        .split(/\r?\n/)
        .flatMap(line => line.includes(",") ? line.split(",") : [line])
        .map(s => s.trim())
        .filter(Boolean);
      updateHtmlProp("options", parsed.length ? parsed : ["Option 1"], true);
    };
  }
  bindHtml("#insp-attr-href", "href");
  bindHtml("#insp-attr-target", "target", v => v, "onchange");
  bindHtml("#insp-attr-dl", "downloadUrl");

  const reqChk = box.querySelector("#insp-attr-required");
  if (reqChk) reqChk.onchange = (e) => updateHtmlProp("required", Boolean(e.target.checked), true);
  const disChk = box.querySelector("#insp-attr-disabled");
  if (disChk) disChk.onchange = (e) => updateHtmlProp("disabled", Boolean(e.target.checked), true);

  bindHtml("#insp-tbl-theme", "tableTheme", v => v, "onchange");
  const tblCols = box.querySelector("#insp-tbl-cols");
  if (tblCols) tblCols.oninput = (e) => updateHtmlProp("columns", e.target.value.split(",").map(s => s.trim()).filter(Boolean), true);
  const tblRows = box.querySelector("#insp-tbl-rows");
  if (tblRows) tblRows.oninput = (e) => updateHtmlProp("rows", e.target.value.split("\n").map(line => line.split(",").map(c => c.trim())), true);

  if (htmlTarget.type === "nav" || (isContainer && layer.widgetRole === "nav")) {
    const menus = studio.state.navigation.menus || [];
    const activeMenu = menus.find(m => m.id === (htmlTarget.menuId || layer.menuId || studio.state.navigation.activeMenuId)) || menus[0];
    box.querySelector("#insp-nav-menuid").onchange = (e) => {
      if (isContainer) updateProp("menuId", e.target.value, false);
      else updateHtmlProp("menuId", e.target.value, false);
      onRender();
    };
    box.querySelector("#insp-nav-brand").oninput = (e) => {
      if (activeMenu) { activeMenu.brandLabel = e.target.value; studio.notify("navigation"); onRender({ skipInspector: true }); }
    };
    box.querySelector("#insp-nav-orient").onchange = (e) => { if (activeMenu) { activeMenu.orientation = e.target.value; studio.notify("navigation"); onRender(); } };
    box.querySelector("#insp-nav-mobile").onchange = (e) => { if (activeMenu) { activeMenu.mobileMode = e.target.value; studio.notify("navigation"); onRender(); } };
    box.querySelector("#insp-nav-sticky").onchange = (e) => { if (activeMenu) { activeMenu.sticky = Boolean(e.target.checked); studio.notify("navigation"); onRender({ skipInspector: true }); } };
    box.querySelector("#insp-nav-autosync").onchange = (e) => {
      if (activeMenu) {
        activeMenu.autoSyncPages = Boolean(e.target.checked);
        if (activeMenu.autoSyncPages) syncAutoMenusWithPages(studio.state.project);
        studio.notify("navigation");
        onRender();
      }
    };
    box.querySelector("#insp-nav-theme-toggle").onchange = (e) => {
      if (activeMenu) {
        activeMenu.includeThemeToggle = Boolean(e.target.checked);
        studio.notify("navigation");
        onRender();
      }
    };
    box.querySelector("#insp-nav-add-theme").onclick = () => {
      if (activeMenu) {
        activeMenu.includeThemeToggle = true;
      }
      if (isContainer && layer.widgetRole === "nav") {
        const hasToggle = (layer.children || []).some(c => (getLeafHtmlChild(c) || c).type === "themetoggle");
        if (!hasToggle) {
          studio.addAcornInsideContainer(layer, "themetoggle", { width: 112, height: 34, widgetPart: "nav-theme" });
        }
      }
      studio.notify("navigation");
      studio.recordHistory("Added Dark Mode Toggle to Navbar");
      onRender();
    };
    box.querySelector("#insp-nav-cta-lbl").oninput = (e) => { if (activeMenu) { activeMenu.cta = activeMenu.cta || {}; activeMenu.cta.label = e.target.value; studio.notify("navigation"); onRender({ skipInspector: true }); } };
    box.querySelector("#insp-nav-cta-link").onchange = (e) => { if (activeMenu) { activeMenu.cta = activeMenu.cta || {}; activeMenu.cta.linkTo = e.target.value; studio.notify("navigation"); } };
    box.querySelector("#insp-open-nav-tab").onclick = () => { studio.state.rightTab = "navigation"; onRender(); };
  }

  const accEl = box.querySelector("#insp-acc-items");
  if (accEl) {
    accEl.oninput = (e) => {
      const parsed = e.target.value.split("\n").filter(Boolean).map(line => {
        const [title, ...rest] = line.split("|");
        return { title: (title || "").trim(), body: rest.join("|").trim() };
      });
      updateHtmlProp("items", parsed, true);
    };
  }
  bindImageField(box, "insp-ba-before", "Before Image", (val, _, skipSelf) => updateHtmlProp("beforeSrc", val, skipSelf));
  bindImageField(box, "insp-ba-after", "After Image", (val, _, skipSelf) => updateHtmlProp("afterSrc", val, skipSelf));
  bindHtml("#insp-ba-blbl", "beforeLabel");
  bindHtml("#insp-ba-albl", "afterLabel");

  bindImageField(box, "insp-car-s1", "Slide 1 Image", (val, _, skipSelf) => {
    const slides = Array.isArray(htmlTarget.slides) && htmlTarget.slides.length ? structuredClone(htmlTarget.slides) : [{ title: "Slide 1", caption: "", src: "" }];
    slides[0].src = val;
    updateHtmlProp("slides", slides, skipSelf);
  });
  const carEl = box.querySelector("#insp-car-slides");
  if (carEl) {
    carEl.oninput = (e) => {
      const parsed = e.target.value.split("\n").filter(Boolean).map(line => {
        const [title, caption, src] = line.split("|").map(s => (s || "").trim());
        return { title: title || "Slide", caption: caption || "", src: src || "" };
      });
      updateHtmlProp("slides", parsed, true);
    };
  }

  bindHtml("#insp-prod-title", "title");
  bindHtml("#insp-prod-price", "price", v => Number(v) || 0);
  bindHtml("#insp-prod-curr", "currency");
  bindImageField(box, "insp-prod-src", "Product Image", (val, effects, skipSelf) => {
    updateHtmlProp("src", val, skipSelf);
    if (effects?.radius !== undefined) studio.updateHtmlProp(layer, "radius", effects.radius);
  }, { radius: htmlTarget.radius ?? 10 });
  bindHtml("#insp-prod-url", "checkoutUrl");
  const prodVars = box.querySelector("#insp-prod-vars");
  if (prodVars) {
    prodVars.oninput = (e) => updateHtmlProp("variants", e.target.value.split(",").map(s => s.trim()).filter(Boolean), true);
  }

  const convBtn = box.querySelector("#insp-convert-container");
  if (convBtn) {
    convBtn.onclick = () => {
      studio.convertAcornToEditableContainer(layer.id);
      onRender();
    };
  }

  const globalChk = box.querySelector("#insp-is-global");
  if (globalChk) {
    globalChk.onchange = (e) => {
      updateProp("isGlobal", Boolean(e.target.checked), true);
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

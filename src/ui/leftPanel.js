import { getLeafHtmlChild, isLeafAcorn } from "../core/schema.js";
import { showAcornContextMenu } from "./contextMenu.js";
import { escapeHtml } from "./renderElement.js";

let draggedLayerId = null;
let lastLayerRowClick = { id: null, time: 0 };

const ICONS = {
  eyeOpen: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeClosed: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  lockClosed: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  lockOpen: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.4-2"/></svg>`,
  container: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  text: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`,
  heading: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4v16"/><path d="M18 4v16"/><path d="M6 12h12"/></svg>`,
  link: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  button: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="10" rx="4"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
  image: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>`,
  media: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 16 12 10 15 10 9"/></svg>`,
  input: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="10" rx="2"/><line x1="7" y1="10" x2="7" y2="14"/></svg>`,
  shape: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`,
  circle: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`,
  line: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="12" x2="20" y2="12"/></svg>`,
  table: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/></svg>`,
  nav: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="15" y2="18"/></svg>`,
  widget: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M17 13v8M13 17h8"/></svg>`,
  product: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>`
};

export function getAcornTypeIconSvg(acorn) {
  const leafChild = getLeafHtmlChild(acorn);
  const role = acorn.widgetRole;
  if (role === "nav") return ICONS.nav;
  if (role === "product") return ICONS.product;
  if (["accordion", "beforeafter", "carousel", "tabs", "pricing", "testimonials", "countdown", "alert"].includes(role)) return ICONS.widget;
  if (!leafChild && acorn.type === "group") return ICONS.container;
  const type = leafChild ? leafChild.type : acorn.type;
  if (type === "heading") return ICONS.heading;
  if (["text", "list", "quote", "code"].includes(type)) return ICONS.text;
  if (type === "navlink") return ICONS.link;
  if (type === "nav") return ICONS.nav;
  if (type === "product") return ICONS.product;
  if (["accordion", "beforeafter", "carousel", "themetoggle", "tabs", "pricing", "testimonials", "countdown", "alert"].includes(type)) return ICONS.widget;
  if (type === "button") return ICONS.button;
  if (type === "image") return ICONS.image;
  if (["video", "audio", "iframe"].includes(type)) return ICONS.media;
  if (["textbox", "email", "password", "number", "textarea", "checkbox", "radio", "select", "date", "range"].includes(type)) return ICONS.input;
  if (type === "circle") return ICONS.circle;
  if (type === "line") return ICONS.line;
  if (type === "table") return ICONS.table;
  return ICONS.shape;
}

function startRowInlineRename(row, layer, studio, onRender) {
  const nameSpan = row.querySelector(".layer-name");
  if (!nameSpan || row.querySelector(".layer-rename-input")) return;

  const input = document.createElement("input");
  input.type = "text";
  input.className = "layer-rename-input";
  input.value = layer.name || "";
  nameSpan.replaceWith(input);
  row.draggable = false;
  input.focus();
  input.select();

  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    row.draggable = true;
    if (commit) {
      const nextName = input.value.trim();
      if (nextName && nextName !== layer.name) {
        studio.renameAcorn(layer.id, nextName);
      }
    }
    onRender();
  };

  input.onclick = (e) => e.stopPropagation();
  input.onblur = () => finish(true);
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      finish(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      finish(false);
    }
  };
}

export function renderLeftPanel(studio, onRender) {
  const { state } = studio;
  const list = document.getElementById("layer-list");
  if (!list) return;
  list.innerHTML = "";

  const drawLayerRow = (l, depth = 0) => {
    const row = document.createElement("div");
    const isSel = state.selectedIds.includes(l.id);
    const isVis = l.visible !== false;
    row.className = "layer-item" + (isSel ? " selected" : "") + (!isVis ? " hidden-layer" : "") + (depth > 0 ? " child-layer" : "");
    if (depth > 1) row.style.paddingLeft = (12 + depth * 12) + "px";
    row.draggable = true;

    const hasChildren = l.type === "group" && Array.isArray(l.children);
    const toggleHtml = hasChildren
      ? `<button class="layer-toggle-btn" data-action="collapse" title="${l.collapsed ? "Expand" : "Collapse"}">${l.collapsed ? "&#9656;" : "&#9662;"}</button>`
      : `<span style="width:14px;display:inline-block;"></span>`;

    row.innerHTML = `
      <span class="layer-drag-handle" title="Drag to reorder">&#8942;&#8942;</span>
      ${toggleHtml}
      <button class="layer-icon-btn" data-action="vis" title="Toggle visibility in ${state.currentViewport}">${isVis ? ICONS.eyeOpen : ICONS.eyeClosed}</button>
      <span class="layer-type-icon" title="${isLeafAcorn(l) ? "1:1 Leaf Acorn" : "Container Acorn"}">${getAcornTypeIconSvg(l)}</span>
      <span class="layer-name" title="Double-click to rename">${escapeHtml(l.name)}</span>
      <span class="layer-order-btns">
        <button class="layer-icon-btn" data-action="up" title="Move Layer Up (Forward)">&#9650;</button>
        <button class="layer-icon-btn" data-action="down" title="Move Layer Down (Backward)">&#9660;</button>
      </span>
      <button class="layer-icon-btn" data-action="lock" title="Lock / Unlock">${l.locked ? ICONS.lockClosed : ICONS.lockOpen}</button>
    `;

    const collapseBtn = row.querySelector('[data-action="collapse"]');
    if (collapseBtn) {
      collapseBtn.onclick = (e) => {
        e.stopPropagation();
        l.collapsed = !l.collapsed;
        onRender();
      };
    }
    row.querySelector('[data-action="vis"]').onclick = (e) => {
      e.stopPropagation();
      l.visible = l.visible === false;
      studio.recordHistory(`Toggled ${l.name} in ${state.currentViewport}`);
      onRender();
    };
    row.querySelector('[data-action="up"]').onclick = (e) => {
      e.stopPropagation();
      studio.nudgeLayerPriority(l.id, 1);
      onRender();
    };
    row.querySelector('[data-action="down"]').onclick = (e) => {
      e.stopPropagation();
      studio.nudgeLayerPriority(l.id, -1);
      onRender();
    };
    row.querySelector('[data-action="lock"]').onclick = (e) => {
      e.stopPropagation();
      l.locked = !l.locked;
      studio.notify("lock");
      onRender();
    };

    row.addEventListener("dragstart", (e) => {
      draggedLayerId = l.id;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", l.id);
    });
    row.addEventListener("dragover", (e) => {
      if (!draggedLayerId || draggedLayerId === l.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = row.getBoundingClientRect();
      const above = (e.clientY - rect.top) < rect.height / 2;
      row.classList.toggle("drag-over-top", above);
      row.classList.toggle("drag-over-bottom", !above);
    });
    row.addEventListener("dragleave", (e) => {
      if (row.contains(e.relatedTarget)) return;
      row.classList.remove("drag-over-top", "drag-over-bottom");
    });
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      const dragId = draggedLayerId || e.dataTransfer.getData("text/plain");
      const rect = row.getBoundingClientRect();
      const above = (e.clientY - rect.top) < rect.height / 2;
      row.classList.remove("drag-over-top", "drag-over-bottom");
      if (dragId && dragId !== l.id) {
        studio.dropLayerPriority(dragId, l.id, above);
        onRender();
      }
      draggedLayerId = null;
    });
    row.addEventListener("dragend", () => {
      draggedLayerId = null;
      list.querySelectorAll(".layer-item").forEach(el => el.classList.remove("drag-over-top", "drag-over-bottom"));
    });

    row.onclick = (e) => {
      if (e.target.classList.contains("layer-rename-input")) return;
      const now = Date.now();
      if (lastLayerRowClick.id === l.id && (now - lastLayerRowClick.time) < 380) {
        lastLayerRowClick = { id: null, time: 0 };
        state.selectedIds = [l.id];
        startRowInlineRename(row, l, studio, onRender);
        return;
      }
      lastLayerRowClick = { id: l.id, time: now };
      if (e.shiftKey) {
        if (state.selectedIds.includes(l.id)) state.selectedIds = state.selectedIds.filter(x => x !== l.id);
        else state.selectedIds.push(l.id);
      } else {
        state.selectedIds = [l.id];
      }
      onRender();
    };

    row.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.selectedIds.includes(l.id)) {
        state.selectedIds = [l.id];
      }
      showAcornContextMenu(studio, l, e.clientX, e.clientY, onRender, {
        onRename: () => startRowInlineRename(row, l, studio, onRender)
      });
    };

    list.appendChild(row);
    if (l.type === "group" && !l.collapsed && Array.isArray(l.children)) {
      [...l.children].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0)).reverse().forEach(c => drawLayerRow(c, depth + 1));
    }
  };

  [...studio.getLayers()].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0)).reverse().forEach(l => drawLayerRow(l, 0));

  const hList = document.getElementById("history-list");
  if (hList) {
    hList.innerHTML = "";
    state.historyStates.forEach((h, i) => {
      const el = document.createElement("div");
      el.className = "history-item" + (i === state.historyIdx ? " current" : "");
      el.textContent = `${i + 1}. ${h.label}`;
      el.onclick = () => {
        studio.jumpHistory(i);
        onRender();
      };
      hList.appendChild(el);
    });
  }

  renderComponentList(studio, onRender);
}

export function renderComponentList(studio, onRender) {
  const el = document.getElementById("component-list");
  if (!el) return;
  const comps = studio.state.components;
  if (comps.length === 0) {
    el.innerHTML = `<p style="color:var(--text-dim);margin:0;">Select any Acorn and click <strong>+ Save</strong> to reuse it synced across pages.</p>`;
    return;
  }
  el.innerHTML = "";
  comps.forEach(c => {
    const card = document.createElement("div");
    card.className = "comp-card";
    card.innerHTML = `
      <span style="font-size:11.5px;font-weight:500;">${escapeHtml(c.name)}</span>
      <button class="btn" style="padding:3px 7px;font-size:10.5px;">+ Insert</button>
    `;
    card.querySelector("button").onclick = () => {
      if (studio.state.focusStack.length === 0) {
        alert("Open a Page Acorn first to insert a component.");
        return;
      }
      studio.insertComponent(c.syncId);
      onRender();
    };
    el.appendChild(card);
  });
}

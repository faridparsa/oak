import { getLeafHtmlChild, isLeafAcorn } from "../core/schema.js";
import { showAcornContextMenu } from "./contextMenu.js";
import { ICONS } from "./icons.js";
import { escapeHtml } from "./renderElement.js";

let draggedLayerId = null;
let lastLayerRowClick = { id: null, time: 0 };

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
  if (type === "svg") return ICONS.svgIcon;
  if (["accordion", "beforeafter", "carousel", "themetoggle", "tabs", "pricing", "testimonials", "countdown", "alert"].includes(type)) return ICONS.widget;
  if (type === "button") return ICONS.button;
  if (type === "image") return ICONS.image;
  if (["video", "audio", "iframe"].includes(type)) return ICONS.media;
  if (["textbox", "email", "password", "number", "textarea", "checkbox", "radio", "select", "date", "range"].includes(type)) return ICONS.forms;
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
        <button class="layer-icon-btn" data-action="up" title="Move Layer Up (Forward)">${ICONS.arrowUp}</button>
        <button class="layer-icon-btn" data-action="down" title="Move Layer Down (Backward)">${ICONS.arrowDown}</button>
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

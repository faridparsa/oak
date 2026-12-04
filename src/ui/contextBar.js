import { REPETITIVE_WIDGET_ADD_LABELS, VIEWPORTS } from "../core/constants.js";
import { getLeafHtmlChild, isLeafAcorn, setAcornBox } from "../core/schema.js";
import { ICONS } from "./icons.js";

export function renderContextBar(studio, onRender) {
  const bar = document.getElementById("context-bar");
  if (!bar) return;
  const { state } = studio;

  if (state.activeTool === "add-acorn") {
    const label = state.pendingElementType ? state.pendingElementType.toUpperCase() : "Acorn";
    bar.innerHTML = `
      <span class="ctx-label" style="color:#93c5fd;">Add ${label}</span><div class="ctx-sep"></div>
      <span style="color:var(--text);font-size:11.5px;">Click anywhere on the PAGE for default size, or drag a box to set its exact size.</span>
    `;
    return;
  }

  if (state.selectedIds.length >= 2) {
    bar.innerHTML = `
      <span class="ctx-label">${state.selectedIds.length} Selected</span><div class="ctx-sep"></div>
      <button class="btn" data-ctx-align="left">Align Left</button>
      <button class="btn" data-ctx-align="center">Align Center</button>
      <button class="btn" data-ctx-align="top">Align Top</button>
      <div class="ctx-sep"></div>
      <button class="btn active" id="ctx-group-btn">Group into Folder</button>
    `;
    bar.querySelectorAll("[data-ctx-align]").forEach(btn => {
      btn.onclick = () => {
        studio.alignSelected(btn.dataset.ctxAlign);
        onRender();
      };
    });
    bar.querySelector("#ctx-group-btn").onclick = () => {
      studio.groupSelected();
      onRender();
    };
    return;
  }

  if (state.selectedIds.length === 1) {
    const l = studio.findLayerById(state.selectedIds[0]);
    if (!l) return;
    const leafChild = getLeafHtmlChild(l);
    const isContainer = l.type === "group" && !leafChild;
    const addLabel = isContainer && l.widgetRole ? REPETITIVE_WIDGET_ADD_LABELS[l.widgetRole] : "";
    bar.innerHTML = `
      <span class="ctx-label">${l.name}</span><div class="ctx-sep"></div>
      <div class="ctx-group"><span>Rotate</span><input type="number" id="ctx-rotate-input" class="ctx-input" style="width:54px;" value="${l.rotation || 0}"><span>&deg;</span></div>
      <button class="btn" id="ctx-center-btn">Center Horizontally</button>
      ${isContainer ? `<button class="btn" id="ctx-ungroup-btn">Ungroup</button>` : ""}
      ${addLabel ? `<button class="btn primary" id="ctx-widget-add-btn">${addLabel}</button>` : ""}
      <div class="ctx-sep"></div>
      <button class="btn" id="ctx-dup-btn" style="display:inline-flex;align-items:center;gap:4px;">${ICONS.duplicate}<span>Duplicate</span></button>
      <button class="btn" id="ctx-del-btn" style="color:#f87171;display:inline-flex;align-items:center;gap:4px;">${ICONS.trash}<span>Delete</span></button>
    `;
    bar.querySelector("#ctx-rotate-input").oninput = (e) => {
      setAcornBox(l, { rotation: Number(e.target.value) || 0 });
      if (l.syncId) studio.syncComponentInstances(l);
      studio.notify("rotate");
      onRender();
    };
    bar.querySelector("#ctx-center-btn").onclick = () => {
      studio.alignSingleLayer("center");
      onRender();
    };
    const ungrp = bar.querySelector("#ctx-ungroup-btn");
    if (ungrp) {
      ungrp.onclick = () => {
        studio.ungroupSelected();
        onRender();
      };
    }
    const wAdd = bar.querySelector("#ctx-widget-add-btn");
    if (wAdd) {
      wAdd.onclick = () => {
        studio.appendCompositeItem(l.id);
        onRender();
      };
    }
    bar.querySelector("#ctx-dup-btn").onclick = () => {
      studio.duplicateSelected();
      onRender();
    };
    bar.querySelector("#ctx-del-btn").onclick = () => {
      studio.deleteSelected();
      onRender();
    };
    return;
  }

  const dims = studio.getActiveCanvasDimensions();
  bar.innerHTML = `
    <span class="ctx-label">Canvas &middot; ${dims.width} &times; ${dims.height}</span>
    <div class="ctx-sep"></div>
    <span style="color:var(--text-muted);font-size:11px;">Tip: Shift+Click to multi-select, Arrow keys nudge (1px / Shift 16px), Alt bypasses 16px snap, Cmd+V pastes an image.</span>
  `;
}

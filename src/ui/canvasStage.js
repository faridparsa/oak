import {
  DEFAULT_VIEW_HEIGHT,
  EDITABLE_TEXT_TYPES,
  PLACEHOLDER_INPUT_TYPES,
  VIEWPORTS
} from "../core/constants.js";
import {
  getLeafHtmlChild,
  getViewAcorn,
  isLeafAcorn,
  reflowContainerChildren,
  setAcornBox,
  syncLeafChildSize
} from "../core/schema.js";
import { computeSmartGuides, snapValue } from "../core/state.js";
import { showAcornContextMenu, showGuideContextMenu, showPageContextMenu, showViewContextMenu } from "./contextMenu.js";
import { applyHtmlNodeVisual, escapeHtml } from "./renderElement.js";

let lastAcornClick = { id: null, time: 0 };
let latestStageRender = () => {};

export function triggerZoomAnim(studio, cls) {
  const target = studio.state.focusStack.length === 0
    ? document.getElementById("sitemap-view")
    : document.getElementById("browser-frame");
  if (!target) return;
  const { xPct, yPct } = studio.state.lastFocusOrigin;
  target.style.transformOrigin = `${xPct}% ${yPct}%`;
  target.classList.remove("tm-cycle-up", "tm-cycle-down", "acorn-focus-in", "acorn-zoom-out");
  void target.offsetWidth;
  target.classList.add(cls);
}

export function renderFocusHud(studio, onRender) {
  const { state } = studio;
  const backBtn = document.getElementById("btn-goback");
  const focusBtn = document.getElementById("btn-focus");
  const previewBtn = document.getElementById("btn-preview");
  const syncBtn = document.getElementById("btn-sync-toggle");
  const crumb = document.getElementById("schema-crumb");
  if (!backBtn || !focusBtn || !crumb) return;

  backBtn.disabled = state.focusStack.length === 0;
  const selLayer = state.selectedIds.length === 1 ? studio.findLayerById(state.selectedIds[0]) : null;
  focusBtn.disabled = state.focusStack.length === 0 || !selLayer || selLayer.type !== "group" || isLeafAcorn(selLayer);
  if (previewBtn) {
    const inFocus = state.focusStack.length > 1;
    previewBtn.disabled = inFocus;
    previewBtn.title = inFocus
      ? "Exit Container Focus (GO BACK) to preview full Page"
      : "Open live page preview in a new tab";
  }

  const sc = studio.getCurrentScopeAcorn();
  if (syncBtn) {
    if (sc && sc.syncId) {
      syncBtn.style.display = "inline-flex";
      const on = sc.syncEnabled !== false;
      syncBtn.textContent = on ? "Sync: ON" : "Sync: OFF";
      syncBtn.classList.toggle("active", on);
    } else {
      syncBtn.style.display = "none";
    }
  }

  let html = `<span class="${state.focusStack.length === 0 ? "crumb-cur" : "crumb-link"}" data-crumb="0">Oak (Site Map)</span>`;
  const page = studio.getCurrentPageAcorn();
  if (page) {
    const isLastPage = state.focusStack.length === 1;
    html += ` / <span class="${isLastPage ? "crumb-cur" : "crumb-link"}" data-crumb="1">${escapeHtml(page.name)}</span>`;
    let cur = getViewAcorn(page, state.currentViewport);
    if (cur) html += ` / <span class="doc-badge" style="padding:1px 6px;">${escapeHtml(cur.name)}</span>`;
    for (let i = 1; i < state.focusStack.length; i++) {
      const target = state.focusStack[i];
      cur = (cur?.children || []).find(c => c.id === target || c.viewSyncId === target);
      const name = cur ? cur.name : target;
      const isLast = i === state.focusStack.length - 1;
      html += ` / <span class="${isLast ? "crumb-cur" : "crumb-link"}" data-crumb="${i + 1}">${escapeHtml(name)}</span>`;
    }
  }
  crumb.innerHTML = html;
  crumb.querySelectorAll("[data-crumb]").forEach(el => {
    el.onclick = () => {
      const depth = Number(el.dataset.crumb);
      state.focusStack = state.focusStack.slice(0, depth);
      state.selectedIds = [];
      onRender();
    };
  });
}

export function renderSiteMap(studio, onRender) {
  const { state } = studio;
  const sm = document.getElementById("sitemap-view");
  if (!sm) return;

  sm.innerHTML = `
    <div class="sitemap-toolbar">
      <strong style="font-size:13px;">Oak &middot; Site Map (All PAGE Acorns)</strong>
      <select id="sm-template-select" class="btn" title="Choose a starter template for new pages">
        <option value="blank">Template: Blank</option>
        <option value="portfolio">Template: Portfolio Gallery</option>
        <option value="restaurant">Template: Restaurant Menu</option>
        <option value="contact">Template: Contact</option>
      </select>
      <button class="btn primary" id="sm-new-page">+ New Page Acorn</button>
    </div>
    <div class="sitemap-grid" id="sitemap-grid"></div>
  `;

  sm.querySelector("#sm-new-page").onclick = () => {
    const tpl = sm.querySelector("#sm-template-select")?.value || "blank";
    const defaultName = tpl === "portfolio" ? "Portfolio" : tpl === "restaurant" ? "Menu" : tpl === "contact" ? "Contact" : "About";
    const name = prompt("Name for your new Page Acorn:", defaultName);
    if (!name || !name.trim()) return;
    studio.createPageAcorn(name, tpl);
    onRender();
  };

  const grid = document.getElementById("sitemap-grid");
  state.pages.forEach(page => {
    const normView = getViewAcorn(page, "normal") || { children: [] };
    const items = normView.children || [];
    const linkableItems = items.filter(c => {
      const ch = getLeafHtmlChild(c) || c;
      return ["button", "navlink", "heading", "text", "shape", "image", "group"].includes(ch.type);
    });
    const links = items
      .filter(c => c.linkTo)
      .map(c => state.pages.find(p => p.id === c.linkTo)?.name)
      .filter(Boolean);

    const card = document.createElement("div");
    card.className = "sitemap-card";
    card.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      showPageContextMenu(studio, page, e.clientX, e.clientY, onRender, {
        onOpen: () => triggerZoomAnim(studio, "acorn-focus-in")
      });
    };
    card.onclick = () => {
      state.focusStack = [page.id];
      state.selectedIds = [];
      onRender();
      triggerZoomAnim(studio, "acorn-focus-in");
    };

    let mini = "";
    items
      .filter(l => l.visible !== false)
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
      .forEach(l => {
        const ch = getLeafHtmlChild(l) || l;
        const bg = ch.fill || (ch.type === "image" ? "#dbeafe" : (ch.type === "button" ? "#2563eb" : "transparent"));
        const bd = ch.stroke ? `border:1px solid ${ch.stroke};` : (l.type === "group" && !isLeafAcorn(l) ? "border:1px dashed #3b82f6;" : "");
        const txt = ["heading", "text", "navlink", "button"].includes(ch.type) ? escapeHtml(ch.text || l.name) : "";
        mini += `<div style="position:absolute;left:${l.x || 0}px;top:${l.y || 0}px;width:${l.width || 120}px;height:${l.height || 32}px;background:${bg};${bd}border-radius:${ch.radius || 0}px;font-size:${ch.fontSize || 14}px;color:${ch.color || "#18181b"};overflow:hidden;white-space:nowrap;">${txt}</div>`;
      });

    const otherPages = state.pages.filter(p => p.id !== page.id);
    const linkRowHtml = otherPages.length > 0
      ? `<div class="sitemap-link-row" onclick="event.stopPropagation()">
          <span style="color:var(--text-muted);">Quick Link:</span>
          <select class="sm-src-select" title="Choose Acorn on this page">${linkableItems.length
            ? linkableItems.map(it => `<option value="${it.id}">${escapeHtml(it.name)}</option>`).join("")
            : `<option value="__new__">+ New Nav Link</option>`}</select>
          <span>&rarr;</span>
          <select class="sm-tgt-select" title="Target Page Acorn">
            <option value="">Select page...</option>
            ${otherPages.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("")}
          </select>
        </div>`
      : "";

    card.innerHTML = `
      <div class="sitemap-preview"><div class="sitemap-preview-inner">${mini}</div></div>
      <div class="sitemap-meta">
        <div class="sitemap-title">
          <span>${escapeHtml(page.name)}</span>
          <div style="display:flex;align-items:center;gap:4px;">
            <span class="doc-badge">${items.length} acorns</span>
            <button class="btn sm-dup-btn" style="padding:1px 6px;font-size:10px;" title="Duplicate Page Acorn">Dup</button>
            <button class="btn sm-del-btn" style="padding:1px 6px;font-size:10px;color:#f87171;" title="Delete Page Acorn">&times;</button>
          </div>
        </div>
        <div class="sitemap-links">${links.length ? "Links to: " + escapeHtml([...new Set(links)].join(", ")) : "Click card to edit page"}</div>
        ${linkRowHtml}
      </div>
    `;

    card.querySelector(".sm-dup-btn").onclick = (e) => {
      e.stopPropagation();
      studio.duplicatePageAcorn(page.id);
      onRender();
    };
    card.querySelector(".sm-del-btn").onclick = (e) => {
      e.stopPropagation();
      studio.deletePageAcorn(page.id);
      onRender();
    };

    const tgtSel = card.querySelector(".sm-tgt-select");
    const srcSel = card.querySelector(".sm-src-select");
    if (tgtSel && srcSel) {
      tgtSel.onchange = (e) => {
        const targetPageId = e.target.value;
        if (!targetPageId) return;
        const targetPage = state.pages.find(p => p.id === targetPageId);
        if (srcSel.value === "__new__") {
          const prevStack = [...state.focusStack];
          state.focusStack = [page.id];
          const created = studio.addHtmlElementAcorn("navlink", {
            x: 32,
            y: 24,
            isClick: true,
            overrides: { text: targetPage ? targetPage.name : "Link" }
          });
          if (created) created.linkTo = targetPageId;
          state.focusStack = prevStack;
        } else {
          const item = items.find(it => it.id === srcSel.value);
          if (item) {
            item.linkTo = targetPageId;
            studio.notify("sitemap-link");
          }
        }
        onRender();
      };
    }

    grid.appendChild(card);
  });
}

export function renderRulers(studio, activeLayer, cw, ch) {
  const topR = document.getElementById("ruler-top");
  const leftR = document.getElementById("ruler-left");
  const corner = document.getElementById("ruler-corner");
  const cont = document.getElementById("canvas-container");
  if (!topR || !leftR || !corner || !cont) return;

  if (!studio.state.rulerEnabled) {
    topR.style.display = leftR.style.display = corner.style.display = "none";
    cont.style.marginLeft = "0px";
    return;
  }

  topR.style.display = leftR.style.display = corner.style.display = "block";
  cont.style.marginLeft = "20px";
  const w = cw || VIEWPORTS[studio.state.currentViewport].width;
  const h = ch || DEFAULT_VIEW_HEIGHT;

  let topHtml = "";
  for (let x = 0; x <= w; x += 64) {
    topHtml += `<span class="ruler-tick" style="left:${x + 2}px;top:4px;">${x}</span>`;
  }
  let leftHtml = "";
  for (let y = 0; y <= h; y += 64) {
    leftHtml += `<span class="ruler-tick" style="top:${y + 2}px;left:2px;">${y}</span>`;
  }
  if (activeLayer) {
    const d = activeLayer._display || activeLayer;
    topHtml += `<div class="ruler-band" style="left:${d.x}px;width:${d.width}px;top:0;bottom:0;"></div>`;
    leftHtml += `<div class="ruler-band" style="top:${d.y}px;height:${d.height}px;left:0;right:0;"></div>`;
  }
  topR.innerHTML = topHtml;
  leftR.innerHTML = leftHtml;

  topR.onmousedown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    startGuideDrag(studio, "h", -1, e);
  };
  leftR.onmousedown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    startGuideDrag(studio, "v", -1, e);
  };
}

function snapCoordToGuides(val, list, threshold = 8) {
  for (const g of list || []) {
    if (Math.abs(val - g) <= threshold) return g;
  }
  return val;
}

function startGuideDrag(studio, axis, index, startEv) {
  const canvas = document.getElementById("canvas");
  if (!canvas) return;
  const zoom = studio.state.zoom || 1;
  const readout = document.createElement("div");
  readout.className = "ruler-guide-readout";
  document.body.appendChild(readout);

  const preview = document.createElement("div");
  preview.className = `user-guide ${axis}`;
  preview.style.opacity = "0.85";
  preview.style.pointerEvents = "none";
  canvas.appendChild(preview);

  const getPos = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const delta = axis === "h" ? (ev.clientY - rect.top) : (ev.clientX - rect.left);
    return Math.round(delta / zoom);
  };

  const updatePreview = (ev) => {
    const pos = getPos(ev);
    if (axis === "h") preview.style.top = pos + "px";
    else preview.style.left = pos + "px";
    preview.style.display = pos < 0 ? "none" : "block";
    readout.textContent = pos < 0 ? "Release to remove" : `${axis === "h" ? "Y" : "X"}: ${pos}px`;
    readout.style.left = (ev.clientX + 12) + "px";
    readout.style.top = (ev.clientY + 12) + "px";
    return pos;
  };

  updatePreview(startEv);

  const onMove = (ev) => updatePreview(ev);
  const onUp = (ev) => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    readout.remove();
    preview.remove();
    const pos = getPos(ev);
    if (index === -1) {
      if (pos >= 0) studio.addGuide(axis, pos);
    } else if (pos < 0) {
      studio.removeGuide(axis, index);
    } else {
      studio.updateGuide(axis, index, pos);
    }
    latestStageRender();
  };

  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
}

function renderUserGuides(studio, canvas) {
  const guides = studio.getGuides();
  ["h", "v"].forEach(axis => {
    (guides[axis] || []).forEach((pos, idx) => {
      const g = document.createElement("div");
      g.className = `user-guide ${axis}`;
      g.dataset.axis = axis;
      g.dataset.idx = String(idx);
      g.title = `${axis === "h" ? "Y" : "X"}: ${Math.round(pos)}px (drag to move/remove, right-click to delete)`;
      if (axis === "h") g.style.top = Math.round(pos) + "px";
      else g.style.left = Math.round(pos) + "px";
      g.onmousedown = (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        startGuideDrag(studio, axis, idx, e);
      };
      g.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        showGuideContextMenu(studio, axis, idx, pos, e.clientX, e.clientY, latestStageRender);
      };
      canvas.appendChild(g);
    });
  });
}

function showDomGuides(studio, movingLayer, box) {
  const canvas = document.getElementById("canvas");
  if (!canvas) return box;
  canvas.querySelectorAll(".guide-line").forEach(g => g.remove());
  const { width: vw, height: vh } = studio.getActiveCanvasDimensions();
  const res = computeSmartGuides(movingLayer.id, box, studio.getLayers(), vw, vh, studio.state.snapEnabled, studio.getGuides());

  res.verticalGuides.forEach(v => {
    const g = document.createElement("div");
    g.className = "guide-line v";
    g.style.left = Math.round(v) + "px";
    canvas.appendChild(g);
  });
  res.horizontalGuides.forEach(v => {
    const g = document.createElement("div");
    g.className = "guide-line h";
    g.style.top = Math.round(v) + "px";
    canvas.appendChild(g);
  });
  return { x: res.x, y: res.y };
}

function clearDomGuides() {
  document.getElementById("canvas")?.querySelectorAll(".guide-line").forEach(g => g.remove());
}

function startInlineEdit(studio, el, layer, onRender) {
  if (!el || !layer) return;
  const target = getLeafHtmlChild(layer) || layer;
  if (target.type === "nav") {
    const nav = studio.state.navigation;
    const menu = nav.menus.find(m => m.id === (target.menuId || nav.activeMenuId)) || nav.menus[0];
    const brandEl = el.querySelector(".oak-nav-brand-text") || el;
    brandEl.contentEditable = "true";
    brandEl.style.cursor = "text";
    brandEl.style.outline = "2px solid #2563eb";
    brandEl.focus();
    const range = document.createRange();
    range.selectNodeContents(brandEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const finishNav = () => {
      brandEl.contentEditable = "false";
      brandEl.style.outline = "";
      const val = brandEl.textContent.trim();
      if (menu && val) menu.brandLabel = val;
      studio.notify("navigation");
      studio.recordHistory(`Edited ${layer.name} brand`);
      onRender();
    };
    brandEl.onblur = finishNav;
    brandEl.onkeydown = (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); brandEl.blur(); }
      if (ev.key === "Escape") { onRender(); }
    };
    return;
  }

  const subSelectorMap = {
    accordion: ".oak-acc-title-0",
    product: ".oak-prod-title",
    button: ".oak-btn-text",
    themetoggle: ".oak-theme-text"
  };
  const editEl = (subSelectorMap[target.type] && el.querySelector(subSelectorMap[target.type])) || el;

  const isPlaceholder = PLACEHOLDER_INPUT_TYPES.has(target.type);
  if (target.type === "list") {
    editEl.textContent = target.text || "Item 1\nItem 2\nItem 3";
  }
  if (target.type === "text" || target.type === "quote") {
    editEl.textContent = target.text || "";
  }
  editEl.contentEditable = "true";
  editEl.style.cursor = "text";
  editEl.style.outline = "2px solid #2563eb";
  editEl.focus();

  const range = document.createRange();
  range.selectNodeContents(editEl);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  const finish = () => {
    editEl.contentEditable = "false";
    editEl.style.cursor = "move";
    const val = ["list", "code", "textarea"].includes(target.type)
      ? (editEl.innerText || editEl.textContent).trim()
      : editEl.textContent.trim();
    if (target.type === "accordion") {
      if (val && Array.isArray(target.items) && target.items[0]) {
        target.items[0].title = val;
      }
    } else if (target.type === "product") {
      target.title = val || target.title;
    } else if (isPlaceholder) {
      target.placeholder = val || target.placeholder;
    } else {
      target.text = val || target.text;
    }
    studio.syncNonLayoutToOtherViews(layer);
    if (layer.syncId) studio.syncComponentInstances(layer);
    studio.syncAllActiveComponents();
    studio.recordHistory(`Edited ${layer.name}`);
    onRender();
  };

  editEl.onblur = finish;
  editEl.onkeydown = (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey && !["list", "code", "textarea"].includes(target.type)) {
      ev.preventDefault();
      editEl.blur();
    }
    if (ev.key === "Escape") {
      onRender();
    }
  };
}

export function focusSelectedAcorn(studio, onRender) {
  const { state } = studio;
  if (state.selectedIds.length !== 1) return false;
  const l = studio.findLayerById(state.selectedIds[0]);
  if (!l || l.type !== "group" || isLeafAcorn(l)) return false;

  const { width: cw, height: ch } = studio.getActiveCanvasDimensions();
  state.lastFocusOrigin = {
    xPct: Math.min(92, Math.max(8, Math.round((((l.x || 0) + (l.width || 100) / 2) / cw) * 100))),
    yPct: Math.min(92, Math.max(8, Math.round((((l.y || 0) + (l.height || 60) / 2) / ch) * 100)))
  };
  l.children = l.children || [];
  const sc = studio.getCurrentScopeAcorn();
  const findPathToAcorn = (list, targetId) => {
    for (const item of list || []) {
      if (item.id === targetId || item.viewSyncId === targetId) return [item];
      if (Array.isArray(item.children) && item.children.length > 0) {
        const sub = findPathToAcorn(item.children, targetId);
        if (sub) return [item, ...sub];
      }
    }
    return null;
  };
  const chain = sc ? findPathToAcorn(sc.children, l.id) : null;
  if (chain && chain.length > 0) {
    for (const node of chain) {
      node.children = node.children || [];
      state.focusStack.push(node.viewSyncId || node.id);
    }
  } else {
    state.focusStack.push(l.viewSyncId || l.id);
  }
  state.selectedIds = [];
  onRender();
  triggerZoomAnim(studio, "acorn-focus-in");
  return true;
}

export function goBackSchema(studio, onRender) {
  const { state } = studio;
  if (state.focusStack.length === 0) return false;
  state.focusStack.pop();
  state.selectedIds = [];
  onRender();
  triggerZoomAnim(studio, "acorn-zoom-out");
  if (state.focusStack.length === 0) state.lastFocusOrigin = { xPct: 50, yPct: 50 };
  return true;
}

function makeInteractive(studio, el, layer, onRender) {
  const { state } = studio;
  el.onmousedown = (e) => {
    if (el.isContentEditable) return;
    if (e.target.classList.contains("resize-handle") || e.target.classList.contains("rotate-handle")) return;

    if (e.shiftKey) {
      if (state.selectedIds.includes(layer.id)) state.selectedIds = state.selectedIds.filter(x => x !== layer.id);
      else state.selectedIds.push(layer.id);
      onRender();
      return;
    }

    if (!state.selectedIds.includes(layer.id)) state.selectedIds = [layer.id];
    const startX = e.clientX;
    const startY = e.clientY;
    const targets = state.selectedIds.map(id => studio.findLayerById(id)).filter(Boolean);
    const origs = targets.map(t => ({ t, x: t.x || 0, y: t.y || 0, width: t.width || 120, height: t.height || 32 }));
    let moved = false;

    const onMove = (ev) => {
      if (Math.abs(ev.clientX - startX) > 3 || Math.abs(ev.clientY - startY) > 3) moved = true;
      if (!moved) return;
      const dx = (ev.clientX - startX) / state.zoom;
      const dy = (ev.clientY - startY) / state.zoom;
      origs.forEach(({ t, x, y, width, height }) => {
        let nx = snapValue(x + dx, state.snapEnabled, ev.altKey, 0);
        let ny = snapValue(y + dy, state.snapEnabled, ev.altKey, 0);
        if (origs.length === 1) {
          const rawBox = { x: Math.max(0, Math.round(x + dx)), y: Math.max(0, Math.round(y + dy)), width, height };
          const guided = showDomGuides(studio, t, rawBox);
          if (guided.x !== rawBox.x) nx = guided.x;
          if (guided.y !== rawBox.y) ny = guided.y;
        }
        setAcornBox(t, { x: nx, y: ny, width, height });
      });
      if (origs.length === 1) {
        el.style.left = layer.x + "px";
        el.style.top = layer.y + "px";
        renderRulers(studio, layer);
      } else {
        onRender({ skipLeft: true, skipInspector: true });
      }
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      clearDomGuides();
      if (!moved) {
        const now = Date.now();
        if (lastAcornClick.id === layer.id && (now - lastAcornClick.time) < 400) {
          lastAcornClick = { id: null, time: 0 };
          state.selectedIds = [layer.id];
          const leafChild = getLeafHtmlChild(layer);
          if (leafChild) {
            if (EDITABLE_TEXT_TYPES.has(leafChild.type)) startInlineEdit(studio, el, layer, onRender);
          } else if (layer.type === "group") {
            focusSelectedAcorn(studio, onRender);
          } else if (EDITABLE_TEXT_TYPES.has(layer.type)) {
            startInlineEdit(studio, el, layer, onRender);
          }
          return;
        }
        lastAcornClick = { id: layer.id, time: now };
      } else {
        if (layer.syncId) studio.syncComponentInstances(layer);
        studio.recordHistory(`Moved ${targets.length > 1 ? targets.length + " Acorns" : layer.name}`);
      }
      onRender();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
}

function makeResizable(studio, handle, el, layer, dir, onRender) {
  const { state } = studio;
  handle.onmousedown = (e) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = layer.x || 0;
    const origY = layer.y || 0;
    const origW = layer.width || 120;
    const origH = layer.height || 32;

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / state.zoom;
      const dy = (ev.clientY - startY) / state.zoom;
      const snap = state.snapEnabled && !ev.altKey;
      let nx = origX;
      let ny = origY;
      let nw = origW;
      let nh = origH;

      const guides = studio.getGuides();
      if (dir.includes("e")) {
        const right = snap ? snapCoordToGuides(snapValue(origX + origW + dx, snap, false, origX + 20), guides.v) : (origX + origW + dx);
        nw = Math.max(20, right - nx);
      }
      if (dir.includes("w")) {
        const rawLeft = snap ? snapCoordToGuides(snapValue(origX + dx, snap, false, 0), guides.v) : (origX + dx);
        nx = Math.min(origX + origW - 20, Math.max(0, rawLeft));
        nw = Math.max(20, origX + origW - nx);
      }
      if (dir.includes("s")) {
        const bot = snap ? snapCoordToGuides(snapValue(origY + origH + dy, snap, false, origY + 16), guides.h) : (origY + origH + dy);
        nh = Math.max(16, bot - ny);
      }
      if (dir.includes("n")) {
        const rawTop = snap ? snapCoordToGuides(snapValue(origY + dy, snap, false, 0), guides.h) : (origY + dy);
        ny = Math.min(origY + origH - 16, Math.max(0, rawTop));
        nh = Math.max(16, origY + origH - ny);
      }
      setAcornBox(layer, { x: nx, y: ny, width: nw, height: nh });
      el.style.left = nx + "px";
      el.style.top = ny + "px";
      el.style.width = nw + "px";
      el.style.height = nh + "px";
      if (layer.type === "group" && !isLeafAcorn(layer)) {
        const innerWrap = el.querySelector(":scope > div");
        if (innerWrap) {
          renderContainerInnerChildren(innerWrap, layer, {
            navigation: state.navigation,
            viewport: state.currentViewport
          });
        }
      }
      renderRulers(studio, layer);
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (layer.syncId) studio.syncComponentInstances(layer);
      studio.recordHistory(`Resized ${layer.name}`);
      onRender();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
}

function makeRotatable(studio, handle, el, layer, onRender) {
  handle.onmousedown = (e) => {
    e.stopPropagation();
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const onMove = (ev) => {
      const deg = Math.round((Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI) + 90);
      layer.rotation = deg;
      el.style.transform = `rotate(${deg}deg)`;
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (layer.syncId) studio.syncComponentInstances(layer);
      studio.recordHistory(`Rotated ${layer.name}`);
      onRender();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
}

function makeScopeResizable(studio, handle, scopeAcorn, dir, onRender) {
  const { state } = studio;
  handle.onmousedown = (e) => {
    e.stopPropagation();
    const sx = e.clientX;
    const sy = e.clientY;
    const isPage = scopeAcorn.type === "view";
    const ow = scopeAcorn.width || (isPage ? VIEWPORTS[state.currentViewport].width : 320);
    const oh = scopeAcorn.height || (isPage ? DEFAULT_VIEW_HEIGHT : 180);

    const onMove = (ev) => {
      const dx = (ev.clientX - sx) / state.zoom;
      const dy = (ev.clientY - sy) / state.zoom;
      const snap = state.snapEnabled && !ev.altKey;
      const prevW = scopeAcorn.width;
      const prevH = scopeAcorn.height;
      if (!isPage && dir.includes("e")) {
        scopeAcorn.width = snapValue(ow + dx, snap, false, 80);
      }
      if (dir.includes("s")) {
        const minH = isPage ? 240 : 40;
        scopeAcorn.height = snapValue(oh + dy, snap, false, minH);
      }
      if (!isPage) {
        reflowContainerChildren(scopeAcorn, prevW, prevH);
      }
      const c = document.getElementById("canvas");
      const f = document.getElementById("browser-frame");
      const cw = isPage ? VIEWPORTS[state.currentViewport].width : scopeAcorn.width;
      const bezelW = isPage ? VIEWPORTS[state.currentViewport].bezelPad : 0;
      f.style.width = (cw + (state.rulerEnabled ? 20 : 0) + bezelW) + "px";
      c.style.width = cw + "px";
      c.style.height = scopeAcorn.height + "px";
      renderRulers(studio, null, cw, scopeAcorn.height);
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      studio.syncAllActiveComponents();
      studio.recordHistory(`Resized ${scopeAcorn.name}`);
      onRender();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
}

const BEHAVIORAL_OVERFLOW_ROLES = new Set([
  "carousel",
  "tabs",
  "accordion",
  "pricing",
  "testimonials",
  "beforeafter"
]);

export function isBehavioralOverflowScope(scopeAcorn) {
  if (!scopeAcorn || scopeAcorn.type !== "group" || isLeafAcorn(scopeAcorn)) return false;
  return (
    BEHAVIORAL_OVERFLOW_ROLES.has(scopeAcorn.widgetRole) ||
    scopeAcorn.overflow === "auto" ||
    scopeAcorn.overflow === "hidden"
  );
}

/**
 * Recursively render nested children of a Container ACORN inside its canvas box,
 * including specialized active-item previews for carousel and tabs widgets.
 */
export function renderContainerInnerChildren(innerWrap, layer, renderCtx = {}) {
  innerWrap.innerHTML = "";
  if (layer.widgetRole === "nav") {
    applyHtmlNodeVisual(innerWrap, { ...layer, type: "nav", menuId: layer.menuId }, renderCtx);
    return;
  }
  const visKids = (layer.children || [])
    .filter(c => c.visible !== false)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  const subGroups = visKids.filter(c => c.type === "group" && !isLeafAcorn(c));

  if (layer.widgetRole === "carousel" && subGroups.length > 0) {
    const activeIdx = Math.max(0, Math.min(subGroups.length - 1, Number(layer._previewIdx) || 0));
    const activeSlide = subGroups[activeIdx];
    const stage = document.createElement("div");
    stage.className = "oak-canvas-carousel-stage";
    stage.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit;";

    const slideBox = document.createElement("div");
    slideBox.className = "oak-canvas-subgroup oak-canvas-slide-active";
    slideBox.style.cssText = `position:absolute;inset:8px;border-radius:${activeSlide.radius ?? 8}px;background:${activeSlide.fill || "#18181b"};opacity:${activeSlide.opacity ?? 1};overflow:hidden;pointer-events:none;`;
    if (activeSlide.borderWidth && Number(activeSlide.borderWidth) > 0) {
      slideBox.style.border = `${activeSlide.borderWidth}px solid ${activeSlide.borderColor || "#3f3f46"}`;
    }
    renderContainerInnerChildren(slideBox, activeSlide, renderCtx);
    stage.appendChild(slideBox);

    const prevArrow = document.createElement("span");
    prevArrow.className = "oak-canvas-car-arrow prev";
    prevArrow.textContent = "‹";
    const nextArrow = document.createElement("span");
    nextArrow.className = "oak-canvas-car-arrow next";
    nextArrow.textContent = "›";
    const dots = document.createElement("div");
    dots.className = "oak-canvas-car-dots";
    subGroups.forEach((_, idx) => {
      const d = document.createElement("span");
      d.className = `oak-canvas-car-dot${idx === activeIdx ? " is-active" : ""}`;
      dots.appendChild(d);
    });
    stage.append(prevArrow, nextArrow, dots);
    innerWrap.appendChild(stage);
    return;
  }

  if (layer.widgetRole === "tabs" && subGroups.length > 0) {
    const activeIdx = Math.max(0, Math.min(subGroups.length - 1, Number(layer._previewIdx) || 0));
    const wrap = document.createElement("div");
    wrap.className = "oak-canvas-tabs";
    wrap.style.cssText = "display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;pointer-events:none;";

    const bar = document.createElement("div");
    bar.className = "oak-canvas-tabbar";
    subGroups.forEach((tg, idx) => {
      const tKids = (tg.children || []).filter(k => k.visible !== false);
      const tNode = tKids.find(k => ["heading", "button"].includes((getLeafHtmlChild(k) || k).type)) || tKids[0];
      const lbl = tNode ? ((getLeafHtmlChild(tNode) || tNode).text || tg.name) : tg.name;
      const pill = document.createElement("span");
      pill.className = `oak-canvas-tabbtn${idx === activeIdx ? " is-active" : ""}`;
      pill.textContent = lbl || `Tab ${idx + 1}`;
      bar.appendChild(pill);
    });
    wrap.appendChild(bar);

    const activeTab = subGroups[activeIdx];
    const panel = document.createElement("div");
    panel.className = "oak-canvas-tabpanel";
    const tabKids = (activeTab.children || []).filter(k => k.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const titleIdx = tabKids.findIndex(k => ["heading", "button"].includes((getLeafHtmlChild(k) || k).type));
    const bodyKids = titleIdx >= 0 && tabKids.length > 1 ? tabKids.filter((_, ki) => ki !== titleIdx) : tabKids;
    bodyKids.forEach(k => {
      const kEl = document.createElement("div");
      kEl.style.cssText = `position:relative;width:100%;min-height:${Math.max(24, k.height || 32)}px;opacity:${k.opacity ?? 1};overflow:${k.overflow || "hidden"};`;
      const kLeaf = getLeafHtmlChild(k);
      if (kLeaf) applyHtmlNodeVisual(kEl, kLeaf, renderCtx);
      else if (k.type === "group") renderContainerInnerChildren(kEl, k, renderCtx);
      else applyHtmlNodeVisual(kEl, k, renderCtx);
      panel.appendChild(kEl);
    });
    wrap.appendChild(panel);
    innerWrap.appendChild(wrap);
    return;
  }

  visKids.forEach(c => {
    const cEl = document.createElement("div");
    cEl.style.cssText = `position:absolute;left:${c.x || 0}px;top:${c.y || 0}px;width:${c.width || 160}px;height:${c.height || 32}px;opacity:${c.opacity ?? 1};transform:rotate(${c.rotation || 0}deg);overflow:${c.overflow || "hidden"};pointer-events:none;`;
    const cLeaf = getLeafHtmlChild(c);
    if (cLeaf) {
      applyHtmlNodeVisual(cEl, cLeaf, renderCtx);
    } else if (c.type === "group") {
      cEl.className = "oak-canvas-subgroup";
      cEl.style.borderRadius = (c.radius ?? 8) + "px";
      cEl.style.background = c.fill || "rgba(59,130,246,0.04)";
      if (c.borderWidth && Number(c.borderWidth) > 0) {
        cEl.style.border = `${c.borderWidth}px solid ${c.borderColor || "#e2e8f0"}`;
      } else {
        cEl.style.border = "1px dashed rgba(59,130,246,0.45)";
      }
      if (c.backgroundImage) {
        cEl.style.backgroundImage = `url('${c.backgroundImage}')`;
        cEl.style.backgroundSize = c.backgroundSize || "cover";
        cEl.style.backgroundPosition = c.backgroundPosition || "50% 50%";
        cEl.style.backgroundRepeat = "no-repeat";
      }
      if (Array.isArray(c.children) && c.children.length > 0) {
        const subWrap = document.createElement("div");
        subWrap.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit;pointer-events:none;";
        renderContainerInnerChildren(subWrap, c, renderCtx);
        cEl.appendChild(subWrap);
      } else {
        cEl.innerHTML = `<span class="acorn-group-badge">${escapeHtml(c.name)}</span>`;
      }
    } else {
      applyHtmlNodeVisual(cEl, c, renderCtx);
    }
    innerWrap.appendChild(cEl);
  });
}

export function renderCanvasStage(studio, onRender) {
  const { state } = studio;
  renderFocusHud(studio, onRender);

  const sm = document.getElementById("sitemap-view");
  const tmStack = document.getElementById("tm-stack");
  if (!sm || !tmStack) return;

  if (state.focusStack.length === 0) {
    sm.classList.add("open");
    tmStack.style.display = "none";
    renderSiteMap(studio, onRender);
    return;
  }

  sm.classList.remove("open");
  tmStack.style.display = "flex";

  const canvas = document.getElementById("canvas");
  const frame = document.getElementById("browser-frame");
  const cont = document.getElementById("canvas-container");
  const vp = VIEWPORTS[state.currentViewport];
  const scopeAcorn = studio.getCurrentScopeAcorn();
  const { width: canvasW, height: canvasH, isFocusedChild } = studio.getActiveCanvasDimensions();

  frame.classList.remove("device-iphone", "device-ipad", "device-macbook", "device-imac");
  if (!isFocusedChild) frame.classList.add("device-" + vp.device);

  const bezelW = isFocusedChild ? 0 : vp.bezelPad;
  const totalFrameW = canvasW + (state.rulerEnabled ? 20 : 0) + bezelW;
  frame.style.width = totalFrameW + "px";
  canvas.style.width = canvasW + "px";
  canvas.style.height = canvasH + "px";

  const expBtn = document.getElementById("btn-expand-page");
  if (expBtn) {
    expBtn.style.display = isFocusedChild ? "none" : "block";
    expBtn.style.width = totalFrameW + "px";
    expBtn.textContent = state.pageExpandMode === "scroll" ? "Expand" : "Collapse";
    expBtn.classList.toggle("active", state.pageExpandMode === "expanded");
  }

  if (!isFocusedChild && state.pageExpandMode === "scroll") {
    cont.classList.add("scroll-mode");
    cont.classList.remove("expanded-mode");
    cont.style.maxHeight = vp.screenHeight + "px";
  } else {
    cont.classList.remove("scroll-mode");
    cont.classList.add("expanded-mode");
    cont.style.maxHeight = "none";
  }

  canvas.classList.toggle("grid-on", state.showGrid);
  canvas.innerHTML = "";
  latestStageRender = onRender;
  canvas.oncontextmenu = (e) => {
    if (e.target.closest(".canvas-layer") || e.target.closest(".user-guide")) return;
    e.preventDefault();
    showViewContextMenu(studio, e.clientX, e.clientY, onRender);
  };

  // Apply PAGE background & typography defaults onto canvas stage
  const pg = studio.getCurrentPageAcorn();
  if (!isFocusedChild && pg) {
    const bg = pg.background || {};
    const typ = pg.typography || {};
    canvas.style.backgroundColor = bg.color || "#ffffff";
    const bgLayers = [];
    if (bg.overlayOpacity && Number(bg.overlayOpacity) > 0) {
      const ovCol = bg.overlayColor || "#000000";
      const op = Math.min(1, Math.max(0, Number(bg.overlayOpacity)));
      const r = parseInt(ovCol.slice(1, 3) || "0", 16);
      const g = parseInt(ovCol.slice(3, 5) || "0", 16);
      const b = parseInt(ovCol.slice(5, 7) || "0", 16);
      bgLayers.push(`linear-gradient(rgba(${r},${g},${b},${op}), rgba(${r},${g},${b},${op}))`);
    }
    if (bg.gradientEnabled) {
      bgLayers.push(`linear-gradient(${bg.gradientDir || "135deg"}, ${bg.gradientStart || "#f8fafc"}, ${bg.gradientEnd || "#e0e7ff"})`);
    }
    if (bg.image) {
      bgLayers.push(`url('${bg.image}')`);
    }
    if (!state.showGrid) {
      canvas.style.backgroundImage = bgLayers.join(", ") || "none";
      canvas.style.backgroundSize = bg.image ? (bg.size || "cover") : "";
      canvas.style.backgroundPosition = bg.position || "50% 50%";
      canvas.style.backgroundRepeat = bg.repeat || "no-repeat";
    } else {
      canvas.style.backgroundImage = bgLayers.length ? `radial-gradient(#cbd5e1 1px, transparent 1px), ${bgLayers.join(", ")}` : "";
      canvas.style.backgroundSize = bgLayers.length ? `16px 16px, ${bg.size || "cover"}` : "";
      canvas.style.backgroundPosition = bgLayers.length ? `0 0, ${bg.position || "50% 50%"}` : "";
      canvas.style.backgroundRepeat = bgLayers.length ? `repeat, ${bg.repeat || "no-repeat"}` : "";
    }
    canvas.style.fontFamily = typ.fontFamily || "";
    canvas.style.color = typ.color || "#18181b";
  } else {
    canvas.style.backgroundColor = "";
    canvas.style.backgroundImage = "";
    canvas.style.backgroundSize = "";
    canvas.style.backgroundPosition = "";
    canvas.style.backgroundRepeat = "";
    canvas.style.fontFamily = "";
    canvas.style.color = "";
  }

  const scopeItems = [...studio.getLayers()]
    .filter(l => l.visible !== false)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  const overflowItems = [];
  const infoOverflowMode = isFocusedChild && isBehavioralOverflowScope(scopeAcorn);

  scopeItems.forEach(layer => {
    const el = document.createElement("div");
    el.className = "canvas-layer";
    const leafChild = getLeafHtmlChild(layer);
    if (leafChild) syncLeafChildSize(layer);

    if (layer.type === "group" && !leafChild) {
      el.classList.add("acorn-group-box");
      el.style.overflow = "visible";
      el.style.padding = "0";
      const gw = layer.width || 320;
      const gh = layer.height || 180;
      const hasClippedChildren = (layer.children || []).some(
        c => c.visible !== false && ((c.x || 0) < 0 || (c.y || 0) < 0 || ((c.x || 0) + (c.width || 0)) > gw || ((c.y || 0) + (c.height || 0)) > gh)
      );
      if (hasClippedChildren) el.classList.add(isBehavioralOverflowScope(layer) ? "has-clipped-info" : "has-clipped");
      const innerWrap = document.createElement("div");
      innerWrap.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit;pointer-events:none;";
      renderContainerInnerChildren(innerWrap, layer, {
        navigation: state.navigation,
        viewport: state.currentViewport
      });
      el.appendChild(innerWrap);
      if (layer.fill) el.style.backgroundColor = layer.fill;
      const cBgLayers = [];
      if (layer.gradientEnabled) {
        cBgLayers.push(`linear-gradient(${layer.gradientDir || "135deg"}, ${layer.gradientStart || "#2563eb"}, ${layer.gradientEnd || "#8b5cf6"})`);
      }
      if (layer.backgroundImage) {
        cBgLayers.push(`url('${layer.backgroundImage}')`);
        el.style.backgroundSize = layer.backgroundSize || "cover";
        el.style.backgroundPosition = layer.backgroundPosition || "50% 50%";
        el.style.backgroundRepeat = "no-repeat";
      }
      if (cBgLayers.length) el.style.backgroundImage = cBgLayers.join(", ");
      if (layer.backdropBlur && Number(layer.backdropBlur) > 0) {
        const bf = `blur(${Number(layer.backdropBlur)}px)`;
        el.style.backdropFilter = bf;
        el.style.webkitBackdropFilter = bf;
      }
      const cf = [];
      if (layer.filterBlur && Number(layer.filterBlur) > 0) cf.push(`blur(${Number(layer.filterBlur)}px)`);
      if (layer.filterGrayscale && Number(layer.filterGrayscale) > 0) cf.push(`grayscale(${Number(layer.filterGrayscale)}%)`);
      if (cf.length) el.style.filter = cf.join(" ");
      if (layer.aspectRatio && layer.aspectRatio !== "auto") el.style.aspectRatio = layer.aspectRatio;
      if (layer.radius !== undefined) el.style.borderRadius = layer.radius + "px";
      if (layer.borderWidth && Number(layer.borderWidth) > 0) {
        el.style.border = `${layer.borderWidth}px solid ${layer.borderColor || "#3b82f6"}`;
      }
      if (layer.overflow) el.style.overflow = layer.overflow;
      const badge = document.createElement("span");
      badge.className = "acorn-group-badge";
      const modeTag = layer.layout?.mode && layer.layout.mode !== "freeform" ? ` · ${layer.layout.mode}` : "";
      const clipTag = hasClippedChildren
        ? (isBehavioralOverflowScope(layer) ? " · ℹ off-bounds" : " · ⚠ clipped")
        : "";
      badge.textContent = `${layer.name}${modeTag}${layer.syncId ? " · Sync" : ""}${clipTag}`;
      el.appendChild(badge);
    }

    const isSel = state.selectedIds.includes(layer.id);
    if (isSel) el.classList.add("selected");

    const dx = layer.x || 0;
    const dy = layer.y || 0;
    const dw = layer.width || 120;
    const dh = layer.height || 32;
    const isOutOfBounds = dx < 0 || dy < 0 || (dx + dw) > canvasW || (dy + dh) > canvasH;
    if (isOutOfBounds) {
      overflowItems.push({ x: dx, y: dy, width: dw, height: dh });
      el.classList.add("acorn-overflow-item");
      if (infoOverflowMode) el.classList.add("acorn-overflow-info");
    }

    el.style.left = dx + "px";
    el.style.top = dy + "px";
    el.style.width = dw + "px";
    el.style.height = dh + "px";
    el.style.zIndex = layer.zIndex || 1;
    el.style.opacity = isOutOfBounds ? Math.min(layer.opacity ?? 1, 0.78) : (layer.opacity ?? 1);
    el.style.transform = `rotate(${layer.rotation || 0}deg)`;

    const renderCtx = { navigation: state.navigation, viewport: state.currentViewport };
    if (leafChild) applyHtmlNodeVisual(el, leafChild, renderCtx);
    else if (layer.type !== "group") applyHtmlNodeVisual(el, layer, renderCtx);

    el.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const t = leafChild || layer;
      const canInline = EDITABLE_TEXT_TYPES.has(t.type);
      showAcornContextMenu(studio, layer, e.clientX, e.clientY, onRender, {
        onEditText: canInline ? () => startInlineEdit(studio, el, layer, onRender) : null,
        onFocus: layer.type === "group" && !leafChild ? () => focusSelectedAcorn(studio, onRender) : null
      });
    };

    if (!layer.locked && state.activeTool === "select") {
      makeInteractive(studio, el, layer, onRender);
      if (isSel && state.selectedIds.length === 1) {
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(dir => {
          const rh = document.createElement("div");
          rh.className = `resize-handle rh-${dir}`;
          makeResizable(studio, rh, el, layer, dir, onRender);
          el.appendChild(rh);
        });
        const stem = document.createElement("div");
        stem.className = "rotate-stem";
        el.appendChild(stem);
        const rot = document.createElement("div");
        rot.className = "rotate-handle";
        makeRotatable(studio, rot, el, layer, onRender);
        el.appendChild(rot);
      }
    }

    canvas.appendChild(el);
  });

  const alertBadge = document.getElementById("overflow-alert-badge");
  if (overflowItems.length > 0) {
    const minX = Math.min(0, ...overflowItems.map(i => i.x));
    const minY = Math.min(0, ...overflowItems.map(i => i.y));
    const maxX = Math.max(canvasW, ...overflowItems.map(i => i.x + i.width));
    const maxY = Math.max(canvasH, ...overflowItems.map(i => i.y + i.height));
    const bound = document.createElement("div");
    bound.className = `acorn-overflow-boundary${infoOverflowMode ? " is-info" : ""}`;
    bound.style.left = (minX - 4) + "px";
    bound.style.top = (minY - 4) + "px";
    bound.style.width = (maxX - minX + 8) + "px";
    bound.style.height = (maxY - minY + 8) + "px";
    bound.innerHTML = infoOverflowMode
      ? `<span class="acorn-overflow-label">&#8505; ${overflowItems.length} off-bounds (renders in widget)</span>`
      : `<span class="acorn-overflow-label">&#9888; ${overflowItems.length} Acorn${overflowItems.length > 1 ? "s" : ""} outside view</span>`;
    canvas.appendChild(bound);
    if (alertBadge) {
      alertBadge.style.display = "inline-flex";
      alertBadge.classList.toggle("is-info", infoOverflowMode);
      alertBadge.textContent = infoOverflowMode
        ? `ℹ ${overflowItems.length} off-bounds (renders in widget)`
        : `⚠ ${overflowItems.length} outside view`;
      alertBadge.title = infoOverflowMode
        ? "Acorns outside the container box still render inside this widget"
        : "Some Acorns extend outside the viewing area";
    }
  } else if (alertBadge) {
    alertBadge.style.display = "none";
    alertBadge.classList.remove("is-info");
  }

  if (isFocusedChild && scopeAcorn) {
    ["e", "s", "se"].forEach(dir => {
      const rh = document.createElement("div");
      rh.className = `resize-handle rh-${dir}`;
      rh.style.zIndex = "9995";
      rh.title = "Resize Container Acorn";
      makeScopeResizable(studio, rh, scopeAcorn, dir, onRender);
      canvas.appendChild(rh);
    });
  } else if (scopeAcorn && scopeAcorn.type === "view") {
    const rh = document.createElement("div");
    rh.className = "resize-handle rh-s";
    rh.style.zIndex = "9995";
    rh.style.width = "28px";
    rh.style.marginLeft = "-10px";
    rh.title = "Resize Page Acorn vertically";
    makeScopeResizable(studio, rh, scopeAcorn, "s", onRender);
    canvas.appendChild(rh);
  }

  renderUserGuides(studio, canvas);
  const activeLayer = state.selectedIds.length === 1 ? studio.findLayerById(state.selectedIds[0]) : null;
  renderRulers(studio, activeLayer, canvasW, canvasH);
}

import { VIEWPORTS, VP_ORDER, buildTableData, getButtonVariantOverrides } from "./core/constants.js";
import { parseOakProject, serializeOakProject } from "./core/oakFile.js";
import { createDefaultOakProject } from "./core/schema.js";
import { createStudioState, snapValue } from "./core/state.js";
import {
  createDebouncedAutoSaver,
  loadProjectFromIndexedDB,
  saveProjectToIndexedDB
} from "./storage/indexedDbStore.js";
import { buildPreviewTabHtml } from "./compiler/previewBuilder.js";
import { renderCanvasStage, focusSelectedAcorn, goBackSchema } from "./ui/canvasStage.js";
import { initColorPalette } from "./ui/colorPalette.js";
import { renderContextBar } from "./ui/contextBar.js";
import { renderInspector } from "./ui/inspector.js";
import { renderLeftPanel, renderComponentList } from "./ui/leftPanel.js";
import { renderNavigationPanel } from "./ui/navigationPanel.js";
import {
  closeExportModal,
  closeResponsiveMapModal,
  closeShortcutsModal,
  closeSyncConfirmModal,
  openExportModal,
  openResponsiveMapModal,
  openShortcutsModal,
  openSyncConfirmModal
} from "./ui/modals.js";

const autosaveBadge = document.getElementById("autosave-badge");
const autoSaver = createDebouncedAutoSaver(
  (proj) => saveProjectToIndexedDB(proj),
  400,
  (status) => {
    if (!autosaveBadge) return;
    if (status === "pending" || status === "saving") autosaveBadge.textContent = "Saving...";
    else if (status === "saved") autosaveBadge.textContent = "Saved locally";
    else if (status === "error") autosaveBadge.textContent = "Save unavailable";
  }
);

const studio = createStudioState(createDefaultOakProject(), () => {
  autoSaver.schedule(studio.state.project);
});

let activeSwatchTarget = "fg";

function applyViewTransform() {
  const stack = document.getElementById("tm-stack");
  const readout = document.getElementById("zoom-readout");
  if (stack) stack.style.transform = `translate(${studio.state.panX}px, ${studio.state.panY}px) scale(${studio.state.zoom})`;
  if (readout) readout.textContent = Math.round(studio.state.zoom * 100) + "%";
}

function setZoom(z) {
  studio.state.zoom = Math.min(2, Math.max(0.35, Math.round(z * 100) / 100));
  applyViewTransform();
}

function fitViewport() {
  const stage = document.getElementById("tm-stage");
  const targetW = VIEWPORTS[studio.state.currentViewport].width + 120;
  studio.state.zoom = Math.min(1, Math.max(0.35, Math.floor(((stage.clientWidth - 40) / targetW) * 100) / 100));
  studio.state.panX = 0;
  studio.state.panY = 0;
  applyViewTransform();
}

function resetView() {
  studio.state.zoom = 1;
  studio.state.panX = 0;
  studio.state.panY = 0;
  applyViewTransform();
}

function setTool(t) {
  studio.state.activeTool = t;
  ["select", "pan", "add-acorn"].forEach(k => {
    const el = document.getElementById("tool-" + k);
    if (el) el.classList.toggle("active", k === t);
  });
  const stage = document.getElementById("tm-stage");
  if (stage) {
    stage.classList.toggle("pan-mode", t === "pan");
    stage.classList.toggle("brush-mode", t === "add-acorn");
  }
  const groupBtn = document.getElementById("btn-panel-group");
  if (groupBtn) {
    const canGroup = studio.state.selectedIds.length >= 2;
    groupBtn.disabled = !canGroup;
    groupBtn.title = canGroup ? "Group selected Acorns" : "Select 2 or more Acorns to group";
  }
  renderContextBar(studio, renderAll);
}

function setViewport(vp, dir = 0) {
  const { state } = studio;
  const prevIdx = VP_ORDER.indexOf(state.currentViewport);
  const nextIdx = VP_ORDER.indexOf(vp);
  const animDir = dir !== 0 ? dir : (nextIdx >= prevIdx ? 1 : -1);
  state.currentViewport = vp;
  VP_ORDER.forEach(k => document.getElementById("pill-" + k)?.classList.toggle("active", k === vp));
  const frame = document.getElementById("browser-frame");
  if (frame) {
    frame.classList.remove("tm-cycle-up", "tm-cycle-down");
    void frame.offsetWidth;
    frame.classList.add(animDir >= 0 ? "tm-cycle-up" : "tm-cycle-down");
  }
  studio.notify("viewport");
  renderAll();
}

function setLeftTab(tab) {
  studio.state.leftTab = tab;
  ["layers", "components", "history"].forEach(k => {
    document.getElementById("tab-" + k)?.classList.toggle("active", k === tab);
    const pane = document.getElementById("pane-" + k);
    if (pane) pane.style.display = k === tab ? "block" : "none";
  });
  if (tab === "components") renderComponentList(studio, renderAll);
}

function setRightTab(tab) {
  studio.state.rightTab = tab;
  document.getElementById("rtab-properties")?.classList.toggle("active", tab === "properties");
  document.getElementById("rtab-navigation")?.classList.toggle("active", tab === "navigation");
  const insp = document.getElementById("inspector");
  const navPane = document.getElementById("pane-navigation");
  if (insp) insp.style.display = tab === "properties" ? "block" : "none";
  if (navPane) navPane.style.display = tab === "navigation" ? "block" : "none";
}

function closeFlyouts() {
  document.querySelectorAll(".flyout").forEach(f => f.classList.remove("open"));
  const m = document.getElementById("sync-menu");
  if (m) m.style.display = "none";
}

function renderAll(opts = {}) {
  studio.syncAllActiveComponents();
  const docBadge = document.getElementById("doc-name-badge");
  if (docBadge) docBadge.textContent = studio.state.project.name || "Untitled.oak";
  VP_ORDER.forEach(k => document.getElementById("pill-" + k)?.classList.toggle("active", k === studio.state.currentViewport));
  document.getElementById("btn-grid")?.classList.toggle("active", studio.state.showGrid);
  document.getElementById("btn-snap")?.classList.toggle("active", studio.state.snapEnabled);
  document.getElementById("btn-ruler")?.classList.toggle("active", studio.state.rulerEnabled);
  setLeftTab(studio.state.leftTab);
  setRightTab(studio.state.rightTab);
  const groupBtn = document.getElementById("btn-panel-group");
  if (groupBtn) {
    const canGroup = studio.state.selectedIds.length >= 2;
    groupBtn.disabled = !canGroup;
    groupBtn.title = canGroup ? "Group selected Acorns" : "Select 2 or more Acorns to group";
  }
  renderContextBar(studio, renderAll);
  if (!opts.skipLeft) renderLeftPanel(studio, renderAll);
  renderCanvasStage(studio, renderAll);
  if (!opts.skipInspector) {
    const activeLayer = studio.state.selectedIds.length === 1 ? studio.findLayerById(studio.state.selectedIds[0]) : null;
    renderInspector(studio, studio.state.focusStack.length === 0 ? null : activeLayer, renderAll);
  }
  if (!opts.skipNavigation) {
    renderNavigationPanel(studio, renderAll);
  }
  applyViewTransform();
}

function startAddElementOrAcorn(elType = null, overrides = null) {
  if (studio.state.focusStack.length === 0) {
    const name = prompt("Name for your new Page Acorn (e.g., About):", "About");
    if (name && name.trim()) {
      studio.createPageAcorn(name);
      renderAll();
    }
    return;
  }
  studio.state.pendingElementType = elType;
  studio.state.pendingElementOverrides = overrides;
  if (!elType && studio.state.activeTool === "add-acorn") setTool("select");
  else setTool("add-acorn");
}

function setupStageInteractions() {
  const stage = document.getElementById("tm-stage");
  const canvas = document.getElementById("canvas");

  stage.addEventListener("mousedown", (e) => {
    if (studio.state.activeTool === "pan") {
      stage.classList.add("panning");
      const sx = e.clientX;
      const sy = e.clientY;
      const ox = studio.state.panX;
      const oy = studio.state.panY;
      const onMove = (ev) => {
        studio.state.panX = ox + (ev.clientX - sx);
        studio.state.panY = oy + (ev.clientY - sy);
        applyViewTransform();
      };
      const onUp = () => {
        stage.classList.remove("panning");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      return;
    }

    if (
      studio.state.activeTool === "select" &&
      !e.target.closest(".canvas-layer") &&
      !e.target.closest(".resize-handle") &&
      !e.target.closest(".rotate-handle") &&
      !e.target.closest(".expand-mockup-btn") &&
      studio.state.selectedIds.length > 0
    ) {
      studio.state.selectedIds = [];
      renderAll();
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    if (studio.state.activeTool !== "add-acorn") return;
    const rect = canvas.getBoundingClientRect();
    const sx = (e.clientX - rect.left) / studio.state.zoom;
    const sy = (e.clientY - rect.top) / studio.state.zoom;
    const preview = document.createElement("div");
    preview.style.cssText = `position:absolute;left:${sx}px;top:${sy}px;width:2px;height:2px;border:2px dashed #3b82f6;background:rgba(59,130,246,0.12);border-radius:8px;pointer-events:none;z-index:9999;`;
    canvas.appendChild(preview);
    let curX = sx;
    let curY = sy;

    const onMove = (ev) => {
      curX = (ev.clientX - rect.left) / studio.state.zoom;
      curY = (ev.clientY - rect.top) / studio.state.zoom;
      preview.style.left = Math.max(0, Math.min(sx, curX)) + "px";
      preview.style.top = Math.max(0, Math.min(sy, curY)) + "px";
      preview.style.width = Math.max(2, Math.abs(curX - sx)) + "px";
      preview.style.height = Math.max(2, Math.abs(curY - sy)) + "px";
    };

    const onUp = (ev) => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      preview.remove();
      const dx = Math.abs(curX - sx);
      const dy = Math.abs(curY - sy);
      const isClick = dx < 10 && dy < 10;
      const snap = studio.state.snapEnabled;
      const x = snapValue(Math.min(sx, curX), snap, ev.altKey, 0);
      const y = snapValue(Math.min(sy, curY), snap, ev.altKey, 0);
      const w = isClick ? 240 : snapValue(dx, snap, ev.altKey, 32);
      const h = isClick ? 140 : snapValue(dy, snap, ev.altKey, 24);

      if (studio.state.pendingElementType) {
        studio.addHtmlElementAcorn(studio.state.pendingElementType, { x, y, width: w, height: h, isClick });
      } else {
        studio.addBlankContainerAcorn(x, y, w, h);
      }
      setTool("select");
      renderAll();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  stage.addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(studio.state.zoom + (e.deltaY < 0 ? 0.08 : -0.08));
    } else if (studio.state.activeTool === "pan") {
      e.preventDefault();
      studio.state.panX -= e.deltaX * 0.6;
      studio.state.panY -= e.deltaY * 0.6;
      applyViewTransform();
    }
  }, { passive: false });
}

function wireControls() {
  window.addEventListener("click", closeFlyouts);

  // Viewport pills & cycle arrows
  document.querySelectorAll("[data-vp]").forEach(btn => {
    btn.onclick = () => setViewport(btn.dataset.vp);
  });
  document.getElementById("btn-cycle-up").onclick = () => {
    const idx = VP_ORDER.indexOf(studio.state.currentViewport);
    setViewport(VP_ORDER[(idx + 1) % VP_ORDER.length], 1);
  };
  document.getElementById("btn-cycle-down").onclick = () => {
    const idx = VP_ORDER.indexOf(studio.state.currentViewport);
    setViewport(VP_ORDER[(idx - 1 + VP_ORDER.length) % VP_ORDER.length], -1);
  };

  // Sync buttons (with confirmation modal)
  document.getElementById("btn-sync-normal").onclick = () => {
    openSyncConfirmModal(studio, "normal", renderAll);
  };
  document.getElementById("btn-sync-menu-toggle").onclick = (e) => {
    e.stopPropagation();
    const m = document.getElementById("sync-menu");
    m.style.display = m.style.display === "block" ? "none" : "block";
  };
  document.getElementById("btn-sync-current").onclick = () => {
    closeFlyouts();
    openSyncConfirmModal(studio, studio.state.currentViewport, renderAll);
  };
  document.getElementById("btn-sync-cancel").onclick = closeSyncConfirmModal;
  document.getElementById("sync-confirm-modal").onclick = (e) => {
    if (e.target.id === "sync-confirm-modal") closeSyncConfirmModal();
  };

  // Grid / Snap / Ruler / Modals
  document.getElementById("btn-grid").onclick = () => {
    studio.state.showGrid = !studio.state.showGrid;
    studio.notify("grid");
    renderAll();
  };
  document.getElementById("btn-snap").onclick = () => {
    studio.state.snapEnabled = !studio.state.snapEnabled;
    studio.notify("snap");
    renderAll();
  };
  document.getElementById("btn-ruler").onclick = () => {
    studio.state.rulerEnabled = !studio.state.rulerEnabled;
    studio.notify("ruler");
    renderAll();
  };
  document.getElementById("btn-responsive-map").onclick = () => openResponsiveMapModal(studio);
  document.getElementById("btn-close-map").onclick = closeResponsiveMapModal;
  document.getElementById("map-modal").onclick = (e) => { if (e.target.id === "map-modal") closeResponsiveMapModal(); };

  document.getElementById("btn-open-export").onclick = () => openExportModal(studio);
  document.getElementById("btn-close-export").onclick = closeExportModal;
  document.getElementById("export-modal").onclick = (e) => { if (e.target.id === "export-modal") closeExportModal(); };
  document.getElementById("btn-shortcuts").onclick = openShortcutsModal;
  document.getElementById("btn-close-shortcuts").onclick = closeShortcutsModal;
  document.getElementById("shortcuts-modal").onclick = (e) => { if (e.target.id === "shortcuts-modal") closeShortcutsModal(); };

  // .oak JSON Import / Export
  document.getElementById("btn-export-oak").onclick = () => {
    const json = serializeOakProject(studio.state.project);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = studio.state.project.name.endsWith(".oak") ? studio.state.project.name : `${studio.state.project.name}.oak`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  document.getElementById("btn-import-oak").onclick = () => document.getElementById("oak-file-input").click();
  document.getElementById("oak-file-input").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = parseOakProject(text);
      loaded.name = file.name || loaded.name;
      studio.loadProject(loaded);
      await autoSaver.flush(studio.state.project);
      renderAll();
    } catch (err) {
      alert("Could not import .oak file: " + err.message);
    } finally {
      e.target.value = "";
    }
  };

  // Left dock tools & flyouts
  document.getElementById("tool-select").onclick = () => setTool("select");
  document.getElementById("tool-pan").onclick = () => setTool("pan");

  document.querySelectorAll("[data-flyout]").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const target = document.getElementById(btn.dataset.flyout);
      const wasOpen = target.classList.contains("open");
      closeFlyouts();
      if (!wasOpen) target.classList.add("open");
    };
  });

  document.querySelectorAll("[data-add-el]").forEach(btn => {
    btn.onclick = () => {
      closeFlyouts();
      const overrides = btn.dataset.btnVariant
        ? getButtonVariantOverrides(btn.dataset.btnVariant, studio.state.fgColor)
        : null;
      startAddElementOrAcorn(btn.dataset.addEl, overrides);
    };
  });

  document.querySelectorAll("[data-insert-section]").forEach(btn => {
    btn.onclick = () => {
      closeFlyouts();
      if (studio.state.focusStack.length === 0) {
        alert("Open a Page Acorn first to insert a section.");
        return;
      }
      studio.insertSectionSnippet(btn.dataset.insertSection);
      renderAll();
    };
  });

  // Table Grid Picker (8x8 hover & drag-to-insert) + Table Theme
  const tblGridEl = document.getElementById("tbl-grid-cells");
  const tblLabelEl = document.getElementById("tbl-grid-label");
  const tblThemeEl = document.getElementById("tbl-picker-theme");
  const tblFly = document.getElementById("fly-table");
  if (tblFly) tblFly.onclick = (e) => e.stopPropagation();
  if (tblGridEl && tblLabelEl) {
    let hoverR = 2;
    let hoverC = 3;
    let isDraggingGrid = false;
    const cells = [];

    const highlightCells = (r, c) => {
      hoverR = r;
      hoverC = c;
      tblLabelEl.textContent = `${r} × ${c} Table`;
      cells.forEach(cell => {
        const cr = Number(cell.dataset.r);
        const cc = Number(cell.dataset.c);
        cell.classList.toggle("active", cr <= r && cc <= c);
      });
    };

    const insertPickedTable = () => {
      closeFlyouts();
      if (studio.state.focusStack.length === 0) {
        alert("Open a Page Acorn first to insert a Table.");
        return;
      }
      const data = buildTableData(hoverR, hoverC);
      const tableTheme = tblThemeEl?.value || "minimal";
      studio.addHtmlElementAcorn("table", {
        x: 96,
        y: 160,
        width: data.width,
        height: data.height,
        isClick: false,
        overrides: {
          name: `${hoverR}x${hoverC} Table`,
          columns: data.columns,
          rows: data.rows,
          tableTheme
        }
      });
      renderAll();
    };

    for (let r = 1; r <= 8; r++) {
      for (let c = 1; c <= 8; c++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tbl-cell";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.title = `${r} × ${c} Table`;
        btn.onmouseenter = () => highlightCells(r, c);
        btn.onmousedown = (e) => {
          e.preventDefault();
          isDraggingGrid = true;
          highlightCells(r, c);
        };
        btn.onmouseup = () => {
          if (isDraggingGrid) {
            isDraggingGrid = false;
            highlightCells(r, c);
            insertPickedTable();
          }
        };
        cells.push(btn);
        tblGridEl.appendChild(btn);
      }
    }
    window.addEventListener("mouseup", () => { isDraggingGrid = false; });
    highlightCells(2, 3);
  }

  document.querySelectorAll("[data-add-nav]").forEach(btn => {
    btn.onclick = () => {
      closeFlyouts();
      if (studio.state.focusStack.length === 0) {
        alert("Open a Page Acorn first to insert a Navigation bar.");
        return;
      }
      studio.addNavPreset(btn.dataset.addNav);
      studio.state.rightTab = "navigation";
      renderAll();
    };
  });

  document.querySelectorAll("[data-right-tab]").forEach(btn => {
    btn.onclick = () => {
      setRightTab(btn.dataset.rightTab);
    };
  });

  document.getElementById("btn-upload-photo").onclick = () => {
    closeFlyouts();
    document.getElementById("photo-upload").click();
  };
  document.getElementById("photo-upload").onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      studio.addUploadedOrPastedImage(reader.result, file.name.slice(0, 16));
      renderAll();
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Swatches + Color Palette & Mixer Popover
  initColorPalette(studio, closeFlyouts, renderAll);

  // Left panel tabs & actions
  document.querySelectorAll("[data-left-tab]").forEach(btn => {
    btn.onclick = () => setLeftTab(btn.dataset.leftTab);
  });
  document.getElementById("btn-panel-add-acorn").onclick = () => startAddElementOrAcorn(null);
  document.getElementById("btn-panel-group").onclick = () => {
    studio.groupSelected();
    renderAll();
  };
  document.getElementById("btn-save-component").onclick = () => {
    if (studio.state.selectedIds.length !== 1) {
      alert("Select a single Acorn on the canvas first.");
      return;
    }
    studio.saveSelectedAsComponent();
    renderAll();
  };

  // Zoom & Focus HUD
  document.getElementById("btn-zoom-out").onclick = () => setZoom(studio.state.zoom - 0.15);
  document.getElementById("zoom-readout").onclick = resetView;
  document.getElementById("btn-zoom-in").onclick = () => setZoom(studio.state.zoom + 0.15);
  document.getElementById("btn-zoom-fit").onclick = fitViewport;

  document.getElementById("btn-goback").onclick = () => goBackSchema(studio, renderAll);
  document.getElementById("btn-focus").onclick = () => focusSelectedAcorn(studio, renderAll);
  document.getElementById("btn-sync-toggle").onclick = () => {
    studio.toggleScopeAcornSync();
    renderAll();
  };
  document.getElementById("btn-expand-page").onclick = () => {
    studio.state.pageExpandMode = studio.state.pageExpandMode === "scroll" ? "expanded" : "scroll";
    renderAll();
  };
  document.getElementById("btn-preview").onclick = () => {
    const startId = studio.state.focusStack[0] || studio.state.pages[0]?.id;
    const html = buildPreviewTabHtml(studio.state.project, startId);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      alert("Popup blocked — please allow popups to open the live preview in a new tab.");
      URL.revokeObjectURL(url);
    }
  };

  // Keyboard shortcuts & arrow-key nudging (1px / Shift 16px)
  window.addEventListener("keydown", (e) => {
    if (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      if (studio.state.focusStack.length > 0 && studio.state.selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 16 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (studio.nudgeSelectedBy(dx, dy)) renderAll();
      }
      return;
    }

    if (e.key === "Escape") {
      closeSyncConfirmModal();
      closeShortcutsModal();
      if (studio.state.activeTool === "add-acorn") {
        studio.state.pendingElementType = null;
        setTool("select");
      }
      return;
    }
    if (e.key === "?") { openShortcutsModal(); return; }
    if (e.key.toLowerCase() === "v" && !e.metaKey && !e.ctrlKey) { setTool("select"); return; }
    if (e.key.toLowerCase() === "h" && !e.metaKey && !e.ctrlKey) { setTool("pan"); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && studio.state.selectedIds.length > 0) {
      e.preventDefault();
      studio.deleteSelected();
      renderAll();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      if (studio.state.focusStack.length > 0 && studio.state.selectedIds.length === 1) {
        e.preventDefault();
        studio.duplicateSelected();
        renderAll();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) studio.jumpHistory(studio.state.historyIdx + 1);
      else studio.jumpHistory(studio.state.historyIdx - 1);
      renderAll();
    }
  });

  // Clipboard paste image -> wrapped in 1:1 Leaf ACORN
  window.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        const reader = new FileReader();
        reader.onload = () => {
          studio.addUploadedOrPastedImage(reader.result, "Pasted Image", 128, 144, 288, 192);
          renderAll();
        };
        reader.readAsDataURL(blob);
      }
    }
  });
}

async function init() {
  setupStageInteractions();
  wireControls();
  try {
    const saved = await loadProjectFromIndexedDB();
    if (saved) {
      studio.loadProject(saved);
      if (autosaveBadge) autosaveBadge.textContent = "Restored from IndexedDB";
    }
  } catch {
    // IndexedDB may be disabled in private contexts; continue with default Home PAGE
  }
  renderAll();
}

init();

import { compileProjectToStaticFiles, getPageFilename } from "../compiler/staticExporter.js";
import { COMPOSITE_EDITABLE_TYPES } from "../core/constants.js";
import { getLeafHtmlChild, isLeafAcorn } from "../core/schema.js";
import { ICONS } from "./icons.js";

let activeMenuEl = null;

export function closeAcornContextMenu() {
  if (activeMenuEl) {
    activeMenuEl.remove();
    activeMenuEl = null;
  }
}

function mountContextMenu(menu, clientX, clientY) {
  document.body.appendChild(menu);
  activeMenuEl = menu;

  const rect = menu.getBoundingClientRect();
  const left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, clientX));
  const top = Math.min(window.innerHeight - rect.height - 8, Math.max(8, clientY));
  menu.style.left = left + "px";
  menu.style.top = top + "px";

  const onOutside = (ev) => {
    if (!menu.contains(ev.target)) {
      closeAcornContextMenu();
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    }
  };
  const onEsc = (ev) => {
    if (ev.key === "Escape") {
      closeAcornContextMenu();
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    }
  };
  setTimeout(() => {
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
  }, 0);
}

function makeMenuBuilder() {
  const menu = document.createElement("div");
  menu.className = "oak-ctx-menu";
  menu.setAttribute("role", "menu");

  const addItem = (label, onClick, opts = {}) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "oak-ctx-item" + (opts.danger ? " danger" : "");
    btn.disabled = Boolean(opts.disabled);
    const iconHtml = opts.icon ? `<span class="oak-ctx-icon" style="display:inline-flex;align-items:center;opacity:0.8;">${opts.icon}</span>` : "";
    btn.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${iconHtml}<span>${label}</span></span>${opts.shortcut ? `<span class="oak-ctx-key">${opts.shortcut}</span>` : ""}`;
    btn.onclick = (e) => {
      e.stopPropagation();
      closeAcornContextMenu();
      onClick();
    };
    menu.appendChild(btn);
  };

  const addSep = () => {
    const sep = document.createElement("div");
    sep.className = "oak-ctx-sep";
    menu.appendChild(sep);
  };

  return { menu, addItem, addSep };
}

/**
 * Show a floating right-click context menu for an Acorn on canvas or in the Acorns left tree.
 */
export function showAcornContextMenu(studio, layer, clientX, clientY, onRender, hooks = {}) {
  closeAcornContextMenu();
  if (!layer) return;

  const { state } = studio;
  if (!state.selectedIds.includes(layer.id)) {
    state.selectedIds = [layer.id];
  }

  const isContainer = layer.type === "group" && !isLeafAcorn(layer);
  const leafChild = getLeafHtmlChild(layer);
  const canConvertComposite = Boolean(leafChild && COMPOSITE_EDITABLE_TYPES.has(leafChild.type));
  const canGroup = state.selectedIds.length >= 2;
  const canPaste = Boolean(state.copiedStyle);

  const { menu, addItem, addSep } = makeMenuBuilder();

  if (hooks.onEditText) {
    addItem("Edit Text", () => hooks.onEditText(layer), { icon: ICONS.edit });
  }
  addItem("Rename", () => {
    if (hooks.onRename) {
      hooks.onRename(layer);
    } else {
      const next = prompt("Rename Acorn:", layer.name || "");
      if (next && next.trim()) {
        studio.renameAcorn(layer.id, next.trim());
        onRender();
      }
    }
  }, { icon: ICONS.edit });

  if (isContainer && hooks.onFocus) {
    addItem("Focus Inside", () => hooks.onFocus(layer), { icon: ICONS.focusOpen });
  }
  if (canConvertComposite) {
    addItem("Convert to Editable Container", () => {
      studio.convertAcornToEditableContainer(layer.id);
      onRender();
    }, { icon: ICONS.container });
  }

  addSep();
  addItem("Duplicate", () => { studio.duplicateSelected(); onRender(); }, { shortcut: "Cmd+D", icon: ICONS.duplicate });
  if (canGroup) {
    addItem("Group Selection", () => { studio.groupSelected(); onRender(); }, { icon: ICONS.container });
  } else if (isContainer) {
    addItem("Ungroup", () => { studio.ungroupSelected(); onRender(); }, { icon: ICONS.container });
  }

  addSep();
  addItem("Copy Style", () => { studio.copySelectedStyle(); onRender(); });
  addItem("Paste Style", () => { studio.pasteStyleToSelected(); onRender(); }, { disabled: !canPaste });

  addSep();
  const orderLabel = document.createElement("div");
  orderLabel.className = "oak-ctx-sublabel";
  orderLabel.textContent = "Order";
  menu.appendChild(orderLabel);

  const orderRow = document.createElement("div");
  orderRow.className = "oak-ctx-order-row";
  [
    ["Forward", "forward"],
    ["Backward", "backward"],
    ["To Front", "front"],
    ["To Back", "back"]
  ].forEach(([lbl, act]) => {
    const ob = document.createElement("button");
    ob.type = "button";
    ob.className = "oak-ctx-order-btn";
    ob.textContent = lbl;
    ob.onclick = (e) => {
      e.stopPropagation();
      closeAcornContextMenu();
      studio.moveLayerOrder(layer.id, act);
      onRender();
    };
    orderRow.appendChild(ob);
  });
  menu.appendChild(orderRow);

  addSep();
  addItem(layer.locked ? "Unlock" : "Lock", () => {
    layer.locked = !layer.locked;
    studio.notify("lock");
    onRender();
  });
  addItem(layer.visible === false ? `Show in ${state.currentViewport}` : `Hide in ${state.currentViewport}`, () => {
    layer.visible = layer.visible === false;
    studio.recordHistory(`Toggled ${layer.name} in ${state.currentViewport}`);
    onRender();
  });
  addSep();
  addItem("Delete", () => { studio.deleteSelected(); onRender(); }, { danger: true, shortcut: "Del" });

  mountContextMenu(menu, clientX, clientY);
}

/**
 * Show a floating right-click context menu for a PAGE Acorn card in Site Map.
 */
export function showPageContextMenu(studio, page, clientX, clientY, onRender, hooks = {}) {
  closeAcornContextMenu();
  if (!page) return;

  const { state } = studio;
  const pages = state.pages || [];
  const isHome = pages[0]?.id === page.id;
  const { menu, addItem, addSep } = makeMenuBuilder();

  addItem("Open Page", () => {
    state.focusStack = [page.id];
    state.selectedIds = [];
    onRender();
    if (hooks.onOpen) hooks.onOpen(page);
  });
  addItem("Rename Page", () => {
    const next = prompt("Rename Page Acorn:", page.name || "");
    if (next && next.trim()) {
      studio.renamePageAcorn(page.id, next.trim());
      onRender();
    }
  });
  addItem("Duplicate Page", () => {
    studio.duplicatePageAcorn(page.id);
    onRender();
  });
  addItem("Set as Home Page", () => {
    studio.setHomePageAcorn(page.id);
    onRender();
  }, { disabled: isHome });

  addSep();
  addItem("Copy Page Style", () => {
    studio.copyPageStyle(page.id);
    onRender();
  });
  addItem("Paste Page Style", () => {
    studio.pastePageStyle(page.id);
    onRender();
  }, { disabled: !state.copiedPageStyle });

  addSep();
  addItem("Export Page HTML", () => {
    const files = compileProjectToStaticFiles(state.project);
    const fname = getPageFilename(pages, page.id);
    const match = files.find(f => f.path === fname);
    if (!match || typeof match.content !== "string") return;
    const blob = new Blob([match.content], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  addSep();
  addItem("Delete Page", () => {
    studio.deletePageAcorn(page.id);
    onRender();
  }, { danger: true, disabled: pages.length <= 1 });

  mountContextMenu(menu, clientX, clientY);
}

/**
 * Show a floating right-click context menu on empty space inside the active VIEW canvas.
 */
export function showViewContextMenu(studio, clientX, clientY, onRender) {
  closeAcornContextMenu();
  const { state } = studio;
  const guides = studio.getGuides();
  const guideCount = (guides.h?.length || 0) + (guides.v?.length || 0);
  const { menu, addItem, addSep } = makeMenuBuilder();

  addItem(state.showGrid ? "Hide Grid Overlay" : "Show Grid Overlay", () => {
    state.showGrid = !state.showGrid;
    onRender();
  });
  addItem(state.snapEnabled ? "Disable Smart Snap" : "Enable Smart Snap", () => {
    state.snapEnabled = !state.snapEnabled;
    onRender();
  });
  addItem(state.rulerEnabled ? "Hide Rulers" : "Show Rulers", () => {
    state.rulerEnabled = !state.rulerEnabled;
    onRender();
  });
  if (guideCount > 0) {
    addSep();
    addItem(`Clear All Guides (${guideCount})`, () => {
      studio.clearAllGuides();
      onRender();
    }, { danger: true });
  }
  addSep();
  addItem("View Properties & Settings", () => {
    state.selectedIds = [];
    state.rightTab = "properties";
    onRender();
  });

  mountContextMenu(menu, clientX, clientY);
}

/**
 * Show a floating right-click context menu for an individual ruler guideline.
 */
export function showGuideContextMenu(studio, axis, index, pos, clientX, clientY, onRender) {
  closeAcornContextMenu();
  const labelAxis = axis === "h" ? "Horizontal" : "Vertical";
  const { menu, addItem, addSep } = makeMenuBuilder();

  addItem(`Delete ${labelAxis} Guide (${Math.round(pos)}px)`, () => {
    studio.removeGuide(axis, index);
    onRender();
  }, { danger: true });
  addSep();
  addItem("Clear All Guides", () => {
    studio.clearAllGuides();
    onRender();
  }, { danger: true });

  mountContextMenu(menu, clientX, clientY);
}

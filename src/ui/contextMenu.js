import { COMPOSITE_EDITABLE_TYPES } from "../core/constants.js";
import { getLeafHtmlChild, isLeafAcorn } from "../core/schema.js";

let activeMenuEl = null;

export function closeAcornContextMenu() {
  if (activeMenuEl) {
    activeMenuEl.remove();
    activeMenuEl = null;
  }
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

  const menu = document.createElement("div");
  menu.className = "oak-ctx-menu";
  menu.setAttribute("role", "menu");

  const addItem = (label, onClick, opts = {}) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "oak-ctx-item" + (opts.danger ? " danger" : "");
    btn.disabled = Boolean(opts.disabled);
    btn.innerHTML = `<span>${label}</span>${opts.shortcut ? `<span class="oak-ctx-key">${opts.shortcut}</span>` : ""}`;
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

  if (hooks.onEditText) {
    addItem("Edit Text", () => hooks.onEditText(layer));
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
  });

  if (isContainer && hooks.onFocus) {
    addItem("Focus Inside", () => hooks.onFocus(layer));
  }
  if (canConvertComposite) {
    addItem("Convert to Editable Container", () => {
      studio.convertAcornToEditableContainer(layer.id);
      onRender();
    });
  }

  addSep();
  addItem("Duplicate", () => { studio.duplicateSelected(); onRender(); }, { shortcut: "Cmd+D" });
  if (canGroup) {
    addItem("Group Selection", () => { studio.groupSelected(); onRender(); });
  } else if (isContainer) {
    addItem("Ungroup", () => { studio.ungroupSelected(); onRender(); });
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

  document.body.appendChild(menu);
  activeMenuEl = menu;

  // Keep within viewport bounds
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

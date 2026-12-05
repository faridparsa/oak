import { createId, syncAutoMenusWithPages } from "../core/schema.js";
import { escapeHtml } from "./renderElement.js";

/**
 * Render the Right Panel `Navigation` tab for single-source-of-truth menu management
 * (`project.navigation`).
 */
export function renderNavigationPanel(studio, onRender) {
  const pane = document.getElementById("pane-navigation");
  if (!pane) return;

  const nav = studio.state.navigation;
  const pages = studio.state.pages;
  const menu = nav.menus.find(m => m.id === nav.activeMenuId) || nav.menus[0];

  const pageOptions = (selectedId) => `
    <option value="">None / External URL</option>
    ${pages.map(p => `<option value="${p.id}" ${selectedId === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
  `;

  const itemsHtml = (menu.items || []).map((item, idx) => {
    const subsHtml = (item.children || []).map((sub, sIdx) => `
      <div class="nav-sub-row">
        <input class="nav-sub-label" data-idx="${idx}" data-sub="${sIdx}" value="${escapeHtml(sub.label)}" placeholder="Sub-label">
        <select class="nav-sub-link" data-idx="${idx}" data-sub="${sIdx}">${pageOptions(sub.linkTo)}</select>
        <button class="btn nav-del-sub" data-idx="${idx}" data-sub="${sIdx}" style="padding:2px 6px;color:#f87171;" title="Remove sub-item">&times;</button>
      </div>
    `).join("");

    return `
      <div class="nav-item-card">
        <div style="display:flex;align-items:center;gap:4px;">
          <input class="nav-item-label" data-idx="${idx}" value="${escapeHtml(item.label)}" placeholder="Menu Label" style="flex:1;background:var(--bg-panel);border:1px solid var(--border);color:var(--text);border-radius:4px;padding:3px 6px;font-size:11.5px;">
          <button class="btn nav-move-up" data-idx="${idx}" style="padding:2px 5px;font-size:10px;" title="Move Up">&#9650;</button>
          <button class="btn nav-move-down" data-idx="${idx}" style="padding:2px 5px;font-size:10px;" title="Move Down">&#9660;</button>
          <button class="btn nav-del-item" data-idx="${idx}" style="padding:2px 6px;color:#f87171;" title="Delete link">&times;</button>
        </div>
        <div class="prop-grid" style="margin-bottom:0;">
          <div class="prop-field">
            <label>Page Link</label>
            <select class="nav-item-linkto" data-idx="${idx}">${pageOptions(item.linkTo)}</select>
          </div>
          <div class="prop-field">
            <label>External URL</label>
            <input class="nav-item-href" data-idx="${idx}" value="${escapeHtml(item.href || "")}" placeholder="https://...">
          </div>
        </div>
        ${subsHtml}
        <button class="btn nav-add-sub" data-idx="${idx}" style="padding:2px 6px;font-size:10.5px;align-self:flex-start;">+ Dropdown Sub-item</button>
      </div>
    `;
  }).join("");

  pane.innerHTML = `
    <div class="panel-header">
      <h3>Navigation Menus</h3>
      <button class="btn" id="nav-new-menu" style="padding:2px 7px;font-size:10.5px;">+ Menu</button>
    </div>

    <div class="prop-grid">
      <div class="prop-field">
        <label>Active Menu</label>
        <select id="nav-active-menu">
          ${nav.menus.map(m => `<option value="${m.id}" ${m.id === menu.id ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
        </select>
      </div>
      <div class="prop-field">
        <label>Menu Name</label>
        <input id="nav-menu-name" value="${escapeHtml(menu.name)}">
      </div>
      <div class="prop-field">
        <label>Orientation</label>
        <select id="nav-orientation">
          <option value="horizontal" ${menu.orientation === "horizontal" ? "selected" : ""}>Horizontal Top Bar</option>
          <option value="vertical" ${menu.orientation === "vertical" ? "selected" : ""}>Vertical Sidebar</option>
        </select>
      </div>
      <div class="prop-field">
        <label>Mobile Collapse</label>
        <select id="nav-mobile-mode">
          <option value="drawer" ${menu.mobileMode === "drawer" ? "selected" : ""}>Slide-in Drawer (&equiv;)</option>
          <option value="dots" ${menu.mobileMode === "dots" ? "selected" : ""}>Three-Dots (&ctdot;) / Priority+</option>
          <option value="bottom-tabs" ${menu.mobileMode === "bottom-tabs" ? "selected" : ""}>Bottom Tab Bar</option>
        </select>
      </div>
      <div class="prop-field">
        <label>Collapse Breakpoint</label>
        <select id="nav-collapse-at">
          ${[640, 768, 960, 1024].map(bp => `<option value="${bp}" ${Number(menu.collapseAt ?? 768) === bp ? "selected" : ""}>${bp}px</option>`).join("")}
        </select>
      </div>
      <div class="prop-field">
        <label>Mobile CTA Placement</label>
        <select id="nav-mobile-cta-placement">
          <option value="header" ${(menu.mobileCtaPlacement || "header") === "header" ? "selected" : ""}>Keep in Header</option>
          <option value="drawer" ${menu.mobileCtaPlacement === "drawer" ? "selected" : ""}>Inside Drawer</option>
        </select>
      </div>
      <div class="prop-field">
        <label>Brand Label</label>
        <input id="nav-brand" value="${escapeHtml(menu.brandLabel || "")}">
      </div>
      <div class="prop-field" style="justify-content:flex-end;gap:6px;">
        <label class="prop-check"><input type="checkbox" id="nav-sticky" ${menu.sticky ? "checked" : ""}> Sticky Header</label>
        <label class="prop-check"><input type="checkbox" id="nav-autosync" ${menu.autoSyncPages ? "checked" : ""}> Auto-sync with Pages</label>
        <label class="prop-check"><input type="checkbox" id="nav-include-theme" ${menu.includeThemeToggle ? "checked" : ""}> Include Theme Toggle</label>
        <label class="prop-check"><input type="checkbox" id="nav-include-search" ${menu.includeSearch ? "checked" : ""}> Include Search Bar</label>
      </div>
      ${menu.includeSearch ? `
      <div class="prop-field" style="grid-column:span 2;">
        <label>Search Placeholder</label>
        <input id="nav-search-placeholder" value="${escapeHtml(menu.searchPlaceholder || "Search...")}" placeholder="Search...">
      </div>` : ""}
      <div class="prop-field">
        <label>CTA Label</label>
        <input id="nav-cta-label" value="${escapeHtml(menu.cta?.label || "")}" placeholder="Get Started">
      </div>
      <div class="prop-field">
        <label>CTA Page Link</label>
        <select id="nav-cta-link">${pageOptions(menu.cta?.linkTo || "")}</select>
      </div>
    </div>

    ${menu.orientation === "horizontal" && menu.items.length > 6
      ? `<div class="nav-warn-badge">&#9888; ${menu.items.length} links in horizontal menu may crowd smaller screens (6 or fewer recommended).</div>`
      : ""}

    <div class="panel-header" style="margin-top:8px;">
      <h3>Menu Items (${menu.items.length})</h3>
      <button class="btn primary" id="nav-add-item" style="padding:2px 8px;font-size:10.5px;">+ Add Link</button>
    </div>
    <div id="nav-items-list">${itemsHtml || '<p style="color:var(--text-dim);margin:0;">No links yet.</p>'}</div>
    ${nav.menus.length > 1 ? `<button class="btn" id="nav-del-menu" style="width:100%;margin-top:6px;color:#f87171;">Delete Menu</button>` : ""}
  `;

  const saveNav = (rerenderSelf = false) => {
    studio.notify("navigation");
    onRender({ skipInspector: true, skipNavigation: !rerenderSelf });
  };

  pane.querySelector("#nav-active-menu").onchange = (e) => {
    nav.activeMenuId = e.target.value;
    saveNav(true);
  };
  pane.querySelector("#nav-new-menu").onclick = () => {
    const created = {
      id: createId("nav"),
      name: `Menu ${nav.menus.length + 1}`,
      orientation: "horizontal",
      sticky: false,
      mobileMode: "dots",
      collapseAt: 768,
      includeSearch: false,
      searchPlaceholder: "Search...",
      mobileCtaPlacement: "header",
      brandLabel: "oak Site",
      cta: { label: "", linkTo: "", href: "" },
      items: [{ id: createId("nav_item"), label: "Home", linkTo: pages[0]?.id || "", href: "", children: [] }]
    };
    nav.menus.push(created);
    nav.activeMenuId = created.id;
    saveNav(true);
  };
  const delMenuBtn = pane.querySelector("#nav-del-menu");
  if (delMenuBtn) {
    delMenuBtn.onclick = () => {
      nav.menus = nav.menus.filter(m => m.id !== menu.id);
      nav.activeMenuId = nav.menus[0].id;
      saveNav(true);
    };
  }

  pane.querySelector("#nav-menu-name").oninput = (e) => { menu.name = e.target.value; saveNav(false); };
  pane.querySelector("#nav-orientation").onchange = (e) => { menu.orientation = e.target.value; saveNav(true); };
  pane.querySelector("#nav-mobile-mode").onchange = (e) => { menu.mobileMode = e.target.value; saveNav(true); };
  pane.querySelector("#nav-collapse-at").onchange = (e) => { menu.collapseAt = Number(e.target.value) || 768; saveNav(false); };
  pane.querySelector("#nav-mobile-cta-placement").onchange = (e) => { menu.mobileCtaPlacement = e.target.value; saveNav(false); };
  pane.querySelector("#nav-brand").oninput = (e) => { menu.brandLabel = e.target.value; saveNav(false); };
  pane.querySelector("#nav-sticky").onchange = (e) => { menu.sticky = Boolean(e.target.checked); saveNav(false); };
  pane.querySelector("#nav-autosync").onchange = (e) => {
    menu.autoSyncPages = Boolean(e.target.checked);
    if (menu.autoSyncPages) syncAutoMenusWithPages(studio.state.project);
    saveNav(true);
  };
  pane.querySelector("#nav-include-theme").onchange = (e) => {
    menu.includeThemeToggle = Boolean(e.target.checked);
    saveNav(false);
  };
  pane.querySelector("#nav-include-search").onchange = (e) => {
    menu.includeSearch = Boolean(e.target.checked);
    saveNav(true);
  };
  const spInp = pane.querySelector("#nav-search-placeholder");
  if (spInp) {
    spInp.oninput = (e) => { menu.searchPlaceholder = e.target.value; saveNav(false); };
  }
  pane.querySelector("#nav-cta-label").oninput = (e) => { menu.cta = menu.cta || {}; menu.cta.label = e.target.value; saveNav(false); };
  pane.querySelector("#nav-cta-link").onchange = (e) => { menu.cta = menu.cta || {}; menu.cta.linkTo = e.target.value; saveNav(false); };

  pane.querySelector("#nav-add-item").onclick = () => {
    menu.items.push({
      id: createId("nav_item"),
      label: `Link ${menu.items.length + 1}`,
      linkTo: pages[0]?.id || "",
      href: "",
      children: []
    });
    saveNav(true);
  };

  pane.querySelectorAll(".nav-item-label").forEach(inp => {
    inp.oninput = (e) => { menu.items[Number(inp.dataset.idx)].label = e.target.value; saveNav(false); };
  });
  pane.querySelectorAll(".nav-item-linkto").forEach(sel => {
    sel.onchange = (e) => { menu.items[Number(sel.dataset.idx)].linkTo = e.target.value; saveNav(false); };
  });
  pane.querySelectorAll(".nav-item-href").forEach(inp => {
    inp.oninput = (e) => { menu.items[Number(inp.dataset.idx)].href = e.target.value; saveNav(false); };
  });
  pane.querySelectorAll(".nav-move-up").forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.idx);
      if (i > 0) {
        [menu.items[i - 1], menu.items[i]] = [menu.items[i], menu.items[i - 1]];
        saveNav(true);
      }
    };
  });
  pane.querySelectorAll(".nav-move-down").forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.idx);
      if (i < menu.items.length - 1) {
        [menu.items[i], menu.items[i + 1]] = [menu.items[i + 1], menu.items[i]];
        saveNav(true);
      }
    };
  });
  pane.querySelectorAll(".nav-del-item").forEach(btn => {
    btn.onclick = () => {
      menu.items.splice(Number(btn.dataset.idx), 1);
      saveNav(true);
    };
  });
  pane.querySelectorAll(".nav-add-sub").forEach(btn => {
    btn.onclick = () => {
      const item = menu.items[Number(btn.dataset.idx)];
      item.children = item.children || [];
      item.children.push({ id: createId("nav_sub"), label: `Sub ${item.children.length + 1}`, linkTo: pages[0]?.id || "", href: "" });
      saveNav(true);
    };
  });
  pane.querySelectorAll(".nav-sub-label").forEach(inp => {
    inp.oninput = (e) => {
      menu.items[Number(inp.dataset.idx)].children[Number(inp.dataset.sub)].label = e.target.value;
      saveNav(false);
    };
  });
  pane.querySelectorAll(".nav-sub-link").forEach(sel => {
    sel.onchange = (e) => {
      menu.items[Number(sel.dataset.idx)].children[Number(sel.dataset.sub)].linkTo = e.target.value;
      saveNav(false);
    };
  });
  pane.querySelectorAll(".nav-del-sub").forEach(btn => {
    btn.onclick = () => {
      menu.items[Number(btn.dataset.idx)].children.splice(Number(btn.dataset.sub), 1);
      saveNav(true);
    };
  });
}

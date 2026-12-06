import { JSON_LD_PRESETS } from "../core/constants.js";
import { escapeHtml, formatRichInlineText } from "../ui/renderElement.js";
import { sanitizeClassId } from "./irBuilder.js";

const SEMANTIC_CONTAINER_TAGS = new Set(["div", "header", "nav", "main", "section", "article", "aside", "footer", "form"]);

function sanitizeStaticSvg(raw) {
  let s = String(raw || "").trim();
  if (!s.includes("<svg")) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/></svg>';
  }
  s = s.replace(new RegExp("<script[\\s\\S]*?<\\/script>", "gi"), "");
  s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/javascript:/gi, "");
  return s;
}

function isNodeVisibleAnywhere(node, forceModalVisible = false) {
  if (forceModalVisible || node?.isModalTarget) return true;
  return ["mobile", "normal", "wide", "xwide"].some(
    vk => node.viewStates?.[vk]?.present && node.viewStates[vk].visible !== false
  );
}

function isContainerNode(node) {
  return Boolean(node && node.kind === "container");
}

function collectFlatLeaves(container) {
  const out = [];
  const walk = (list) => {
    for (const c of list || []) {
      if (!isNodeVisibleAnywhere(c)) continue;
      if (isContainerNode(c)) walk(c.children);
      else out.push(c);
    }
  };
  walk(container?.children || []);
  return out;
}

function containerHasInputs(node) {
  for (const ch of (node.children || [])) {
    if (["textbox", "email", "password", "number", "textarea", "select", "checkbox", "radio", "date", "range"].includes(ch.type)) {
      return true;
    }
    if (isContainerNode(ch) && containerHasInputs(ch)) return true;
  }
  return false;
}

function resolveNavHref(item, pageHrefMap) {
  if (item.linkTo && pageHrefMap.get(item.linkTo)) return pageHrefMap.get(item.linkTo);
  return item.href || "#";
}

function nodeClassString(node, extraClasses = []) {
  return [...new Set([...(node.classRefs || []), ...extraClasses].filter(Boolean))].join(" ");
}

function renderNavListHtml(items, navId, currentPageId, pageHrefMap, indent) {
  return (items || []).map((item, idx) => {
    const href = resolveNavHref(item, pageHrefMap);
    const isCurrent = item.linkTo && item.linkTo === currentPageId;
    const activeCls = isCurrent ? " is-active" : "";
    const ariaCur = isCurrent ? ' aria-current="page"' : "";
    const hasSubs = Array.isArray(item.children) && item.children.length > 0;
    if (!hasSubs) {
      return `${indent}      <li><a class="oak-nav-link${activeCls}" href="${escapeHtml(href)}"${ariaCur}>${escapeHtml(item.label)}</a></li>`;
    }
    const subId = `oak-nav-sub-${navId}-${idx}`;
    const subs = item.children.map(sub => {
      const shref = resolveNavHref(sub, pageHrefMap);
      const isSubCur = sub.linkTo && sub.linkTo === currentPageId;
      const subCls = isSubCur ? "oak-nav-sublink is-active" : "oak-nav-sublink";
      const subAria = isSubCur ? ' aria-current="page"' : "";
      return `${indent}          <li><a class="${subCls}"${subAria} href="${escapeHtml(shref)}">${escapeHtml(sub.label)}</a></li>`;
    }).join("\n");
    return `${indent}      <li class="oak-nav-dropdown">
${indent}        <button type="button" class="oak-nav-link oak-nav-anchor-${navId}-${idx}${activeCls}" popovertarget="${subId}" aria-expanded="false"${ariaCur}>${escapeHtml(item.label)} &#9662;</button>
${indent}        <ul id="${subId}" class="oak-nav-submenu oak-nav-sub-${navId}-${idx}" popover="auto">
${subs}
${indent}        </ul>
${indent}      </li>`;
  }).join("\n");
}

function renderNavMarkup(node, currentPageId, pageHrefMap, navigation, indent, ctx, isStructuredContainer) {
  const menus = navigation?.menus || [];
  const requestedMenuId = node.menuId || node.attrs?.menuId;
  const boundMenu = requestedMenuId
    ? menus.find(m => m.id === requestedMenuId)
    : (menus.find(m => m.id === navigation?.activeMenuId) || menus[0] || null);
  const hasBoundMenu = Boolean(boundMenu);
  const menu = boundMenu || {
    id: "nav_main",
    name: "Main Menu",
    orientation: "horizontal",
    sticky: false,
    mobileMode: "dots",
    brandLabel: "oak Site",
    cta: { label: "", linkTo: "", href: "" },
    items: []
  };
  const navId = node.instanceId;
  const orientCls = menu.orientation === "vertical" ? "oak-nav--vertical" : "oak-nav--horizontal";
  const stickyCls = menu.sticky ? "oak-nav--sticky" : "";
  const mode = menu.mobileMode === "hamburger" ? "drawer" : (menu.mobileMode || "dots");
  const modeCls = `oak-nav--mobile-${mode}`;
  const collapseAt = [640, 768, 960, 1024].includes(Number(menu.collapseAt)) ? Number(menu.collapseAt) : 768;
  const bpCls = `oak-nav-bp-${collapseAt}`;
  const toggleLabel = mode === "dots" ? "&middot;&middot;&middot;" : "&#9776;";

  let brandLabel = menu.brandLabel || "oak Site";
  let listSource = menu.items || [];
  let themeChild = null;
  let ctaChild = null;
  let otherKidsHtml = "";

  if (isStructuredContainer) {
    const visKids = (node.children || []).filter(isNodeVisibleAnywhere)
      .sort((a, b) => (a.viewStates?.normal?.zIndex || 0) - (b.viewStates?.normal?.zIndex || 0));
    const brandChild = visKids.find((c, idx) => c.widgetPart === "nav-brand" || (!c.widgetPart && idx === 0 && c.type === "heading"));
    const linkChildren = visKids.filter(c => c.widgetPart === "nav-link" || c.type === "navlink");
    themeChild = visKids.find(c => c.widgetPart === "nav-theme" || c.type === "themetoggle");
    ctaChild = visKids.find(c => c.widgetPart === "nav-cta" || (!c.widgetPart && c.type === "button"));
    const otherKids = visKids.filter(c => c !== brandChild && !linkChildren.includes(c) && c !== themeChild && c !== ctaChild);

    // Prefer the authoritative project.navigation menu when bound to menuId so stale children never shadow panel edits
    if (!hasBoundMenu) {
      if (brandChild?.text) brandLabel = brandChild.text;
      if (linkChildren.length > 0) {
        listSource = linkChildren.map((c, idx) => {
          const menuMatch = (menu.items || [])[idx];
          return {
            label: c.text || "Link",
            linkTo: c.linkTo || menuMatch?.linkTo || "",
            href: c.attrs?.href || menuMatch?.href || "",
            children: menuMatch?.children || []
          };
        });
      }
    } else {
      if (!menu.brandLabel && brandChild?.text) brandLabel = brandChild.text;
      if ((!menu.items || menu.items.length === 0) && linkChildren.length > 0) {
        listSource = linkChildren.map(c => ({
          label: c.text || "Link",
          linkTo: c.linkTo || "",
          href: c.attrs?.href || "",
          children: []
        }));
      }
    }
    otherKidsHtml = otherKids
      .map(c => renderIrNodeHtml(c, currentPageId, pageHrefMap, navigation, ctx, indent + "    "))
      .filter(Boolean)
      .join("\n");
  }

  const showThemeToggle = hasBoundMenu ? Boolean(menu.includeThemeToggle) : Boolean(menu.includeThemeToggle || themeChild);
  if (showThemeToggle) ctx.hasThemeToggle = true;
  const themeToggleBtn = showThemeToggle
    ? `\n${indent}    <button type="button" class="oak-nav-theme oak-theme-toggle" data-oak-theme-toggle="true" aria-label="Toggle dark mode">&#9790; ${escapeHtml(themeChild?.text || "Dark Mode")}</button>`
    : "";

  const useMenuCta = hasBoundMenu ? Boolean(menu.cta?.label && String(menu.cta.label).trim()) : Boolean(ctaChild || menu.cta?.label);
  const ctaHref = useMenuCta
    ? (hasBoundMenu
      ? resolveNavHref(menu.cta || {}, pageHrefMap)
      : (ctaChild
        ? (ctaChild.linkTo && pageHrefMap.get(ctaChild.linkTo) ? pageHrefMap.get(ctaChild.linkTo) : (ctaChild.attrs?.href || "#"))
        : resolveNavHref(menu.cta || {}, pageHrefMap)))
    : "";
  const ctaLbl = useMenuCta ? ((hasBoundMenu ? menu.cta?.label : ctaChild?.text || menu.cta?.label) || "") : "";
  const ctaInDrawer = menu.mobileCtaPlacement === "drawer";
  const headerCtaCls = ctaInDrawer ? "oak-nav-cta oak-nav-cta--header oak-nav-cta--drawer-only" : "oak-nav-cta oak-nav-cta--header";
  const headerCtaMarkup = ctaLbl
    ? `\n${indent}    <a class="${headerCtaCls}" href="${escapeHtml(ctaHref || "#")}">${escapeHtml(ctaLbl)}</a>`
    : "";
  const drawerCtaMarkup = ctaLbl && ctaInDrawer
    ? `<a class="oak-nav-cta oak-nav-cta--drawer" href="${escapeHtml(ctaHref || "#")}">${escapeHtml(ctaLbl)}</a>`
    : "";

  const searchMarkup = menu.includeSearch
    ? `\n${indent}    <search class="oak-nav-search">\n${indent}      <form class="oak-nav-search-form" role="search">\n${indent}        <input type="search" class="oak-nav-search-input" placeholder="${escapeHtml(menu.searchPlaceholder || "Search...")}" aria-label="Search site" />\n${indent}      </form>\n${indent}    </search>`
    : "";
  const searchBtnMarkup = menu.includeSearch
    ? `\n${indent}    <button type="button" class="oak-nav-search-btn" aria-expanded="false" aria-label="Toggle search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button>`
    : "";

  const listHtml = renderNavListHtml(listSource, navId, currentPageId, pageHrefMap, indent);
  const cls = nodeClassString(node, ["oak-nav", orientCls, stickyCls, modeCls, bpCls]);
  const revealAttr = node.effects?.scrollReveal && node.effects.scrollReveal !== "none"
    ? ` data-oak-reveal="${escapeHtml(node.effects.scrollReveal)}"`
    : "";

  const acornAttr = node.isModalTarget ? ` data-oak-acorn-id="${escapeHtml(node.id)}"` : "";
  const bpAttr = menu.orientation !== "vertical" ? ` data-oak-collapse-at="${collapseAt}"` : "";
  return `${indent}<nav class="${cls}"${acornAttr}${bpAttr} aria-label="${escapeHtml(menu.name || node.name || "Primary navigation")}"${revealAttr}>
${indent}  <div class="oak-nav-start">
${indent}    <div class="oak-nav-brand">${escapeHtml(brandLabel)}</div>
${indent}  </div>
${indent}  <dialog class="oak-nav-drawer" id="nav-drawer-${navId}" aria-label="${escapeHtml(menu.name || node.name || "Navigation menu")}">
${indent}    <div class="oak-nav-drawer-head">
${indent}      ${drawerCtaMarkup}<button type="button" class="oak-nav-drawer-close" aria-label="Close menu">&times;</button>
${indent}    </div>
${indent}    <ul class="oak-nav-list">
${listHtml}
${indent}    </ul>${searchMarkup}${otherKidsHtml ? `\n${otherKidsHtml}` : ""}
${indent}  </dialog>
${indent}  <div class="oak-nav-end">${searchBtnMarkup}${themeToggleBtn}${headerCtaMarkup}
${indent}    <button type="button" class="oak-nav-toggle" aria-expanded="false" aria-controls="nav-drawer-${navId}" aria-label="Toggle navigation menu">${toggleLabel}</button>
${indent}  </div>
${indent}</nav>`;
}

function resolveNodeMenu(node, navigation) {
  const menus = navigation?.menus || [];
  const menuId = node.menuId || node.attrs?.menuId || navigation?.activeMenuId;
  return menus.find(m => m.id === menuId) || menus[0] || null;
}

function sortNodesForDom(nodes, isFreeformScope = true, navigation = null) {
  const getBox = (n) => (n.viewStates?.normal?.present ? n.viewStates.normal : (n.viewStates?.mobile || n.viewStates?.wide || n.viewStates?.xwide || {}));
  return [...(nodes || [])].sort((a, b) => {
    const av = getBox(a);
    const bv = getBox(b);
    if (isFreeformScope) {
      const aSticky = av.positionMode === "sticky" || ((a.type === "nav" || a.widgetRole === "nav") && resolveNodeMenu(a, navigation)?.sticky);
      const bSticky = bv.positionMode === "sticky" || ((b.type === "nav" || b.widgetRole === "nav") && resolveNodeMenu(b, navigation)?.sticky);
      const aTopSticky = aSticky && (av.y || 0) <= 24 ? 0 : 1;
      const bTopSticky = bSticky && (bv.y || 0) <= 24 ? 0 : 1;
      if (aTopSticky !== bTopSticky) return aTopSticky - bTopSticky;
      const dy = (av.y || 0) - (bv.y || 0);
      if (dy !== 0) return dy;
      const dx = (av.x || 0) - (bv.x || 0);
      if (dx !== 0) return dx;
    }
    return (av.zIndex || 0) - (bv.zIndex || 0);
  });
}

function renderIrNodeHtml(node, currentPageId, pageHrefMap, navigation, ctx, indent = "    ", forceModalVisible = false) {
  const showModal = forceModalVisible || Boolean(node?.isModalTarget);
  if (!node || !isNodeVisibleAnywhere(node, showModal)) return "";
  const fx = node.effects || {};
  const attrs = node.attrs || {};
  const revealAttr = fx.scrollReveal && fx.scrollReveal !== "none"
    ? ` data-oak-reveal="${escapeHtml(fx.scrollReveal)}"`
    : "";
  const acornIdAttr = node.isModalTarget ? ` data-oak-acorn-id="${escapeHtml(node.id)}"` : "";
  const customAria = attrs.ariaLabel || node.ariaLabel || "";
  const customAriaAttr = customAria ? ` aria-label="${escapeHtml(customAria)}"` : "";
  const linkHref = node.linkTo && pageHrefMap.get(node.linkTo)
    ? pageHrefMap.get(node.linkTo)
    : (attrs.href || null);

  let inner = "";

  if (isContainerNode(node)) {
    const layoutMode = node.viewStates?.normal?.layout?.mode || "freeform";
    const isStdFreeform = !node.widgetRole && layoutMode === "freeform";
    const visKids = sortNodesForDom((node.children || []).filter(c => isNodeVisibleAnywhere(c, showModal)), isStdFreeform);
    const role = node.widgetRole;

    if (role === "nav") {
      inner = renderNavMarkup(node, currentPageId, pageHrefMap, navigation, indent, ctx, true);
    } else if (role === "accordion" && visKids.length >= 1) {
      const subGroups = visKids.filter(isContainerNode);
      const cls = nodeClassString(node, ["oak-accordion"]);
      if (subGroups.length > 0) {
        const itemsHtml = subGroups.map(ig => {
          const kids = (ig.children || []).filter(isNodeVisibleAnywhere)
            .sort((a, b) => (a.viewStates?.normal?.zIndex || 0) - (b.viewStates?.normal?.zIndex || 0));
          const sumIdx = kids.findIndex(c => ["heading", "button", "text"].includes(c.type));
          const sumEl = sumIdx >= 0 ? kids[sumIdx] : null;
          const bodyHtml = kids
            .filter((_, ki) => ki !== sumIdx)
            .map(k => renderIrNodeHtml(k, currentPageId, pageHrefMap, navigation, ctx, indent + "    "))
            .filter(Boolean)
            .join("\n");
          return `${indent}  <details class="oak-acc-item" name="oak-acc-${node.instanceId}"><summary>${escapeHtml(sumEl?.text || ig.name || "Item")}</summary>\n${bodyHtml}\n${indent}  </details>`;
        });
        inner = `${indent}<div class="${cls}"${acornIdAttr}${revealAttr}>\n${itemsHtml.join("\n")}\n${indent}</div>`;
      } else {
        const pairs = [];
        for (let i = 0; i < visKids.length; i += 2) {
          const t = visKids[i];
          const b = visKids[i + 1] || null;
          pairs.push(`${indent}  <details class="oak-acc-item" name="oak-acc-${node.instanceId}"><summary>${escapeHtml(t.text || t.name)}</summary><p>${escapeHtml(b?.text || "")}</p></details>`);
        }
        inner = `${indent}<div class="${cls}"${acornIdAttr}${revealAttr}>\n${pairs.join("\n")}\n${indent}</div>`;
      }
    } else if (role === "beforeafter" && visKids.length >= 2) {
      ctx.hasBeforeAfter = true;
      const subGroups = visKids.filter(isContainerNode);
      let bImg = null, aImg = null, bLbl = null, aLbl = null;
      if (subGroups.length >= 2) {
        const g0 = collectFlatLeaves(subGroups[0]);
        const g1 = collectFlatLeaves(subGroups[1]);
        bImg = g0.find(x => x.type === "image") || null;
        bLbl = g0.find(x => x.type === "text" || x.type === "heading") || null;
        aImg = g1.find(x => x.type === "image") || null;
        aLbl = g1.find(x => x.type === "text" || x.type === "heading") || null;
      } else {
        bImg = visKids[0];
        aImg = visKids[1];
        bLbl = visKids[2] || null;
        aLbl = visKids[3] || null;
      }
      const cls = nodeClassString(node, ["oak-beforeafter"]);
      inner = `${indent}<div class="${cls}"${acornIdAttr}${revealAttr}>
${indent}  <img class="oak-ba-after" src="${escapeHtml(aImg?.src || "")}" alt="${escapeHtml(aLbl?.text || "After")}" />
${indent}  <div class="oak-ba-before-wrap"><img class="oak-ba-before" src="${escapeHtml(bImg?.src || "")}" alt="${escapeHtml(bLbl?.text || "Before")}" /></div>
${indent}  <input class="oak-ba-range" type="range" min="0" max="100" value="50" aria-label="Comparison slider" />
${indent}  <span class="oak-ba-tag left">${escapeHtml(bLbl?.text || "Before")}</span>
${indent}  <span class="oak-ba-tag right">${escapeHtml(aLbl?.text || "After")}</span>
${indent}</div>`;
    } else if (role === "carousel" && visKids.length >= 1) {
      ctx.hasCarousel = true;
      const subGroups = visKids.filter(isContainerNode);
      let slides = [];
      if (subGroups.length > 0) {
        slides = subGroups.map((sg, idx) => {
          const leaves = collectFlatLeaves(sg);
          const im = leaves.find(x => x.type === "image");
          const hd = leaves.find(x => x.type === "heading");
          const tx = leaves.find(x => x.type === "text");
          return {
            src: im?.src || "",
            title: hd ? (hd.text || "") : (sg.name || `Slide ${idx + 1}`),
            caption: tx ? (tx.text || "") : ""
          };
        });
      } else {
        const imgs = visKids.filter(c => c.type === "image");
        const titles = visKids.filter(c => c.type === "heading");
        const caps = visKids.filter(c => c.type === "text");
        slides = (imgs.length ? imgs : [visKids[0]]).map((im, idx) => ({
          src: im.src || "",
          title: titles[idx] ? (titles[idx].text || "") : im.name,
          caption: caps[idx] ? (caps[idx].text || "") : ""
        }));
      }
      const cls = nodeClassString(node, ["oak-carousel"]);
      inner = `${indent}<div class="${cls}"${acornIdAttr} data-oak-carousel="true"${revealAttr}>
${indent}  <div class="oak-carousel-track">
${slides.map((s, idx) => `${indent}    <figure class="oak-carousel-slide${idx === 0 ? " is-active" : ""}"><img src="${escapeHtml(s.src)}" alt="${escapeHtml(s.title)}" /><figcaption><strong>${escapeHtml(s.title)}</strong><span>${escapeHtml(s.caption)}</span></figcaption></figure>`).join("\n")}
${indent}  </div>
${indent}  <button type="button" class="oak-car-prev" aria-label="Previous slide">&lsaquo;</button>
${indent}  <button type="button" class="oak-car-next" aria-label="Next slide">&rsaquo;</button>
${indent}  <div class="oak-car-dots">${slides.map((_, idx) => `<button type="button" class="oak-car-dot${idx === 0 ? " is-active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`).join("")}</div>
${indent}</div>`;
    } else if (role === "product" && visKids.length >= 2) {
      ctx.hasCommerce = true;
      const meta = attrs.widgetMeta || {};
      const leaves = collectFlatLeaves(node);
      const imgCh = leaves.find(x => x.type === "image");
      const titleCh = leaves.find(x => x.type === "heading");
      const priceCh = leaves.find(x => x.type === "text");
      const selCh = leaves.find(x => x.type === "select");
      const btnCh = leaves.find(x => x.type === "button");
      const pTitle = (titleCh ? titleCh.text : meta.title) || "Product";
      const pPrice = priceCh ? parseFloat(String(priceCh.text || meta.price || 0).replace(/[^0-9.]/g, "")) : Number(meta.price ?? 48);
      const pCurr = meta.currency || "$";
      const pSrc = imgCh?.src || "";
      const variants = (selCh && Array.isArray(selCh.attrs?.options) && selCh.attrs.options.length)
        ? selCh.attrs.options
        : (Array.isArray(meta.variants) ? meta.variants : []);
      const cls = nodeClassString(node, ["oak-product"]);
      inner = `${indent}<article class="${cls}"${acornIdAttr} data-title="${escapeHtml(pTitle)}" data-price="${Number.isFinite(pPrice) ? pPrice : 0}" data-currency="${escapeHtml(pCurr)}" data-checkout="${escapeHtml(meta.checkoutUrl || "")}"${revealAttr}>
${indent}  <img class="oak-product-img" src="${escapeHtml(pSrc)}" alt="${escapeHtml(pTitle)}" />
${indent}  <div class="oak-product-body">
${indent}    <div class="oak-product-head"><h3>${escapeHtml(pTitle)}</h3><span>${escapeHtml(pCurr)}${Number.isFinite(pPrice) ? pPrice : 0}</span></div>
${variants.length ? `${indent}    <select class="oak-product-variant">${variants.map(v => `<option>${escapeHtml(v)}</option>`).join("")}</select>\n` : ""}${indent}    <button type="button" class="oak-product-add">${escapeHtml(btnCh ? btnCh.text : "Add to Bag")}</button>
${indent}  </div>
${indent}</article>`;
    } else if (role === "tabs" && visKids.length >= 1) {
      const subGroups = visKids.filter(isContainerNode);
      const tabsData = subGroups.length > 0
        ? subGroups.map((tg, idx) => {
            const kids = (tg.children || []).filter(isNodeVisibleAnywhere)
              .sort((a, b) => (a.viewStates?.normal?.zIndex || 0) - (b.viewStates?.normal?.zIndex || 0));
            const hIdx = kids.findIndex(c => ["heading", "button"].includes(c.type));
            const lbl = hIdx >= 0 ? (kids[hIdx].text || tg.name) : (tg.name || `Tab ${idx + 1}`);
            const bodyKids = hIdx >= 0 ? kids.filter((_, ki) => ki !== hIdx) : kids;
            return { label: lbl, bodyKids: bodyKids.length ? bodyKids : kids };
          })
        : visKids.map((k, idx) => ({ label: k.name || `Tab ${idx + 1}`, bodyKids: [k] }));
      const tabBtnsHtml = tabsData.map((td, idx) =>
        `${indent}    <button type="button" role="tab" class="oak-tab-btn${idx === 0 ? " is-active" : ""}" aria-selected="${idx === 0 ? "true" : "false"}" tabindex="${idx === 0 ? "0" : "-1"}" data-tab-idx="${idx}">${escapeHtml(td.label)}</button>`
      ).join("\n");
      const panelsHtml = tabsData.map((td, idx) => {
        const body = td.bodyKids
          .map(k => renderIrNodeHtml(k, currentPageId, pageHrefMap, navigation, ctx, indent + "    "))
          .filter(Boolean)
          .join("\n");
        return `${indent}  <div role="tabpanel" class="oak-tab-panel${idx === 0 ? " is-active" : ""}" data-tab-panel="${idx}"${idx === 0 ? "" : " hidden"}>\n${body}\n${indent}  </div>`;
      }).join("\n");
      const cls = nodeClassString(node, ["oak-tabs"]);
      inner = `${indent}<div class="${cls}"${acornIdAttr} data-oak-tabs="true"${revealAttr}>\n${indent}  <div class="oak-tab-list" role="tablist">\n${tabBtnsHtml}\n${indent}  </div>\n${panelsHtml}\n${indent}</div>`;
    } else if (role === "pricing" && visKids.length >= 1) {
      const cardsHtml = visKids.map(cardNode => {
        const cHtml = renderIrNodeHtml(cardNode, currentPageId, pageHrefMap, navigation, ctx, indent + "  ");
        return `${indent}  <div class="oak-pricing-card">\n${cHtml}\n${indent}  </div>`;
      }).join("\n");
      const cls = nodeClassString(node, ["oak-pricing"]);
      inner = `${indent}<section class="${cls}"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${revealAttr}>\n${cardsHtml}\n${indent}</section>`;
    } else if (role === "testimonials" && visKids.length >= 1) {
      const cardsHtml = visKids.map(cardNode => {
        const cHtml = renderIrNodeHtml(cardNode, currentPageId, pageHrefMap, navigation, ctx, indent + "  ");
        return `${indent}  <div class="oak-testimonial-card">\n${cHtml}\n${indent}  </div>`;
      }).join("\n");
      const cls = nodeClassString(node, ["oak-testimonials"]);
      inner = `${indent}<section class="${cls}"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${revealAttr}>\n${cardsHtml}\n${indent}</section>`;
    } else if (role === "countdown") {
      const targetIso = node.targetDate || "2027-01-01T00:00";
      const leaves = collectFlatLeaves(node);
      const titleLeaf = leaves.find(x => x.type === "heading");
      const unitBoxes = visKids.filter(isContainerNode);
      const labels = unitBoxes.length >= 4
        ? unitBoxes.slice(0, 4).map(ug => collectFlatLeaves(ug).find(x => x.type === "text")?.text || ug.name)
        : ["Days", "Hours", "Minutes", "Seconds"];
      const cls = nodeClassString(node, ["oak-countdown"]);
      inner = `${indent}<section class="${cls}"${acornIdAttr} data-oak-countdown="${escapeHtml(targetIso)}" aria-label="${escapeHtml(customAria || node.name)}"${revealAttr}>
${titleLeaf ? `${indent}  <div class="oak-cd-title">${escapeHtml(titleLeaf.text || "")}</div>\n` : ""}${indent}  <div class="oak-cd-grid">
${labels.map((lb, idx) => `${indent}    <div class="oak-cd-box"><span class="oak-cd-val" data-cd-idx="${idx}">00</span><span class="oak-cd-lbl">${escapeHtml(lb)}</span></div>`).join("\n")}
${indent}  </div>
${indent}</section>`;
    } else if (role === "alert") {
      const kidsHtml = visKids
        .map(c => renderIrNodeHtml(c, currentPageId, pageHrefMap, navigation, ctx, indent + "  "))
        .filter(Boolean)
        .join("\n");
      const cls = nodeClassString(node, ["oak-alert"]);
      inner = `${indent}<div class="${cls}"${acornIdAttr} role="alert"${revealAttr}>\n${kidsHtml}\n${indent}</div>`;
    } else {
      const isForm = containerHasInputs(node) || Boolean(node.formAction);
      const childCtx = isForm ? { ...ctx, inForm: true } : ctx;
      const childrenHtml = visKids
        .map(c => renderIrNodeHtml(c, currentPageId, pageHrefMap, navigation, childCtx, indent + "  ", showModal))
        .filter(Boolean)
        .join("\n");
      Object.assign(ctx, childCtx, { inForm: ctx.inForm });
      if (isForm) {
        ctx.hasForms = true;
        const actionAttr = node.formAction ? ` action="${escapeHtml(node.formAction)}"` : ' data-oak-inline-form="true"';
        const methodAttr = ` method="${escapeHtml(node.formMethod || "POST")}"`;
        const successMsg = escapeHtml(node.formSuccessMsg || "Thank you! Submission received.");
        const cls = nodeClassString(node, ["oak-form"]);
        inner = `${indent}<form class="${cls}"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${actionAttr}${methodAttr}${revealAttr}>\n${childrenHtml}\n${indent}  <div class="oak-form-status" role="status" aria-live="polite" style="display:none;">${successMsg}</div>\n${indent}</form>`;
      } else {
        const vsNorm = node.viewStates?.normal || {};
        const fallbackTag = (vsNorm.y || 0) <= 24 && (vsNorm.width || 0) >= 600
          ? "header"
          : (node.isModalTarget && !vsNorm.visible ? "dialog" : "section");
        const tag = SEMANTIC_CONTAINER_TAGS.has(node.semanticTag) ? node.semanticTag : fallbackTag;
        const cls = nodeClassString(node, [tag === "dialog" ? "oak-dialog" : ""]);
        inner = `${indent}<${tag} class="${cls}"${acornIdAttr} aria-label="${escapeHtml(customAria || node.name)}"${revealAttr}>\n${childrenHtml}\n${indent}</${tag}>`;
      }
    }
  } else if (node.type === "nav") {
    inner = renderNavMarkup(node, currentPageId, pageHrefMap, navigation, indent, ctx, false);
  } else if (node.type === "heading") {
    const hTag = /^h[1-6]$/.test(attrs.headingLevel) ? attrs.headingLevel : "h1";
    const cls = nodeClassString(node);
    inner = `${indent}<${hTag} class="${cls}"${acornIdAttr}${customAriaAttr}${revealAttr}>${escapeHtml(node.text || "Heading")}</${hTag}>`;
  } else if (node.type === "text") {
    inner = `${indent}<p class="${nodeClassString(node)}"${acornIdAttr}${customAriaAttr}${revealAttr}>${formatRichInlineText(node.text || "")}</p>`;
  } else if (node.type === "navlink") {
    const href = attrs.downloadUrl || linkHref || "#";
    const dlAttr = attrs.downloadUrl ? " download" : "";
    const tgtAttr = attrs.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
    inner = `${indent}<a class="${nodeClassString(node, ["oak-link"])}"${acornIdAttr} href="${escapeHtml(href)}"${dlAttr}${tgtAttr}${customAriaAttr}${revealAttr}>${escapeHtml(node.text || "Link")}</a>`;
  } else if (node.type === "list") {
    const items = (node.text || "Item 1\nItem 2\nItem 3").split("\n").filter(Boolean);
    inner = `${indent}<ul class="${nodeClassString(node)}"${acornIdAttr}${customAriaAttr}${revealAttr}>\n${items.map(it => `${indent}  <li>${escapeHtml(it)}</li>`).join("\n")}\n${indent}</ul>`;
  } else if (node.type === "quote") {
    inner = `${indent}<blockquote class="${nodeClassString(node)}"${acornIdAttr}${customAriaAttr}${revealAttr}>${formatRichInlineText(node.text || "")}</blockquote>`;
  } else if (node.type === "code") {
    inner = `${indent}<pre class="${nodeClassString(node)}"${acornIdAttr}${customAriaAttr}${revealAttr}><code>${escapeHtml(node.text || "")}</code></pre>`;
  } else if (node.type === "shape" || node.type === "circle") {
    inner = `${indent}<div class="${nodeClassString(node, ["oak-shape"])}"${acornIdAttr}${customAria ? customAriaAttr : ' aria-hidden="true"'}${revealAttr}></div>`;
  } else if (node.type === "line") {
    inner = `${indent}<hr class="${nodeClassString(node, ["oak-divider"])}"${acornIdAttr}${customAriaAttr}${revealAttr} />`;
  } else if (node.type === "svg") {
    inner = `${indent}<div class="${nodeClassString(node, ["oak-svg"])}"${acornIdAttr}${customAriaAttr}${revealAttr}>${sanitizeStaticSvg(attrs.svgMarkup)}</div>`;
  } else if (node.type === "image") {
    const isLb = attrs.onClickAction === "lightbox";
    if (isLb) ctx.hasLightbox = true;
    const lbAttr = isLb ? ` data-oak-lightbox="true" data-caption="${escapeHtml(attrs.caption || "")}" tabindex="0" role="button"` : "";
    const cls = nodeClassString(node, ["oak-img", isLb ? "oak-lb-trigger" : ""]);
    inner = `${indent}<img class="${cls}"${acornIdAttr} src="${escapeHtml(node.src || "")}" alt="${escapeHtml(node.alt || node.name || "Image")}"${lbAttr}${revealAttr} />`;
  } else if (node.type === "video") {
    inner = node.src
      ? `${indent}<video class="${nodeClassString(node)}"${acornIdAttr} src="${escapeHtml(node.src)}" controls${revealAttr}></video>`
      : `${indent}<div class="${nodeClassString(node, ["oak-media-placeholder"])}"${acornIdAttr}${revealAttr}>Video</div>`;
  } else if (node.type === "audio") {
    inner = `${indent}<audio class="${nodeClassString(node)}"${acornIdAttr} ${node.src ? `src="${escapeHtml(node.src)}" ` : ""}controls${revealAttr}></audio>`;
  } else if (node.type === "iframe") {
    inner = `${indent}<iframe class="${nodeClassString(node)}"${acornIdAttr} src="${escapeHtml(node.src || "about:blank")}" title="${escapeHtml(node.name || "Embed")}"${revealAttr}></iframe>`;
  } else if (node.type === "textarea") {
    const req = attrs.required ? " required" : "";
    const dis = attrs.disabled ? " disabled" : "";
    inner = `${indent}<textarea class="${nodeClassString(node, ["oak-input"])}"${acornIdAttr} placeholder="${escapeHtml(attrs.placeholder || "Write a message...")}"${req}${dis}${revealAttr}></textarea>`;
  } else if (["textbox", "email", "password", "number", "date"].includes(node.type)) {
    const htmlType = node.type === "textbox" ? "text" : node.type;
    const req = attrs.required ? " required" : "";
    const dis = attrs.disabled ? " disabled" : "";
    inner = `${indent}<input class="${nodeClassString(node, ["oak-input"])}"${acornIdAttr} type="${htmlType}" placeholder="${escapeHtml(attrs.placeholder || "")}"${req}${dis}${revealAttr} />`;
  } else if (node.type === "checkbox" || node.type === "radio") {
    const req = attrs.required ? " required" : "";
    const dis = attrs.disabled ? " disabled" : "";
    inner = `${indent}<label class="${nodeClassString(node, ["oak-check"])}"${acornIdAttr}${revealAttr}><input type="${node.type}"${req}${dis} /> <span>${escapeHtml(node.text || "Option")}</span></label>`;
  } else if (node.type === "select") {
    const req = attrs.required ? " required" : "";
    const dis = attrs.disabled ? " disabled" : "";
    const opts = Array.isArray(attrs.options) && attrs.options.length ? attrs.options : [node.text || "Select option..."];
    inner = `${indent}<select class="${nodeClassString(node, ["oak-input"])}"${acornIdAttr}${req}${dis}${revealAttr}>${opts.map(o => `<option>${escapeHtml(o)}</option>`).join("")}</select>`;
  } else if (node.type === "range") {
    const dis = attrs.disabled ? " disabled" : "";
    inner = `${indent}<input class="${nodeClassString(node)}"${acornIdAttr} type="range"${dis}${revealAttr} />`;
  } else if (node.type === "button") {
    const variant = attrs.buttonVariant || "solid";
    const action = attrs.onClickAction || "none";
    const actAttr = action !== "none" ? ` data-oak-btn-action="${escapeHtml(action)}"` : "";
    const targetId = attrs.targetAcornId || "";
    const modalAttr = action === "toggle-modal" && targetId ? ` data-oak-target="${escapeHtml(targetId)}"` : "";
    const btnCls = nodeClassString(node, ["oak-btn", `oak-btn--${variant}`]);
    const iconHtml = variant === "icon" ? `<span class="oak-btn-icon">${escapeHtml(attrs.icon || "✦")}</span> ` : "";
    if (attrs.downloadUrl) {
      inner = `${indent}<a class="${btnCls}"${acornIdAttr} href="${escapeHtml(attrs.downloadUrl)}" download${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(node.text || "Download")}</a>`;
    } else if (linkHref && !["toggle-theme", "dismiss-parent", "submit-form", "toggle-modal"].includes(action)) {
      const tgtAttr = attrs.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : "";
      inner = `${indent}<a class="${btnCls}"${acornIdAttr} href="${escapeHtml(linkHref)}"${tgtAttr}${actAttr}${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(node.text || "Button")}</a>`;
    } else {
      const dis = attrs.disabled ? " disabled" : "";
      const btnType = (variant === "submit" || action === "submit-form" || ctx.inForm) ? "submit" : "button";
      inner = `${indent}<button class="${btnCls}"${acornIdAttr} type="${btnType}"${dis}${actAttr}${modalAttr}${customAriaAttr}${revealAttr}>${iconHtml}${escapeHtml(node.text || "Button")}</button>`;
    }
  } else if (node.type === "table") {
    const cols = attrs.columns || ["Col 1", "Col 2", "Col 3"];
    const rows = attrs.rows || [["Cell", "Cell", "Cell"]];
    const theme = attrs.tableTheme || "minimal";
    const cls = nodeClassString(node, ["oak-table", `oak-table--${theme}`]);
    inner = `${indent}<table class="${cls}"${acornIdAttr}${revealAttr}>\n${indent}  <thead><tr>${cols.map(c => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>\n${indent}  <tbody>${rows.map(r => `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>\n${indent}</table>`;
  } else if (node.type === "accordion") {
    const items = Array.isArray(attrs.items) ? attrs.items : [];
    const cls = nodeClassString(node, ["oak-accordion"]);
    inner = `${indent}<div class="${cls}"${acornIdAttr}${revealAttr}>\n${items.map(it => `${indent}  <details class="oak-acc-item" name="oak-acc-${node.instanceId}"><summary>${escapeHtml(it.title)}</summary><p>${escapeHtml(it.body)}</p></details>`).join("\n")}\n${indent}</div>`;
  } else if (node.type === "beforeafter") {
    ctx.hasBeforeAfter = true;
    const cls = nodeClassString(node, ["oak-beforeafter"]);
    inner = `${indent}<div class="${cls}"${acornIdAttr}${revealAttr}>
${indent}  <img class="oak-ba-after" src="${escapeHtml(attrs.afterSrc || "")}" alt="${escapeHtml(attrs.afterLabel || "After")}" />
${indent}  <div class="oak-ba-before-wrap"><img class="oak-ba-before" src="${escapeHtml(attrs.beforeSrc || "")}" alt="${escapeHtml(attrs.beforeLabel || "Before")}" /></div>
${indent}  <input class="oak-ba-range" type="range" min="0" max="100" value="50" aria-label="Comparison slider" />
${indent}  <span class="oak-ba-tag left">${escapeHtml(attrs.beforeLabel || "Before")}</span>
${indent}  <span class="oak-ba-tag right">${escapeHtml(attrs.afterLabel || "After")}</span>
${indent}</div>`;
  } else if (node.type === "carousel") {
    ctx.hasCarousel = true;
    const slides = Array.isArray(attrs.slides) && attrs.slides.length ? attrs.slides : [{ src: "", title: "Slide", caption: "" }];
    const cls = nodeClassString(node, ["oak-carousel"]);
    inner = `${indent}<div class="${cls}"${acornIdAttr} data-oak-carousel="true"${revealAttr}>
${indent}  <div class="oak-carousel-track">
${slides.map((s, idx) => `${indent}    <figure class="oak-carousel-slide${idx === 0 ? " is-active" : ""}"><img src="${escapeHtml(s.src || "")}" alt="${escapeHtml(s.title || "Slide")}" /><figcaption><strong>${escapeHtml(s.title || "")}</strong><span>${escapeHtml(s.caption || "")}</span></figcaption></figure>`).join("\n")}
${indent}  </div>
${indent}  <button type="button" class="oak-car-prev" aria-label="Previous slide">&lsaquo;</button>
${indent}  <button type="button" class="oak-car-next" aria-label="Next slide">&rsaquo;</button>
${indent}  <div class="oak-car-dots">${slides.map((_, idx) => `<button type="button" class="oak-car-dot${idx === 0 ? " is-active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`).join("")}</div>
${indent}</div>`;
  } else if (node.type === "themetoggle") {
    ctx.hasThemeToggle = true;
    inner = `${indent}<button type="button" class="${nodeClassString(node, ["oak-theme-toggle"])}"${acornIdAttr} data-oak-theme-toggle="true"${revealAttr}>&#9790; ${escapeHtml(node.text || "Dark Mode")}</button>`;
  } else if (node.type === "product") {
    ctx.hasCommerce = true;
    const variants = Array.isArray(attrs.variants) ? attrs.variants : [];
    const cls = nodeClassString(node, ["oak-product"]);
    inner = `${indent}<article class="${cls}"${acornIdAttr} data-title="${escapeHtml(attrs.title || "Product")}" data-price="${Number(attrs.price ?? 0)}" data-currency="${escapeHtml(attrs.currency || "$")}" data-checkout="${escapeHtml(attrs.checkoutUrl || "")}"${revealAttr}>
${indent}  <img class="oak-product-img" src="${escapeHtml(node.src || "")}" alt="${escapeHtml(attrs.title || "Product")}" />
${indent}  <div class="oak-product-body">
${indent}    <div class="oak-product-head"><h3>${escapeHtml(attrs.title || "Product")}</h3><span>${escapeHtml(attrs.currency || "$")}${Number(attrs.price ?? 0)}</span></div>
${variants.length ? `${indent}    <select class="oak-product-variant">${variants.map(v => `<option>${escapeHtml(v)}</option>`).join("")}</select>\n` : ""}${indent}    <button type="button" class="oak-product-add">Add to Bag</button>
${indent}  </div>
${indent}</article>`;
  }

  if (linkHref && !["navlink", "button", "nav"].includes(node.type) && attrs.onClickAction !== "lightbox") {
    return `${indent}<a class="oak-link-wrap" href="${escapeHtml(linkHref)}">\n${inner}\n${indent}</a>`;
  }
  return inner;
}

/** Minimal progressive-enhancement runtime (`oak.js`). */
export function buildOakRuntimeJs() {
  return [
    "// Compiled by Oak Compiler v1 — Progressive Enhancement Runtime",
    "(function () {",
    "  function setDarkTheme(dark) {",
    "    document.documentElement.classList.toggle('oak-dark', dark);",
    "    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');",
    "    try { localStorage.setItem('oak-theme', dark ? 'dark' : 'light'); } catch (_) {}",
    "  }",
    "  try {",
    "    if (localStorage.getItem('oak-theme') === 'dark') setDarkTheme(true);",
    "  } catch (_) {}",
    "",
    "  function closeNavDrawer(nav) {",
    "    if (!nav) return;",
    "    var drawer = nav.querySelector('.oak-nav-drawer');",
    "    var btn = nav.querySelector('.oak-nav-toggle');",
    "    if (drawer) {",
    "      if (drawer.open && drawer.close) drawer.close();",
    "      drawer.classList.remove('is-open');",
    "    }",
    "    nav.classList.remove('is-open');",
    "    if (btn) btn.setAttribute('aria-expanded', 'false');",
    "  }",
    "  document.querySelectorAll('.oak-nav').forEach(function (nav) {",
    "    var drawer = nav.querySelector('.oak-nav-drawer');",
    "    var btn = nav.querySelector('.oak-nav-toggle');",
    "    var closeBtn = nav.querySelector('.oak-nav-drawer-close');",
    "    var searchBtn = nav.querySelector('.oak-nav-search-btn');",
    "    var searchInput = nav.querySelector('.oak-nav-search-input');",
    "    var searchForm = nav.querySelector('.oak-nav-search-form');",
    "    if (drawer) {",
    "      drawer.addEventListener('close', function () {",
    "        drawer.classList.remove('is-open');",
    "        nav.classList.remove('is-open');",
    "        if (btn) btn.setAttribute('aria-expanded', 'false');",
    "      });",
    "      drawer.addEventListener('click', function (e) {",
    "        if (e.target === drawer && drawer.open) {",
    "          var r = drawer.getBoundingClientRect();",
    "          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {",
    "            drawer.close();",
    "          }",
    "        }",
    "      });",
    "    }",
    "    if (btn && drawer) {",
    "      btn.addEventListener('click', function () {",
    "        var isOpen = Boolean(drawer.open || drawer.classList.contains('is-open'));",
    "        if (isOpen) { closeNavDrawer(nav); return; }",
    "        nav.classList.remove('is-search-open');",
    "        if (searchBtn) searchBtn.setAttribute('aria-expanded', 'false');",
    "        if (drawer.showModal && !drawer.open) drawer.showModal();",
    "        else drawer.classList.add('is-open');",
    "        nav.classList.add('is-open');",
    "        btn.setAttribute('aria-expanded', 'true');",
    "      });",
    "    }",
    "    if (closeBtn) {",
    "      closeBtn.addEventListener('click', function () { closeNavDrawer(nav); });",
    "    }",
    "    if (searchBtn) {",
    "      searchBtn.addEventListener('click', function () {",
    "        var open = nav.classList.toggle('is-search-open');",
    "        searchBtn.setAttribute('aria-expanded', open ? 'true' : 'false');",
    "        if (open && searchInput && searchInput.focus) searchInput.focus();",
    "      });",
    "    }",
    "    if (searchForm && !searchForm.getAttribute('action')) {",
    "      searchForm.addEventListener('submit', function (e) { e.preventDefault(); });",
    "    }",
    "    var bp = nav.getAttribute('data-oak-collapse-at');",
    "    if (bp && window.matchMedia) {",
    "      var mq = window.matchMedia('(min-width: ' + (Number(bp) + 1) + 'px)');",
    "      var onBp = function (ev) { if (ev.matches) { closeNavDrawer(nav); nav.classList.remove('is-search-open'); if (searchBtn) searchBtn.setAttribute('aria-expanded', 'false'); } };",
    "      if (mq.addEventListener) mq.addEventListener('change', onBp);",
    "      else if (mq.addListener) mq.addListener(onBp);",
    "      onBp(mq);",
    "    }",
    "  });",
    "  document.querySelectorAll('[popovertarget]').forEach(function (btn) {",
    "    var target = document.getElementById(btn.getAttribute('popovertarget'));",
    "    if (!target) return;",
    "    var syncPop = function (e) {",
    "      var open = e.newState === 'open';",
    "      btn.setAttribute('aria-expanded', open ? 'true' : 'false');",
    "      if (open && typeof window !== 'undefined' && window.requestAnimationFrame) {",
    "        window.requestAnimationFrame(function () {",
    "          var br = btn.getBoundingClientRect();",
    "          var pr = target.getBoundingClientRect();",
    "          if (Math.abs(pr.top - br.bottom) > 120 || pr.left > br.right + 120) {",
    "            target.style.inset = 'auto';",
    "            target.style.top = Math.round(br.bottom + 4) + 'px';",
    "            target.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - Math.max(pr.width, 160) - 8, br.left))) + 'px';",
    "          }",
    "        });",
    "      }",
    "    };",
    "    target.addEventListener('beforetoggle', syncPop);",
    "    target.addEventListener('toggle', syncPop);",
    "    if (typeof btn.popoverTargetElement === 'undefined') {",
    "      btn.addEventListener('click', function () {",
    "        var open = target.classList.toggle('is-open');",
    "        btn.setAttribute('aria-expanded', open ? 'true' : 'false');",
    "      });",
    "    }",
    "  });",
    "  document.addEventListener('keydown', function (e) {",
    "    if (e.key === 'Escape') {",
    "      document.querySelectorAll('.oak-nav').forEach(closeNavDrawer);",
    "      document.querySelectorAll('.oak-target-modal-open').forEach(function (m) { m.classList.remove('oak-target-modal-open'); });",
    "      var tb = document.getElementById('oak-target-backdrop'); if (tb) tb.classList.remove('open');",
    "      var lb = document.getElementById('oak-lightbox'); if (lb) { if (lb.close) lb.close(); lb.classList.remove('open'); }",
    "    }",
    "  });",
    "",
    "  document.querySelectorAll('form[data-oak-inline-form]').forEach(function (form) {",
    "    form.addEventListener('submit', function (e) {",
    "      e.preventDefault();",
    "      if (!form.checkValidity()) { form.reportValidity(); return; }",
    "      var st = form.querySelector('.oak-form-status');",
    "      if (st) st.style.display = 'block';",
    "    });",
    "  });",
    "",
    "  if ('IntersectionObserver' in window) {",
    "    var rev = document.querySelectorAll('[data-oak-reveal]');",
    "    var io = new IntersectionObserver(function (entries) {",
    "      entries.forEach(function (en) { if (en.isIntersecting) en.target.classList.add('is-revealed'); });",
    "    }, { threshold: 0.1 });",
    "    rev.forEach(function (el) { io.observe(el); });",
    "  }",
    "",
    "  (function () {",
    "    var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-oak-lightbox]'));",
    "    var lb = document.getElementById('oak-lightbox');",
    "    if (!lb || !triggers.length) return;",
    "    var idx = 0;",
    "    function show(i) {",
    "      idx = (i + triggers.length) % triggers.length;",
    "      var img = document.getElementById('oak-lb-img');",
    "      img.src = triggers[idx].getAttribute('src') || '';",
    "      img.alt = triggers[idx].getAttribute('alt') || '';",
    "      document.getElementById('oak-lb-caption').textContent = triggers[idx].getAttribute('data-caption') || '';",
    "      if (lb.showModal && !lb.open) lb.showModal();",
    "      lb.classList.add('open');",
    "    }",
    "    function hide() { if (lb.close && lb.open) lb.close(); lb.classList.remove('open'); }",
    "    triggers.forEach(function (t, i) { t.addEventListener('click', function () { show(i); }); });",
    "    var prevBtn = document.getElementById('oak-lb-prev'); if (prevBtn) prevBtn.onclick = function () { show(idx - 1); };",
    "    var nextBtn = document.getElementById('oak-lb-next'); if (nextBtn) nextBtn.onclick = function () { show(idx + 1); };",
    "    var closeBtn = document.getElementById('oak-lb-close'); if (closeBtn) closeBtn.onclick = hide;",
    "  })();",
    "",
    "  document.querySelectorAll('.oak-beforeafter').forEach(function (ba) {",
    "    var rng = ba.querySelector('.oak-ba-range');",
    "    var wrap = ba.querySelector('.oak-ba-before-wrap');",
    "    if (rng && wrap) rng.addEventListener('input', function () { wrap.style.inset = '0 ' + (100 - Number(rng.value)) + '% 0 0'; });",
    "  });",
    "",
    "  document.querySelectorAll('[data-oak-carousel]').forEach(function (car) {",
    "    var track = car.querySelector('.oak-carousel-track');",
    "    var slides = car.querySelectorAll('.oak-carousel-slide');",
    "    var dots = car.querySelectorAll('.oak-car-dot');",
    "    var cur = 0;",
    "    function go(n) {",
    "      if (!slides.length) return;",
    "      cur = (n + slides.length) % slides.length;",
    "      if (track && track.scrollTo) track.scrollTo({ left: cur * track.clientWidth, behavior: 'smooth' });",
    "      slides.forEach(function (s, i) { s.classList.toggle('is-active', i === cur); });",
    "      dots.forEach(function (d, i) { d.classList.toggle('is-active', i === cur); });",
    "    }",
    "    var prev = car.querySelector('.oak-car-prev'); var next = car.querySelector('.oak-car-next');",
    "    if (prev) prev.onclick = function () { go(cur - 1); };",
    "    if (next) next.onclick = function () { go(cur + 1); };",
    "    dots.forEach(function (d, i) { d.onclick = function () { go(i); }; });",
    "  });",
    "",
    "  document.querySelectorAll('[data-oak-theme-toggle]').forEach(function (btn) {",
    "    btn.addEventListener('click', function () { setDarkTheme(!document.documentElement.classList.contains('oak-dark')); });",
    "  });",
    "  document.querySelectorAll('[data-oak-btn-action]').forEach(function (btn) {",
    "    btn.addEventListener('click', function () {",
    "      var act = btn.getAttribute('data-oak-btn-action');",
    "      if (act === 'toggle-theme') setDarkTheme(!document.documentElement.classList.contains('oak-dark'));",
    "      else if (act === 'dismiss-parent') {",
    "        var host = btn.closest('.oak-alert, dialog, [data-oak-acorn-id], section, article, aside, form') || btn.parentElement;",
    "        if (host) {",
    "          if (host.tagName === 'DIALOG' && host.close) host.close();",
    "          else if (host.classList.contains('oak-target-modal-open')) {",
    "            host.classList.remove('oak-target-modal-open');",
    "            var bdClose = document.getElementById('oak-target-backdrop'); if (bdClose) bdClose.classList.remove('open');",
    "          } else host.style.display = 'none';",
    "        }",
    "      } else if (act === 'toggle-modal') {",
    "        var tid = btn.getAttribute('data-oak-target');",
    "        var tgt = tid ? document.querySelector('[data-oak-acorn-id=\"' + tid + '\"]') : null;",
    "        var bd = document.getElementById('oak-target-backdrop');",
    "        if (tgt) {",
    "          if (tgt.tagName === 'DIALOG' && tgt.showModal) {",
    "            if (tgt.open) tgt.close(); else tgt.showModal();",
    "          } else {",
    "            var willOpen = !tgt.classList.contains('oak-target-modal-open');",
    "            tgt.classList.toggle('oak-target-modal-open', willOpen);",
    "            if (bd) bd.classList.toggle('open', willOpen);",
    "          }",
    "        }",
    "      }",
    "    });",
    "  });",
    "  var tBackdrop = document.getElementById('oak-target-backdrop');",
    "  if (tBackdrop) {",
    "    tBackdrop.addEventListener('click', function () {",
    "      document.querySelectorAll('.oak-target-modal-open').forEach(function (m) { m.classList.remove('oak-target-modal-open'); });",
    "      tBackdrop.classList.remove('open');",
    "    });",
    "  }",
    "",
    "  document.querySelectorAll('[data-oak-tabs]').forEach(function (tabs) {",
    "    var btns = Array.prototype.slice.call(tabs.querySelectorAll('.oak-tab-btn'));",
    "    var panels = Array.prototype.slice.call(tabs.querySelectorAll('.oak-tab-panel'));",
    "    function activateTab(idx, shouldFocus) {",
    "      if (!btns.length) return;",
    "      var targetIdx = (idx + btns.length) % btns.length;",
    "      btns.forEach(function (x, i) {",
    "        var active = i === targetIdx;",
    "        x.classList.toggle('is-active', active);",
    "        x.setAttribute('aria-selected', active ? 'true' : 'false');",
    "        x.setAttribute('tabindex', active ? '0' : '-1');",
    "      });",
    "      panels.forEach(function (p, i) {",
    "        var active = i === targetIdx;",
    "        p.classList.toggle('is-active', active);",
    "        p.hidden = !active;",
    "      });",
    "      if (shouldFocus && btns[targetIdx] && btns[targetIdx].focus) btns[targetIdx].focus();",
    "    }",
    "    btns.forEach(function (b, idx) {",
    "      b.addEventListener('click', function () { activateTab(idx, false); });",
    "      b.addEventListener('keydown', function (e) {",
    "        var next = null;",
    "        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = idx + 1;",
    "        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = idx - 1;",
    "        else if (e.key === 'Home') next = 0;",
    "        else if (e.key === 'End') next = btns.length - 1;",
    "        if (next !== null) { e.preventDefault(); activateTab(next, true); }",
    "      });",
    "    });",
    "  });",
    "",
    "  document.querySelectorAll('[data-oak-countdown]').forEach(function (cd) {",
    "    var tgt = cd.getAttribute('data-oak-countdown');",
    "    var nums = cd.querySelectorAll('.oak-cd-val');",
    "    function tick() {",
    "      var diff = Math.max(0, new Date(tgt).getTime() - Date.now());",
    "      var vals = [Math.floor(diff / 86400000), Math.floor((diff % 86400000) / 3600000), Math.floor((diff % 3600000) / 60000), Math.floor((diff % 60000) / 1000)];",
    "      nums.forEach(function (n, i) { n.textContent = String(vals[i] || 0).padStart(2, '0'); });",
    "    }",
    "    tick(); setInterval(tick, 1000);",
    "  });",
    "",
    "  (function () {",
    "    var drawer = document.getElementById('oak-bag-drawer');",
    "    if (!drawer) return;",
    "    var bag = [];",
    "    function draw() {",
    "      var total = bag.reduce(function (s, b) { return s + b.price * b.qty; }, 0);",
    "      drawer.innerHTML = '<div><strong>Bag (' + bag.length + ')</strong> <button type=\"button\" id=\"oak-bag-x\">Close</button></div>' + bag.map(function (b) { return '<div>' + b.title + ' × ' + b.qty + '</div>'; }).join('') + '<div><strong>Subtotal: $' + total.toFixed(2) + '</strong></div>';",
    "      var closeBag = drawer.querySelector('#oak-bag-x');",
    "      if (closeBag) closeBag.onclick = function () { drawer.classList.remove('open'); };",
    "    }",
    "    document.querySelectorAll('.oak-product-add').forEach(function (btn) {",
    "      btn.addEventListener('click', function () {",
    "        var card = btn.closest('.oak-product');",
    "        bag.push({ title: card.getAttribute('data-title'), price: Number(card.getAttribute('data-price') || 0), qty: 1 });",
    "        draw(); drawer.classList.add('open');",
    "      });",
    "    });",
    "  })();",
    "})();"
  ].join("\n") + "\n";
}

/**
 * Stage 3b of the Oak Compiler:
 * Emit semantic HTML5 per PAGE plus the minimal progressive-enhancement runtime (`oak.js`).
 */
export function emitPagesAndRuntime(ir) {
  const pageHrefMap = new Map((ir.pages || []).map(p => [p.id, p.filename]));
  const siteCode = ir.customCode || { head: "", body: "" };
  const js = buildOakRuntimeJs();

  const compiledPages = (ir.pages || []).map((page) => {
    const navHtml = (!page.hasNavAcorn && (ir.pages || []).length > 1)
      ? `  <nav class="oak-site-nav" aria-label="Site navigation">\n${ir.pages.map(p => {
          const href = pageHrefMap.get(p.id);
          const isCur = p.id === page.id;
          return `    <a href="${escapeHtml(href)}"${isCur ? ' class="active" aria-current="page"' : ""}>${escapeHtml(p.name)}</a>`;
        }).join("\n")}\n  </nav>\n`
      : "";

    const ctx = {
      hasLightbox: false,
      hasForms: false,
      hasBeforeAfter: false,
      hasCarousel: false,
      hasThemeToggle: false,
      hasCommerce: false,
      inForm: false
    };

    const bodyNodes = sortNodesForDom((page.children || []).filter(isNodeVisibleAnywhere), true, ir.navigation)
      .map(c => renderIrNodeHtml(c, page.id, pageHrefMap, ir.navigation, ctx, "    "))
      .filter(Boolean)
      .join("\n");

    const seoTitle = page.seo?.title || `${page.name} — ${(ir.projectName || "oak Site").replace(/\.oak$/i, "")}`;
    const seoDesc = page.seo?.description || "";
    const ogImg = page.seo?.ogImage || "";
    const favImg = page.seo?.favicon || "";
    const canonicalUrl = page.seo?.canonicalUrl || "";
    const jsonLdType = page.seo?.jsonLdType || "none";
    const pageLang = page.seo?.lang || "en";

    const jsonLdTag = jsonLdType && jsonLdType !== "none" && JSON_LD_PRESETS.includes(jsonLdType)
      ? `  <script type="application/ld+json">${JSON.stringify({
          "@context": "https://schema.org",
          "@type": jsonLdType,
          name: seoTitle,
          ...(seoDesc ? { description: seoDesc } : {}),
          ...(canonicalUrl ? { url: canonicalUrl } : {})
        }).replace(/</g, "\\u003c")}</script>`
      : "";

    const metaTags = [
      seoDesc ? `  <meta name="description" content="${escapeHtml(seoDesc)}" />` : "",
      page.seo?.noindex ? `  <meta name="robots" content="noindex, nofollow" />` : "",
      canonicalUrl ? `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : "",
      `  <meta property="og:title" content="${escapeHtml(seoTitle)}" />`,
      seoDesc ? `  <meta property="og:description" content="${escapeHtml(seoDesc)}" />` : "",
      ogImg ? `  <meta property="og:image" content="${escapeHtml(ogImg)}" />` : "",
      favImg ? `  <link rel="icon" href="${escapeHtml(favImg)}" />` : "",
      ir.googleFontsHref ? `  <link rel="stylesheet" href="${escapeHtml(ir.googleFontsHref)}" />` : "",
      jsonLdTag
    ].filter(Boolean).join("\n");

    const lightboxMarkup = ctx.hasLightbox
      ? `\n  <dialog class="oak-lightbox oak-dialog" id="oak-lightbox" aria-label="Image Lightbox">\n    <button type="button" id="oak-lb-close">Close</button>\n    <div style="display:flex;align-items:center;gap:12px;"><button type="button" id="oak-lb-prev">&lsaquo;</button><img id="oak-lb-img" alt="" /><button type="button" id="oak-lb-next">&rsaquo;</button></div>\n    <div id="oak-lb-caption"></div>\n  </dialog>`
      : "";

    const bagMarkup = ctx.hasCommerce
      ? `\n  <aside class="oak-bag-drawer" id="oak-bag-drawer" role="dialog" aria-label="Shopping Bag"></aside>`
      : "";

    const pgCode = page.customCode || { head: "", body: "" };
    const headCustom = [siteCode.head, pgCode.head].filter(Boolean).join("\n");
    const bodyCustom = [siteCode.body, pgCode.body].filter(Boolean).join("\n");

    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(pageLang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(seoTitle)}</title>
${metaTags ? `${metaTags}\n` : ""}  <link rel="stylesheet" href="styles.css" />${headCustom ? `\n${headCustom}` : ""}
</head>
<body>
${navHtml}  <main class="oak-page page-${sanitizeClassId(page.id)}">
${bodyNodes}
    <div class="oak-target-backdrop" id="oak-target-backdrop"></div>
  </main>${lightboxMarkup}${bagMarkup}
  <script defer src="oak.js"></script>${bodyCustom ? `\n${bodyCustom}` : ""}
</body>
</html>
`;

    return {
      id: page.id,
      slug: page.slug || page.filename.replace(/\.html$/i, ""),
      filename: page.filename,
      html
    };
  });

  return { pages: compiledPages, js };
}
